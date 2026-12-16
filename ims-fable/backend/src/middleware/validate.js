import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export function validate(schema) {
  return (req, res, next) => {
    try {
      const data = { ...req.body, ...req.params, ...req.query };
      req.validated = schema.parse(data);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message,
        }));
        return res.status(400).json({ error: 'Validation failed', details: errors });
      }
      logger.error({ err: error }, 'Validation middleware error');
      res.status(500).json({ error: 'Validation error' });
    }
  };
}

export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.validated = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message,
        }));
        return res.status(400).json({ error: 'Validation failed', details: errors });
      }
      logger.error({ err: error }, 'Validation middleware error');
      res.status(500).json({ error: 'Validation error' });
    }
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    try {
      req.validatedQuery = schema.parse(req.query);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message,
        }));
        return res.status(400).json({ error: 'Validation failed', details: errors });
      }
      logger.error({ err: error }, 'Validation middleware error');
      res.status(500).json({ error: 'Validation error' });
    }
  };
}