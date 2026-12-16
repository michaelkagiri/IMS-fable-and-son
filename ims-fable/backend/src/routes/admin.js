import express from 'express';
import { z } from 'zod';
import { Payment } from '../models/Payment.js';
import { HotspotUser } from '../models/HotspotUser.js';
import { Voucher } from '../models/Voucher.js';
import { Package } from '../models/Package.js';
import { RouterLog } from '../models/RouterLog.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { mikrotik } from '../services/mikrotik.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const querySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

// Overview stats
router.get('/overview', authenticateAdmin, validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.validatedQuery;
  const dateFilter = {};
  if (startDate || endDate) {
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) dateFilter.$lte = new Date(endDate);
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    todayStats,
    weekStats,
    monthStats,
    activeUsers,
    totalUsers,
    pendingPayments,
    routerStatus,
    topPackages,
  ] = await Promise.all([
    // Today
    Payment.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: todayStart, ...dateFilter } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    // Last 7 days
    Payment.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: weekAgo, ...dateFilter } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    // Last 30 days
    Payment.aggregate([
      { $match: { status: 'completed', createdAt: { $gte: monthAgo, ...dateFilter } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    HotspotUser.countDocuments({ status: 'active' }),
    HotspotUser.countDocuments(),
    Payment.countDocuments({ status: 'pending' }),
    mikrotik.getIdentity(),
    Payment.aggregate([
      { $match: { status: 'completed', ...dateFilter } },
      { $group: { _id: '$package', count: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'packages',
          localField: '_id',
          foreignField: '_id',
          as: 'package',
        },
      },
      { $unwind: '$package' },
      { $project: { name: '$package.name', count: 1, revenue: 1 } },
    ]),
  ]);

  res.json({
    revenue: {
      today: todayStats[0] || { revenue: 0, count: 0 },
      week: weekStats[0] || { revenue: 0, count: 0 },
      month: monthStats[0] || { revenue: 0, count: 0 },
    },
    users: {
      active: activeUsers,
      total: totalUsers,
    },
    pendingPayments,
    router: routerStatus.success ? routerStatus.data : { error: routerStatus.error },
    topPackages,
  });
}));

// Revenue over time (for charts)
router.get('/revenue', authenticateAdmin, validateQuery(querySchema.extend({
  interval: z.enum(['hour', 'day', 'week', 'month']).default('day'),
})), asyncHandler(async (req, res) => {
  const { interval, startDate, endDate } = req.validatedQuery;
  const dateFilter = {};
  if (startDate) dateFilter.$gte = new Date(startDate);
  if (endDate) dateFilter.$lte = new Date(endDate);

  let groupFormat;
  switch (interval) {
    case 'hour':
      groupFormat = { $dateToString: { format: '%Y-%m-%d %H:00', date: '$createdAt' } };
      break;
    case 'day':
      groupFormat = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
      break;
    case 'week':
      groupFormat = { $dateToString: { format: '%Y-W%U', date: '$createdAt' } };
      break;
    case 'month':
      groupFormat = { $dateToString: { format: '%Y-%m', date: '$createdAt' } };
      break;
  }

  const data = await Payment.aggregate([
    { $match: { status: 'completed', ...dateFilter } },
    { $group: { _id: groupFormat, revenue: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  res.json({ data });
}));

// Router logs
router.get('/router-logs', authenticateAdmin, validateQuery(z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  action: z.string().optional(),
  success: z.coerce.boolean().optional(),
})), asyncHandler(async (req, res) => {
  const { page = 1, limit = 100, action, success } = req.validatedQuery;

  const filter = {};
  if (action) filter.action = action;
  if (success !== undefined) filter.success = success;

  const [logs, total] = await Promise.all([
    RouterLog.find(filter)
      .populate('adminId', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    RouterLog.countDocuments(filter),
  ]);

  res.json({
    logs,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

// System health
router.get('/health', authenticateAdmin, asyncHandler(async (req, res) => {
  const [routerTest, dbStats] = await Promise.all([
    mikrotik.testConnection(),
    (async () => {
      const stats = await mongoose.connection.db.stats();
      return {
        collections: stats.collections,
        dataSize: stats.dataSize,
        storageSize: stats.storageSize,
        indexes: stats.indexes,
      };
    })(),
  ]);

  res.json({
    router: routerTest.success ? 'connected' : 'disconnected',
    routerError: routerTest.error,
    database: dbStats,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
}));

export default router;