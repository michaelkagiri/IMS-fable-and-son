import { ApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export const notFoundHandler = (req, _res, next) => next(new ApiError(404, `Route not found: ${req.method} ${req.path}`));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: `Invalid ${err.path}` });
  if (err.code === 11000) return res.status(409).json({ error: 'Duplicate value', details: err.keyValue });
  if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
  if (err.name === 'MikrotikError') return res.status(err.status === 503 ? 503 : 502).json({ error: err.message });
  if (err.name === 'MpesaError') return res.status(502).json({ error: err.message });

  logger.error({ err, path: req.path }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
}
