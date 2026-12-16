import express from 'express';
import { z } from 'zod';
import { HotspotUser } from '../models/HotspotUser.js';
import { Payment } from '../models/Payment.js';
import { Voucher } from '../models/Voucher.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { mikrotik, logoutUserFromRouter, removeHotspotUserFromRouter, disableHotspotUserOnRouter, enableHotspotUserOnRouter } from '../services/mikrotik.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const querySchema = z.object({
  status: z.enum(['active', 'expired', 'disabled', 'pending']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().optional(),
});

// Admin: list hotspot users
router.get('/', authenticateAdmin, validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 50, search } = req.validatedQuery;

  const filter = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { username: { $regex: search, $options: 'i' } },
      { macAddress: { $regex: search, $options: 'i' } },
      { ipAddress: { $regex: search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    HotspotUser.find(filter)
      .populate('payment', 'phoneNumber amount mpesaReceiptNumber customerRef')
      .populate('voucher', 'code batch')
      .populate('package', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    HotspotUser.countDocuments(filter),
  ]);

  res.json({
    users,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

// Admin: get active users from router (live sync)
router.get('/active', authenticateAdmin, asyncHandler(async (req, res) => {
  const result = await mikrotik.getActiveUsers();

  if (!result.success) {
    throw new AppError(`Failed to fetch active users: ${result.error}`, 500, 'ROUTER_ERROR');
  }

  const activeUsers = Array.isArray(result.data) ? result.data : [];

  // Enrich with our database info
  const usernames = activeUsers.map(u => u.user).filter(Boolean);
  const dbUsers = await HotspotUser.find({ username: { $in: usernames } })
    .populate('payment', 'phoneNumber amount customerRef')
    .populate('voucher', 'code batch');

  const dbMap = new Map(dbUsers.map(u => [u.username, u]));

  const enriched = activeUsers.map(routerUser => {
    const dbUser = dbMap.get(routerUser.user);
    return {
      ...routerUser,
      db: dbUser ? {
        id: dbUser._id,
        status: dbUser.status,
        expiresAt: dbUser.expiresAt,
        source: dbUser.source,
        phoneNumber: dbUser.payment?.phoneNumber,
        customerRef: dbUser.payment?.customerRef,
        voucherCode: dbUser.voucher?.code,
      } : null,
    };
  });

  res.json({ users: enriched });
}));

router.get('/:id', authenticateAdmin, asyncHandler(async (req, res) => {
  const user = await HotspotUser.findById(req.params.id)
    .populate('payment', 'phoneNumber amount mpesaReceiptNumber customerRef')
    .populate('voucher', 'code batch')
    .populate('package', 'name');

  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  res.json({ user });
}));

// Admin: disconnect user (logout from router)
router.post('/:id/disconnect', authenticateAdmin, asyncHandler(async (req, res) => {
  const user = await HotspotUser.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const result = await logoutUserFromRouter(user.username);

  if (result.success) {
    logger.info({ username: user.username, adminId: req.admin._id }, 'User disconnected');
    res.json({ message: 'User disconnected', user });
  } else {
    throw new AppError(`Failed to disconnect: ${result.error}`, 500, 'ROUTER_ERROR');
  }
}));

// Admin: remove user completely
router.delete('/:id', authenticateAdmin, asyncHandler(async (req, res) => {
  const user = await HotspotUser.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  // Remove from router
  await removeHotspotUserFromRouter(user.username);

  // Mark as disabled in DB
  user.status = 'disabled';
  user.routerSynced = true;
  user.lastRouterSyncAt = new Date();
  await user.save();

  logger.info({ username: user.username, adminId: req.admin._id }, 'User removed');
  res.json({ message: 'User removed', user });
}));

// Admin: disable user (keep in DB, disable on router)
router.post('/:id/disable', authenticateAdmin, asyncHandler(async (req, res) => {
  const user = await HotspotUser.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const result = await disableHotspotUserOnRouter(user.username);

  if (result.success) {
    user.status = 'disabled';
    user.routerSynced = true;
    user.lastRouterSyncAt = new Date();
    await user.save();
    logger.info({ username: user.username, adminId: req.admin._id }, 'User disabled');
    res.json({ message: 'User disabled', user });
  } else {
    throw new AppError(`Failed to disable: ${result.error}`, 500, 'ROUTER_ERROR');
  }
}));

// Admin: enable user
router.post('/:id/enable', authenticateAdmin, asyncHandler(async (req, res) => {
  const user = await HotspotUser.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const result = await enableHotspotUserOnRouter(user.username);

  if (result.success) {
    user.status = 'active';
    user.routerSynced = true;
    user.lastRouterSyncAt = new Date();
    await user.save();
    logger.info({ username: user.username, adminId: req.admin._id }, 'User enabled');
    res.json({ message: 'User enabled', user });
  } else {
    throw new AppError(`Failed to enable: ${result.error}`, 500, 'ROUTER_ERROR');
  }
}));

// Customer portal: voucher login
const voucherLoginSchema = z.object({
  code: z.string().min(4).max(20).toUpperCase(),
});

router.post('/voucher-login', validateBody(voucherLoginSchema), asyncHandler(async (req, res) => {
  const { code } = req.validated;

  const voucher = await Voucher.findOne({ code }).populate('package');
  if (!voucher) {
    throw new AppError('Invalid voucher code', 404, 'INVALID_VOUCHER');
  }

  if (voucher.status !== 'unused') {
    throw new AppError(`Voucher already ${voucher.status}`, 400, 'VOUCHER_USED');
  }

  if (voucher.expiresAt && voucher.expiresAt < new Date()) {
    voucher.status = 'expired';
    await voucher.save();
    throw new AppError('Voucher expired', 400, 'VOUCHER_EXPIRED');
  }

  const pkg = voucher.package;
  const username = `voucher_${voucher._id.toString().slice(-8)}`;
  const password = generateRandomPassword(8);

  const hotspotUser = await HotspotUser.create({
    username,
    password,
    profile: pkg.speedProfile,
    limitUptime: pkg.durationMinutes * 60,
    status: 'active',
    source: 'voucher',
    voucher: voucher._id,
    activatedAt: new Date(),
    expiresAt: new Date(Date.now() + pkg.durationMinutes * 60 * 1000),
  });

  const syncResult = await syncHotspotUserToRouter(hotspotUser);
  if (syncResult.success) {
    hotspotUser.routerSynced = true;
    hotspotUser.lastRouterSyncAt = new Date();
    await hotspotUser.save();

    voucher.status = 'used';
    voucher.usedBy = hotspotUser._id;
    voucher.usedAt = new Date();
    await voucher.save();
  } else {
    hotspotUser.routerSyncError = syncResult.error;
    hotspotUser.routerSyncRetries = 1;
    await hotspotUser.save();
    throw new AppError(`Router sync failed: ${syncResult.error}`, 500, 'ROUTER_SYNC_FAILED');
  }

  // Return login info for auto-login
  res.json({
    username,
    password,
    routerLoginUrl: `${process.env.MIKROTIK_URL}/login`,
    expiresAt: hotspotUser.expiresAt,
    package: { name: pkg.name, durationMinutes: pkg.durationMinutes, speedProfile: pkg.speedProfile },
  });
}));

function generateRandomPassword(length = 8) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

export default router;