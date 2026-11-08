import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone } from '../src/utils/phone.js';
import { toRouterTime, startOfTodayEAT } from '../src/utils/time.js';
import { randomCode, safeEqual } from '../src/utils/codes.js';

test('normalizePhone accepts common Kenyan formats', () => {
  for (const input of ['0712345678', '712345678', '+254712345678', '254712345678', '0712 345 678']) {
    assert.equal(normalizePhone(input), '254712345678');
  }
  assert.equal(normalizePhone('0112345678'), '254112345678');
});

test('normalizePhone rejects bad numbers', () => {
  for (const input of ['', '12345', '0212345678', '07123456789', 'abc', null]) {
    assert.equal(normalizePhone(input), null);
  }
});

test('toRouterTime formats RouterOS durations', () => {
  assert.equal(toRouterTime(30), '30m');
  assert.equal(toRouterTime(60), '1h');
  assert.equal(toRouterTime(90), '1h30m');
  assert.equal(toRouterTime(1440), '1d');
  assert.equal(toRouterTime(10080), '7d');
  assert.equal(toRouterTime(1501), '1d1h1m');
});

test('startOfTodayEAT is local midnight in Nairobi', () => {
  // 2026-11-06 22:30 UTC is already 2026-11-07 01:30 in Nairobi
  const start = startOfTodayEAT(new Date('2026-11-06T22:30:00Z'));
  assert.equal(start.toISOString(), '2026-11-06T21:00:00.000Z');
});

test('randomCode and safeEqual', () => {
  const code = randomCode(8, 'AB');
  assert.match(code, /^AB[A-HJKMNP-Z2-9]{8}$/);
  assert.ok(safeEqual('secret', 'secret'));
  assert.ok(!safeEqual('secret', 'secreT'));
  assert.ok(!safeEqual('a', 'abc'));
});
