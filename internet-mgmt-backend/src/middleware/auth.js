import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { unauthorized } from '../utils/errors.js';

export async function requireAdmin(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized('Missing token');

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Invalid or expired token');
  }

  const admin = await Admin.findById(payload.sub);
  if (!admin || !admin.active) throw unauthorized('Account disabled');

  req.admin = admin;
  next();
}

export const signAdminToken = (admin) =>
  jwt.sign({ email: admin.email }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(admin._id),
    expiresIn: env.JWT_EXPIRES_IN,
  });
