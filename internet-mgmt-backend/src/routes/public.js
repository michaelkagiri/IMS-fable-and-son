import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Package } from '../models/Package.js';
import { Payment } from '../models/Payment.js';
import { validate } from '../middleware/validate.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { normalizePhone } from '../utils/phone.js';
import { randomRef, safeEqual } from '../utils/codes.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import * as mpesa from '../services/mpesa.js';
import { settlePayment, activatePayment, isAllowedCallbackIp } from '../services/payments.js';

const router = Router();

const checkoutLimiter = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const mac = z.string().regex(/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/, 'MAC must look like AA:BB:CC:DD:EE:FF');

// Packages shown on the captive portal
router.get('/packages', async (_req, res) => {
  const packages = await Package.find({ active: true })
    .sort({ sortOrder: 1, priceKes: 1 })
    .select('name description priceKes durationMinutes dataLimitMb');
  res.json(packages);
});

// Start an STK Push
router.post(
  '/checkout',
  checkoutLimiter,
  validate({
    body: z.object({
      packageId: objectId,
      phone: z.string().min(9).max(20),
      mac: mac.optional(),
    }),
  }),
  async (req, res) => {
    const { packageId, phone, mac: deviceMac } = req.valid.body;

    const msisdn = normalizePhone(phone);
    if (!msisdn) throw badRequest('Enter a valid Safaricom number, e.g. 0712345678');

    const pkg = await Package.findOne({ _id: packageId, active: true });
    if (!pkg) throw notFound('Package not available');

    const payment = await Payment.create({
      ref: randomRef(),
      package: pkg._id,
      packageSnapshot: {
        name: pkg.name,
        durationMinutes: pkg.durationMinutes,
        dataLimitMb: pkg.dataLimitMb,
        mikrotikProfile: pkg.mikrotikProfile,
      },
      phone: msisdn,
      amount: pkg.priceKes,
      mac: deviceMac?.toUpperCase() ?? null,
    });

    try {
      const { merchantRequestId, checkoutRequestId } = await mpesa.stkPush({
        phone: msisdn,
        amount: pkg.priceKes,
        reference: pkg.name,
        description: 'WiFi access',
      });
      payment.merchantRequestId = merchantRequestId;
      payment.checkoutRequestId = checkoutRequestId;
      await payment.save();
    } catch (err) {
      payment.status = 'failed';
      payment.resultDesc = err.message;
      await payment.save();
      throw err;
    }

    res.status(202).json({ ref: payment.ref, message: 'Check your phone and enter your M-Pesa PIN.' });
  },
);

// Portal polls this until status is paid and access is active
router.get(
  '/payments/:ref/status',
  validate({ params: z.object({ ref: z.string().regex(/^[a-f\d]{32}$/, 'Invalid reference') }) }),
  async (req, res) => {
    const payment = await Payment.findOne({ ref: req.valid.params.ref });
    if (!payment) throw notFound('Payment not found');

    const out = {
      status: payment.status,
      accessStatus: payment.accessStatus,
      message: payment.status === 'paid' ? undefined : payment.resultDesc,
    };
    if (payment.accessStatus === 'active') {
      out.credentials = { username: payment.hotspotUsername, password: payment.hotspotPassword };
      out.expiresAt = payment.expiresAt;
    }
    res.json(out);
  },
);

// Safaricom posts the STK result here. The secret in the path is the shared "signature".
router.post('/payments/callback/:secret', async (req, res) => {
  if (!safeEqual(req.params.secret, env.MPESA_CALLBACK_SECRET) || !isAllowedCallbackIp(req.ip)) {
    throw forbidden();
  }

  const parsed = mpesa.parseCallback(req.body);
  if (!parsed) throw badRequest('Unrecognised callback payload');

  // Acknowledge straight away; Safaricom does not wait for our router work.
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });

  try {
    const settled = await settlePayment(parsed);
    if (settled?.status === 'paid') await activatePayment(settled);
  } catch (err) {
    logger.error({ err, checkoutRequestId: parsed.checkoutRequestId }, 'Callback processing failed');
  }
});

export default router;
