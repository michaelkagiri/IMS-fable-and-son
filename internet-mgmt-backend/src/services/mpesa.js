import { env } from '../config/env.js';

const BASE = env.MPESA_ENV === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

export class MpesaError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'MpesaError';
    this.status = status;
    this.body = body;
  }
}

let cachedToken = null; // { value, expiresAt }

async function getToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.value;

  const basic = Buffer.from(`${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`).toString('base64');
  const res = await fetch(`${BASE}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new MpesaError('Could not authenticate with Daraja', res.status, data);

  cachedToken = { value: data.access_token, expiresAt: Date.now() + Number(data.expires_in || 3599) * 1000 };
  return cachedToken.value;
}

// Daraja expects Nairobi time as yyyyMMddHHmmss
function timestamp() {
  return new Date(Date.now() + 3 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14);
}

function credentials() {
  const ts = timestamp();
  const password = Buffer.from(`${env.MPESA_SHORTCODE}${env.MPESA_PASSKEY}${ts}`).toString('base64');
  return { ts, password };
}

async function post(path, body) {
  const token = await getToken();
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) cachedToken = null;
    throw new MpesaError(data.errorMessage || data.ResponseDescription || 'Daraja request failed', res.status, data);
  }
  return data;
}

export const callbackUrl = () => `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/api/payments/callback/${env.MPESA_CALLBACK_SECRET}`;

export async function stkPush({ phone, amount, reference, description }) {
  const { ts, password } = credentials();
  const data = await post('/mpesa/stkpush/v1/processrequest', {
    BusinessShortCode: env.MPESA_SHORTCODE,
    Password: password,
    Timestamp: ts,
    TransactionType: env.MPESA_TRANSACTION_TYPE,
    Amount: amount,
    PartyA: phone,
    PartyB: env.MPESA_SHORTCODE,
    PhoneNumber: phone,
    CallBackURL: callbackUrl(),
    AccountReference: String(reference).slice(0, 12),
    TransactionDesc: String(description).slice(0, 13),
  });
  if (data.ResponseCode !== '0') throw new MpesaError(data.ResponseDescription || 'STK Push rejected', 502, data);
  return { merchantRequestId: data.MerchantRequestID, checkoutRequestId: data.CheckoutRequestID };
}

// Returns { resultCode, resultDesc }. Throws while Safaricom is still processing the request.
export async function stkQuery(checkoutRequestId) {
  const { ts, password } = credentials();
  const data = await post('/mpesa/stkpushquery/v1/query', {
    BusinessShortCode: env.MPESA_SHORTCODE,
    Password: password,
    Timestamp: ts,
    CheckoutRequestID: checkoutRequestId,
  });
  return { resultCode: Number(data.ResultCode), resultDesc: data.ResultDesc };
}

// Flatten the callback payload Safaricom POSTs to us.
export function parseCallback(body) {
  const cb = body?.Body?.stkCallback;
  if (!cb || !cb.CheckoutRequestID) return null;

  const meta = {};
  for (const item of cb.CallbackMetadata?.Item ?? []) meta[item.Name] = item.Value;

  return {
    merchantRequestId: cb.MerchantRequestID,
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: cb.ResultDesc,
    amount: meta.Amount !== undefined ? Number(meta.Amount) : undefined,
    receipt: meta.MpesaReceiptNumber,
  };
}
