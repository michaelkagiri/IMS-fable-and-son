import { describe, it, assert } from 'node:test';
import { z } from 'zod';
import { validate, validateBody, validateQuery } from '../middleware/validate.js';

function createMockReq(validated = {}) {
  return {
    body: validated.body || {},
    params: validated.params || {},
    query: validated.query || {},
    validated: null,
    validatedQuery: null,
  };
}

function createMockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.body = data; return res; };
  return res;
}

const nextCalls = [];
function mockNext(err) {
  nextCalls.push(err);
}

const testSchema = z.object({
  name: z.string().min(1),
  age: z.number().int().min(0),
  email: z.string().email().optional(),
});

describe('Validation middleware', () => {
  beforeEach(() => {
    nextCalls.length = 0;
  });

  describe('validateBody', () => {
    it('passes valid data', () => {
      const req = createMockReq({ body: { name: 'John', age: 30, email: 'john@example.com' } });
      const res = createMockRes();

      const middleware = validateBody(testSchema);
      middleware(req, res, mockNext);

      assert.strictEqual(nextCalls.length, 1);
      assert.strictEqual(nextCalls[0], undefined);
      assert.deepStrictEqual(req.validated, { name: 'John', age: 30, email: 'john@example.com' });
    });

    it('rejects missing required field', () => {
      const req = createMockReq({ body: { age: 30 } });
      const res = createMockRes();

      const middleware = validateBody(testSchema);
      middleware(req, res, mockNext);

      assert.strictEqual(res.statusCode, 400);
      assert.ok(res.body.error === 'Validation failed');
      assert.ok(res.body.details.some(d => d.field === 'name'));
    });

    it('rejects invalid email', () => {
      const req = createMockReq({ body: { name: 'John', age: 30, email: 'invalid' } });
      const res = createMockRes();

      const middleware = validateBody(testSchema);
      middleware(req, res, mockNext);

      assert.strictEqual(res.statusCode, 400);
      assert.ok(res.body.details.some(d => d.field === 'email'));
    });

    it('rejects negative age', () => {
      const req = createMockReq({ body: { name: 'John', age: -5 } });
      const res = createMockRes();

      const middleware = validateBody(testSchema);
      middleware(req, res, mockNext);

      assert.strictEqual(res.statusCode, 400);
      assert.ok(res.body.details.some(d => d.field === 'age'));
    });
  });

  describe('validateQuery', () => {
    it('passes valid query', () => {
      const req = createMockReq({ query: { page: '1', limit: '20' } });
      const res = createMockRes();

      const querySchema = z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      });

      const middleware = validateQuery(querySchema);
      middleware(req, res, mockNext);

      assert.strictEqual(nextCalls[0], undefined);
      assert.deepStrictEqual(req.validatedQuery, { page: 1, limit: 20 });
    });

    it('applies defaults', () => {
      const req = createMockReq({ query: {} });
      const res = createMockRes();

      const querySchema = z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      });

      const middleware = validateQuery(querySchema);
      middleware(req, res, mockNext);

      assert.deepStrictEqual(req.validatedQuery, { page: 1, limit: 50 });
    });
  });
});