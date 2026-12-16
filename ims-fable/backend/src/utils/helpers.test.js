import { describe, it, assert } from 'node:test';
import { formatPhoneNumber, generateTimestamp } from '../../services/mpesa.js';

describe('M-Pesa helpers', () => {
  describe('formatPhoneNumber', () => {
    it('formats 07xxxxxxxx to 2547xxxxxxxx', () => {
      assert.strictEqual(formatPhoneNumber('0712345678'), '254712345678');
    });

    it('formats 7xxxxxxxx to 2547xxxxxxxx', () => {
      assert.strictEqual(formatPhoneNumber('712345678'), '254712345678');
    });

    it('formats 2547xxxxxxxx unchanged', () => {
      assert.strictEqual(formatPhoneNumber('254712345678'), '254712345678');
    });

    it('handles spaces and dashes', () => {
      assert.strictEqual(formatPhoneNumber('0712 345 678'), '254712345678');
      assert.strictEqual(formatPhoneNumber('0712-345-678'), '254712345678');
    });

    it('handles +254 prefix', () => {
      assert.strictEqual(formatPhoneNumber('+254712345678'), '254712345678');
    });
  });

  describe('generateTimestamp', () => {
    it('returns a 14-digit timestamp', () => {
      const ts = generateTimestamp();
      assert.strictEqual(ts.length, 14);
      assert.match(ts, /^\d{14}$/);
    });

    it('format is YYYYMMDDHHMMSS', () => {
      const ts = generateTimestamp();
      const year = parseInt(ts.slice(0, 4));
      const month = parseInt(ts.slice(4, 6));
      const day = parseInt(ts.slice(6, 8));
      const hour = parseInt(ts.slice(8, 10));
      const minute = parseInt(ts.slice(10, 12));
      const second = parseInt(ts.slice(12, 14));

      assert.ok(year >= 2024 && year <= 2030);
      assert.ok(month >= 1 && month <= 12);
      assert.ok(day >= 1 && day <= 31);
      assert.ok(hour >= 0 && hour <= 23);
      assert.ok(minute >= 0 && minute <= 59);
      assert.ok(second >= 0 && second <= 59);
    });
  });
});