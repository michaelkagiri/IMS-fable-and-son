import express from 'express';
import { z } from 'zod';
import { Admin } from '../models/index.js';
import { authenticateAdmin, generateToken, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

router.post('/login', authLimiter, validateBody(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.validated;

  const admin = await Admin.findOne({ email: email.toLowerCase() });
  if (!admin || !admin.active) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await admin.comparePassword(password);
  if (!valid) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  admin.lastLogin = new Date();
  await admin.save();

  const token = generateToken(admin);

  logger.info({ adminId: admin._id, email: admin.email }, 'Admin logged in');

  res.json({
    token,
    admin: {
      id: admin._id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    },
  });
}));

router.get('/me', authenticateAdmin, asyncHandler(async (req, res) => {
  res.json({
    admin: {
      id: req.admin._id,
      email: req.admin.email,
      name: req.admin.name,
      role: req.admin.role,
      lastLogin: req.admin.lastLogin,
    },
  });
}));

router.post('/change-password', authenticateAdmin, validateBody(changePasswordSchema), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated;

  const valid = await req.admin.comparePassword(currentPassword);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  req.admin.passwordHash = await Admin.hashPassword(newPassword);
  await req.admin.save();

  logger.info({ adminId: req.admin._id }, 'Admin changed password');

  // In a real app, you'd invalidate other sessions here
  res.json({ message: 'Password changed successfully' });
}));

// Superadmin only: create new admin
router.post('/admins', authenticateAdmin, requireRole('superadmin'), validateBody(z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(100),
  role: z.enum(['admin', 'superadmin']).default('admin'),
})), asyncHandler(async (req, res) => {
  const { email, password, name, role } = req.validated;

  const existing = await Admin.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('Admin with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await Admin.hashPassword(password);
  const admin = await Admin.create({ email, passwordHash, name, role });

  logger.info({ adminId: admin._id, createdBy: req.admin._id }, 'New admin created');

  res.status(201).json({
    admin: {
      id: admin._id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    },
  });
}));

export default router;