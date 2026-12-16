import { describe, it, assert, before, after } from 'node:test';
import jwt from 'jsonwebtoken';
import { generateToken, verifyToken } from '../middleware/auth.js';

describe('Auth helpers', () => {
  const testSecret = 'test-secret-key-that-is-at-least-32-chars-long';
  const testAdmin = { _id: '507f1f77bcf86cd799439011', email: 'test@example.com', role: 'admin' };

  describe('generateToken', () => {
    it('generates a valid JWT', () => {
      const token = generateToken(testAdmin);
      assert.ok(typeof token === 'string');
      assert.ok(token.length > 0);
      assert.ok(token.split('.').length === 3);
    });

    it('token contains correct payload', () => {
      const token = generateToken(testAdmin);
      const decoded = jwt.decode(token);
      assert.strictEqual(decoded.sub, testAdmin._id);
      assert.strictEqual(decoded.email, testAdmin.email);
      assert.strictEqual(decoded.role, testAdmin.role);
      assert.ok(decoded.exp);
      assert.ok(decoded.iat);
    });
  });

  describe('verifyToken', () => {
    it('verifies valid token', () => {
      const token = generateToken(testAdmin);
      const decoded = verifyToken(token);
      assert.strictEqual(decoded.sub, testAdmin._id);
      assert.strictEqual(decoded.email, testAdmin.email);
    });

    it('throws on invalid signature', () => {
      const token = generateToken(testAdmin);
      // Tamper with signature
      const parts = token.split('.');
      const tampered = `${parts[0]}.${parts[1]}.invalidsignature`;
      assert.throws(() => verifyToken(tampered), /invalid signature/i);
    });

    it('throws on expired token', () => {
      const expiredToken = jwt.sign(
        { sub: testAdmin._id, email: testAdmin.email, role: testAdmin.role },
        testSecret,
        { expiresIn: '-1h' }
      );
      assert.throws(() => verifyToken(expiredToken), /jwt expired/i);
    });
  });
});