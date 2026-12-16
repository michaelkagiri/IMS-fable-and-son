import express from 'express';
import { z } from 'zod';
import { authenticateAdmin, requireRole } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { mikrotik } from '../services/mikrotik.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

// Test connection
router.get('/test', authenticateAdmin, asyncHandler(async (req, res) => {
  const result = await mikrotik.testConnection();
  if (result.success) {
    res.json({ connected: true, data: result.data });
  } else {
    res.status(503).json({ connected: false, error: result.error });
  }
}));

// Get router identity
router.get('/identity', authenticateAdmin, asyncHandler(async (req, res) => {
  const result = await mikrotik.getIdentity();
  if (result.success) {
    res.json({ data: result.data });
  } else {
    res.status(503).json({ error: result.error });
  }
}));

// Get hotspot user profiles
router.get('/profiles', authenticateAdmin, asyncHandler(async (req, res) => {
  const result = await mikrotik.getUserProfiles();
  if (result.success) {
    res.json({ profiles: result.data });
  } else {
    res.status(503).json({ error: result.error });
  }
}));

// Create user profile
const profileSchema = z.object({
  name: z.string().min(1).max(50),
  'rate-limit': z.string().optional(),
  'shared-users': z.coerce.number().int().min(1).max(10).default(1),
  'idle-timeout': z.string().optional(),
  'keepalive-timeout': z.string().optional(),
  'address-pool': z.string().optional(),
  'session-timeout': z.string().optional(),
});

router.post('/profiles', authenticateAdmin, requireRole('superadmin', 'admin'), validateBody(profileSchema), asyncHandler(async (req, res) => {
  const result = await mikrotik.createUserProfile(req.validated);
  if (result.success) {
    logger.info({ profile: req.validated.name, adminId: req.admin._id }, 'User profile created');
    res.status(201).json({ data: result.data });
  } else {
    res.status(500).json({ error: result.error });
  }
}));

// Get active users from router
router.get('/active', authenticateAdmin, asyncHandler(async (req, res) => {
  const result = await mikrotik.getActiveUsers();
  if (result.success) {
    res.json({ users: result.data });
  } else {
    res.status(503).json({ error: result.error });
  }
}));

// Get all hotspot users from router
router.get('/users', authenticateAdmin, validateQuery(z.object({
  profile: z.string().optional(),
})), asyncHandler(async (req, res) => {
  const result = await mikrotik.getHotspotUsers(req.validatedQuery.profile);
  if (result.success) {
    res.json({ users: result.data });
  } else {
    res.status(503).json({ error: result.error });
  }
}));

export default router;