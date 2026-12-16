import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { Admin } from '../models/index.js';
import { logger } from '../utils/logger.js';

export async function authenticateAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.slice(7);
    let payload;

    try {
      payload = jwt.verify(token, config.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const admin = await Admin.findById(payload.sub).select('-passwordHash');
    if (!admin || !admin.active) {
      return res.status(401).json({ error: 'Admin not found or inactive' });
    }

    req.admin = admin;
    req.tokenPayload = payload;
    next();
  } catch (error) {
    logger.error({ err: error }, 'Auth middleware error');
    res.status(500).json({ error: 'Authentication error' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    if (!roles.includes(req.admin.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

export function generateToken(admin) {
  return jwt.sign(
    { sub: admin._id.toString(), email: admin.email, role: admin.role },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES_IN }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}