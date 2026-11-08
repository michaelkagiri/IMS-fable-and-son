// Exercises routing, validation and auth guards. Nothing here needs MongoDB, a router or Daraja.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
  JWT_SECRET: 'x'.repeat(40),
  PUBLIC_BASE_URL: 'https://api.example.com',
  MIKROTIK_URL: 'https://10.0.0.1',
  MIKROTIK_USER: 'billing',
  MIKROTIK_PASSWORD: 'pw',
  MPESA_CONSUMER_KEY: 'key',
  MPESA_CONSUMER_SECRET: 'secret',
  MPESA_SHORTCODE: '174379',
  MPESA_PASSKEY: 'passkey',
  MPESA_CALLBACK_SECRET: 'callback-secret-1234',
});

const { app } = await import('../src/app.js');
const { parseCallback } = await import('../src/services/mpesa.js');

let server;
let url;
before(() => new Promise((resolve) => {
  server = app.listen(0, () => {
    url = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));
after(() => server.close());

const post = (path, body, headers = {}) =>
  fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('health reports degraded without a database', async () => {
  const res = await fetch(`${url}/health`);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { status: 'degraded', db: 'down' });
});

test('unknown route returns 404 JSON', async () => {
  const res = await fetch(`${url}/api/nope`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('checkout rejects an invalid body', async () => {
  const res = await post('/api/checkout', { packageId: 'bad', phone: '1' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'Validation failed');
  assert.ok(body.details.some((d) => d.field === 'packageId'));
});

test('malformed JSON returns 400', async () => {
  const res = await fetch(`${url}/api/checkout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(res.status, 400);
});

test('callback with the wrong secret is forbidden', async () => {
  const res = await post('/api/payments/callback/wrong-secret-value', {});
  assert.equal(res.status, 403);
});

test('admin routes require a token', async () => {
  assert.equal((await fetch(`${url}/api/admin/me`)).status, 401);
  assert.equal((await fetch(`${url}/api/admin/packages`, { headers: { authorization: 'Bearer junk' } })).status, 401);
});

test('admin login validates input', async () => {
  const res = await post('/api/admin/login', { email: 'not-an-email', password: '' });
  assert.equal(res.status, 400);
});

test('parseCallback flattens a Daraja success payload', () => {
  const parsed = parseCallback({
    Body: {
      stkCallback: {
        MerchantRequestID: 'm1',
        CheckoutRequestID: 'c1',
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CallbackMetadata: { Item: [{ Name: 'Amount', Value: 50 }, { Name: 'MpesaReceiptNumber', Value: 'ABC123XYZ' }] },
      },
    },
  });
  assert.deepEqual(parsed, {
    merchantRequestId: 'm1',
    checkoutRequestId: 'c1',
    resultCode: 0,
    resultDesc: 'The service request is processed successfully.',
    amount: 50,
    receipt: 'ABC123XYZ',
  });
  assert.equal(parseCallback({}), null);
});
