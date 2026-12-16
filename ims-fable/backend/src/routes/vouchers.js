import express from 'express';
import { z } from 'zod';
import { Voucher } from '../models/Voucher.js';
import { Package } from '../models/Package.js';
import { authenticateAdmin, requireRole } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const generateSchema = z.object({
  packageId: z.string().min(1),
  count: z.number().int().min(1).max(1000),
  batch: z.string().max(50).optional(),
  expiresInDays: z.number().int().min(1).max(3650).default(365),
  notes: z.string().max(500).optional(),
});

const querySchema = z.object({
  status: z.enum(['unused', 'used', 'revoked', 'expired']).optional(),
  batch: z.string().optional(),
  packageId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.post('/generate', authenticateAdmin, requireRole('superadmin', 'admin'), validateBody(generateSchema), asyncHandler(async (req, res) => {
  const { packageId, count, batch, expiresInDays, notes } = req.validated;

  const pkg = await Package.findById(packageId);
  if (!pkg) {
    throw new AppError('Package not found', 404, 'PACKAGE_NOT_FOUND');
  }

  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  const batchName = batch || `BATCH-${Date.now().toString(36).toUpperCase()}`;

  const vouchers = await Voucher.generateCodes(count, pkg, {
    batch: batchName,
    expiresAt,
    createdBy: req.admin._id,
    notes,
  });

  logger.info({ count: vouchers.length, batch: batchName, adminId: req.admin._id }, 'Vouchers generated');

  res.status(201).json({
    vouchers,
    batch: batchName,
    count: vouchers.length,
  });
}));

router.get('/', authenticateAdmin, validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { status, batch, packageId, page = 1, limit = 50 } = req.validatedQuery;

  const filter = {};
  if (status) filter.status = status;
  if (batch) filter.batch = batch;
  if (packageId) filter.package = packageId;

  const [vouchers, total] = await Promise.all([
    Voucher.find(filter)
      .populate('package', 'name price durationMinutes speedProfile')
      .populate('usedBy', 'username expiresAt')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Voucher.countDocuments(filter),
  ]);

  res.json({
    vouchers,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

router.get('/batches', authenticateAdmin, asyncHandler(async (req, res) => {
  const batches = await Voucher.aggregate([
    { $group: { _id: '$batch', count: { $sum: 1 }, createdAt: { $min: '$createdAt' } } },
    { $sort: { createdAt: -1 } },
    { $limit: 100 },
  ]);

  res.json({ batches });
});

router.get('/batch/:batch', authenticateAdmin, asyncHandler(async (req, res) => {
  const vouchers = await Voucher.find({ batch: req.params.batch })
    .populate('package', 'name price durationMinutes')
    .sort({ code: 1 });

  res.json({ vouchers, batch: req.params.batch });
}));

router.get('/:id', authenticateAdmin, asyncHandler(async (req, res) => {
  const voucher = await Voucher.findById(req.params.id)
    .populate('package', 'name price durationMinutes speedProfile')
    .populate('usedBy', 'username expiresAt status')
    .populate('createdBy', 'name email');

  if (!voucher) {
    throw new AppError('Voucher not found', 404, 'NOT_FOUND');
  }

  res.json({ voucher });
}));

router.post('/:id/revoke', authenticateAdmin, requireRole('superadmin', 'admin'), asyncHandler(async (req, res) => {
  const voucher = await Voucher.findById(req.params.id);
  if (!voucher) {
    throw new AppError('Voucher not found', 404, 'NOT_FOUND');
  }

  if (voucher.status === 'used') {
    throw new AppError('Cannot revoke used voucher', 400, 'VOUCHER_USED');
  }

  voucher.status = 'revoked';
  await voucher.save();

  logger.info({ voucherId: voucher._id, code: voucher.code, adminId: req.admin._id }, 'Voucher revoked');

  res.json({ voucher });
}));

router.delete('/:id', authenticateAdmin, requireRole('superadmin'), asyncHandler(async (req, res) => {
  const voucher = await Voucher.findByIdAndDelete(req.params.id);
  if (!voucher) {
    throw new AppError('Voucher not found', 404, 'NOT_FOUND');
  }

  if (voucher.status === 'used') {
    throw new AppError('Cannot delete used voucher', 400, 'VOUCHER_USED');
  }

  logger.info({ voucherId: req.params.id, adminId: req.admin._id }, 'Voucher deleted');
  res.json({ message: 'Voucher deleted' });
}));

export default router;