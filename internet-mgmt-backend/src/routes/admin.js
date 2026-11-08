import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Admin } from '../models/Admin.js';
import { Package } from '../models/Package.js';
import { Payment } from '../models/Payment.js';
import { Voucher } from '../models/Voucher.js';
import { requireAdmin, signAdminToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { conflict, notFound, unauthorized } from '../utils/errors.js';
import { normalizePhone } from '../utils/phone.js';
import { randomCode } from '../utils/codes.js';
import { startOfTodayEAT } from '../utils/time.js';
import { activatePayment } from '../services/payments.js';
import * as mikrotik from '../services/mikrotik.js';

const router = Router();

// Compared against when the email is unknown so login timing doesn't reveal valid emails
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParam = z.object({ id: objectId });
const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};

async function paginate(model, filter, { page, limit }, { sort = { createdAt: -1 }, select, populate } = {}) {
  const [items, total] = await Promise.all([
    model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).select(select ?? '').populate(populate ?? ''),
    model.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/* ---------- auth ---------- */

router.post(
  '/login',
  loginLimiter,
  validate({ body: z.object({ email: z.email(), password: z.string().min(1).max(200) }) }),
  async (req, res) => {
    const { email, password } = req.valid.body;
    const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    const ok = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);
    if (!admin || !admin.active || !ok) throw unauthorized('Invalid email or password');

    res.json({ token: signAdminToken(admin), admin: { id: admin._id, name: admin.name, email: admin.email } });
  },
);

router.use(requireAdmin);

router.get('/me', (req, res) => {
  res.json({ id: req.admin._id, name: req.admin.name, email: req.admin.email });
});

/* ---------- dashboard ---------- */

router.get('/stats', async (_req, res) => {
  const today = startOfTodayEAT();
  const week = new Date(today.getTime() - 6 * 86_400_000);
  const month = new Date(today.getTime() - 29 * 86_400_000);

  const revenueSince = async (since) => {
    const [row] = await Payment.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: since } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);
    return { total: row?.total ?? 0, count: row?.count ?? 0 };
  };

  const [todayRev, weekRev, monthRev, activeAccess, pending, failedActivations, topPackages] = await Promise.all([
    revenueSince(today),
    revenueSince(week),
    revenueSince(month),
    Payment.countDocuments({ accessStatus: 'active' }),
    Payment.countDocuments({ status: 'pending' }),
    Payment.countDocuments({ status: 'paid', accessStatus: 'failed' }),
    Payment.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: month } } },
      { $group: { _id: '$packageSnapshot.name', sales: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      { $project: { _id: 0, name: '$_id', sales: 1, revenue: 1 } },
    ]),
  ]);

  res.json({ revenue: { today: todayRev, last7Days: weekRev, last30Days: monthRev }, activeAccess, pending, failedActivations, topPackages });
});

/* ---------- packages ---------- */

const packageBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional(),
  priceKes: z.number().int().min(1),
  durationMinutes: z.number().int().min(1),
  dataLimitMb: z.number().int().min(1).nullable().optional(),
  mikrotikProfile: z.string().trim().min(1).nullable().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

router.get('/packages', async (_req, res) => {
  res.json(await Package.find().sort({ sortOrder: 1, priceKes: 1 }));
});

router.post('/packages', validate({ body: packageBody }), async (req, res) => {
  res.status(201).json(await Package.create(req.valid.body));
});

router.patch('/packages/:id', validate({ params: idParam, body: packageBody.partial() }), async (req, res) => {
  const pkg = await Package.findByIdAndUpdate(req.valid.params.id, { $set: req.valid.body }, { returnDocument: 'after', runValidators: true });
  if (!pkg) throw notFound('Package not found');
  res.json(pkg);
});

router.delete('/packages/:id', validate({ params: idParam }), async (req, res) => {
  const { id } = req.valid.params;
  const [hasPayments, hasVouchers] = await Promise.all([Payment.exists({ package: id }), Voucher.exists({ package: id })]);
  if (hasPayments || hasVouchers) throw conflict('Package has sales history; deactivate it instead of deleting');

  const result = await Package.deleteOne({ _id: id });
  if (!result.deletedCount) throw notFound('Package not found');
  res.status(204).end();
});

/* ---------- payments ---------- */

