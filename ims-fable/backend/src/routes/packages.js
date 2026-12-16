import express from 'express';
import { z } from 'zod';
import { Package } from '../models/index.js';
import { authenticateAdmin, requireRole } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const packageSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  price: z.number().min(0),
  currency: z.string().length(3).default('KES'),
  durationMinutes: z.number().int().min(1),
  dataLimitMB: z.number().int().min(0).optional(),
  speedProfile: z.string().min(1).max(50),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  label: z.string().max(50).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#3b82f6'),
});

const updatePackageSchema = packageSchema.partial();

const querySchema = z.object({
  active: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// Public: list active packages for portal
router.get('/public', validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { active = true, page = 1, limit = 50 } = req.validatedQuery;
  const filter = active ? { isActive: true } : {};

  const [packages, total] = await Promise.all([
    Package.find(filter).sort({ sortOrder: 1, name: 1 }).skip((page - 1) * limit).limit(limit),
    Package.countDocuments(filter),
  ]);

  res.json({
    packages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

// Admin: list all packages
router.get('/', authenticateAdmin, validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { active, page = 1, limit = 50 } = req.validatedQuery;
  const filter = active !== undefined ? { isActive: active } : {};

  const [packages, total] = await Promise.all([
    Package.find(filter).sort({ sortOrder: 1, name: 1 }).skip((page - 1) * limit).limit(limit),
    Package.countDocuments(filter),
  ]);

  res.json({
    packages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

router.get('/:id', authenticateAdmin, asyncHandler(async (req, res) => {
  const pkg = await Package.findById(req.params.id);
  if (!pkg) {
    throw new AppError('Package not found', 404, 'NOT_FOUND');
  }
  res.json({ package: pkg });
}));

router.post('/', authenticateAdmin, requireRole('superadmin', 'admin'), validateBody(packageSchema), asyncHandler(async (req, res) => {
  const pkg = await Package.create(req.validated);
  logger.info({ packageId: pkg._id, adminId: req.admin._id }, 'Package created');
  res.status(201).json({ package: pkg });
}));

router.patch('/:id', authenticateAdmin, requireRole('superadmin', 'admin'), validateBody(updatePackageSchema), asyncHandler(async (req, res) => {
  const pkg = await Package.findByIdAndUpdate(req.params.id, req.validated, { new: true, runValidators: true });
  if (!pkg) {
    throw new AppError('Package not found', 404, 'NOT_FOUND');
  }
  logger.info({ packageId: pkg._id, adminId: req.admin._id }, 'Package updated');
  res.json({ package: pkg });
}));

router.delete('/:id', authenticateAdmin, requireRole('superadmin'), asyncHandler(async (req, res) => {
  const pkg = await Package.findByIdAndDelete(req.params.id);
  if (!pkg) {
    throw new AppError('Package not found', 404, 'NOT_FOUND');
  }
  logger.info({ packageId: req.params.id, adminId: req.admin._id }, 'Package deleted');
  res.json({ message: 'Package deleted' });
}));

export default router;