router.get(
  '/payments',
  validate({
    query: z.object({
      ...pageQuery,
      status: z.enum(['pending', 'paid', 'failed', 'cancelled']).optional(),
      accessStatus: z.enum(['none', 'active', 'expired', 'failed']).optional(),
      q: z.string().trim().min(1).max(30).optional(), // phone or M-Pesa receipt
    }),
  }),
  async (req, res) => {
    const { status, accessStatus, q, page, limit } = req.valid.query;
    const filter = {};
    if (status) filter.status = status;
    if (accessStatus) filter.accessStatus = accessStatus;
    if (q) filter.$or = [{ phone: normalizePhone(q) ?? q }, { mpesaReceipt: q.toUpperCase() }];

    res.json(await paginate(Payment, filter, { page, limit }, { select: '-hotspotPassword' }));
  },
);

// Retry router activation for a paid payment (e.g. the router was offline)
router.post('/payments/:id/activate', validate({ params: idParam }), async (req, res) => {
  const payment = await Payment.findById(req.valid.params.id);
  if (!payment) throw notFound('Payment not found');
  if (payment.status !== 'paid') throw conflict('Only paid payments can be activated');

  await Payment.updateOne({ _id: payment._id, accessStatus: 'failed' }, { $set: { activationAttempts: 0 } });
  const fresh = await activatePayment(payment._id);
  res.json({ accessStatus: fresh.accessStatus, expiresAt: fresh.expiresAt });
});

/* ---------- live sessions on the router ---------- */

router.get('/sessions', async (_req, res) => {
  const rows = await mikrotik.listActiveSessions();
  res.json(
    rows.map((r) => ({
      username: r.user,
      address: r.address,
      mac: r['mac-address'],
      uptime: r.uptime,
      bytesIn: Number(r['bytes-in'] ?? 0),
      bytesOut: Number(r['bytes-out'] ?? 0),
      loginBy: r['login-by'],
    })),
  );
});

router.post(
  '/sessions/disconnect',
  validate({ body: z.object({ username: z.string().min(1).max(64), remove: z.boolean().default(false) }) }),
  async (req, res) => {
    const { username, remove } = req.valid.body;
    if (remove) await mikrotik.removeHotspotUser(username);
    else await mikrotik.kickUser(username);
    res.json({ ok: true });
  },
);

router.get('/router/status', async (_req, res) => {
  res.json(await mikrotik.routerStatus());
});

/* ---------- vouchers ---------- */

router.get(
  '/vouchers',
  validate({
    query: z.object({
      ...pageQuery,
      batch: z.string().max(20).optional(),
      status: z.enum(['active', 'revoked']).optional(),
    }),
  }),
  async (req, res) => {
    const { batch, status, page, limit } = req.valid.query;
    const filter = {};
    if (batch) filter.batch = batch;
    if (status) filter.status = status;
    res.json(await paginate(Voucher, filter, { page, limit }, { populate: { path: 'package', select: 'name priceKes' } }));
  },
);

router.post(
  '/vouchers',
  validate({
    body: z.object({
      packageId: objectId,
      count: z.number().int().min(1).max(200),
      prefix: z.string().regex(/^[A-Z0-9]{0,4}$/, 'Prefix: up to 4 letters/digits, uppercase').default(''),
    }),
  }),
  async (req, res) => {
    const { packageId, count, prefix } = req.valid.body;
    const pkg = await Package.findById(packageId);
    if (!pkg) throw notFound('Package not found');

    const batch = randomCode(6);
    const created = [];
    const errors = [];

    for (let i = 0; i < count; i++) {
      const code = randomCode(8, prefix);
      try {
        await mikrotik.createHotspotUser({
          name: code,
          password: code,
          profile: pkg.mikrotikProfile,
          minutes: pkg.durationMinutes,
          dataLimitMb: pkg.dataLimitMb,
          comment: `voucher ${batch}`,
        });
        try {
          await Voucher.create({ code, password: code, package: pkg._id, batch, createdBy: req.admin._id });
          created.push(code);
        } catch (err) {
          await mikrotik.removeHotspotUser(code).catch(() => {}); // keep router and DB in step
          throw err;
        }
      } catch (err) {
        errors.push(err.message);
        if (err.name === 'MikrotikError' && err.status === 503) break; // router is down, stop trying
      }
    }

    res.status(created.length ? 201 : 502).json({ batch, created, failed: count - created.length, errors: errors.slice(0, 3) });
  },
);

router.delete('/vouchers/:id', validate({ params: idParam }), async (req, res) => {
  const voucher = await Voucher.findById(req.valid.params.id);
  if (!voucher) throw notFound('Voucher not found');

  await mikrotik.removeHotspotUser(voucher.code);
  voucher.status = 'revoked';
  await voucher.save();
  res.json({ ok: true });
});

export default router;
