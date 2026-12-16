import crypto from 'crypto';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const BASE_URL = config.MPESA_ENV === 'production'
  ? 'https://api.safaricom.co.ke'
  : 'https://sandbox.safaricom.co.ke';

let accessToken = null;
let tokenExpiry = 0;

async function getAccessToken() {
  const now = Date.now();
  if (accessToken && now < tokenExpiry - 60000) {
    return accessToken;
  }

  const auth = Buffer.from(`${config.MPESA_CONSUMER_KEY}:${config.MPESA_CONSUMER_SECRET}`).toString('base64');
  const res = await fetch(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get M-Pesa token: ${res.status} ${text}`);
  }

  const data = await res.json();
  accessToken = data.access_token;
  tokenExpiry = now + (data.expires_in * 1000);
  return accessToken;
}

function generatePassword(timestamp) {
  const str = `${config.MPESA_SHORTCODE}${config.MPESA_PASSKEY}${timestamp}`;
  return Buffer.from(str).toString('base64');
}

function formatPhoneNumber(phone) {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.slice(1);
  } else if (cleaned.startsWith('7') || cleaned.startsWith('1')) {
    cleaned = '254' + cleaned;
  } else if (!cleaned.startsWith('254')) {
    cleaned = '254' + cleaned;
  }
  return cleaned;
}

function generateTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');
  const minute = String(now.getMinutes()).padStart(2, '0');
  const second = String(now.getSeconds()).padStart(2, '0');
  return `${year}${month}${day}${hour}${minute}${second}`;
}

export const mpesa = {
  async stkPush(phoneNumber, amount, accountReference, transactionDesc, callbackUrl) {
    const token = await getAccessToken();
    const timestamp = generateTimestamp();
    const password = generatePassword(timestamp);
    const formattedPhone = formatPhoneNumber(phoneNumber);

    // For Till (Buy Goods), we use the till number if provided, otherwise shortcode
    const partyA = formattedPhone;
    const partyB = config.MPESA_TILL_NUMBER || config.MPESA_SHORTCODE;

    const payload = {
      BusinessShortCode: config.MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: config.MPESA_TRANSACTION_TYPE,
      Amount: Math.round(amount),
      PartyA: partyA,
      PartyB: partyB,
      PhoneNumber: partyA,
      CallBackURL: callbackUrl || config.MPESA_CALLBACK_URL,
      AccountReference: accountReference || config.MPESA_SHORTCODE,
      TransactionDesc: transactionDesc || 'Internet package purchase',
    };

    const res = await fetch(`${BASE_URL}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      logger.error({ payload, response: data }, 'STK Push failed');
      throw new Error(data.errorMessage || `STK Push failed: ${res.status}`);
    }

    if (data.ResponseCode !== '0') {
      logger.error({ payload, response: data }, 'STK Push rejected');
      throw new Error(data.ResponseDescription || 'STK Push rejected');
    }

    return {
      checkoutRequestID: data.CheckoutRequestID,
      merchantRequestID: data.MerchantRequestID,
      responseCode: data.ResponseCode,
      responseDescription: data.ResponseDescription,
      customerMessage: data.CustomerMessage,
    };
  },

  async querySTKStatus(checkoutRequestID) {
    const token = await getAccessToken();
    const timestamp = generateTimestamp();
    const password = generatePassword(timestamp);

    const payload = {
      BusinessShortCode: config.MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestID,
    };

    const res = await fetch(`${BASE_URL}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      logger.error({ payload, response: data }, 'STK Query failed');
      throw new Error(data.errorMessage || `STK Query failed: ${res.status}`);
    }

    return {
      resultCode: data.ResultCode,
      resultDesc: data.ResultDesc,
      checkoutRequestID: data.CheckoutRequestID,
      merchantRequestID: data.MerchantRequestID,
    };
  },

  verifyCallbackSecret(secret) {
    return secret === config.MPESA_CALLBACK_SECRET;
  },

  parseCallback(body) {
    try {
      const stkCallback = body.Body?.stkCallback;
      if (!stkCallback) {
        return { valid: false, error: 'Invalid callback format' };
      }

      const resultCode = stkCallback.ResultCode;
      const resultDesc = stkCallback.ResultDesc;
      const checkoutRequestID = stkCallback.CheckoutRequestID;
      const merchantRequestID = stkCallback.MerchantRequestID;

      let mpesaReceiptNumber = null;
      let amount = null;
      let phoneNumber = null;
      let transactionDate = null;

      if (resultCode === 0 && stkCallback.CallbackMetadata?.Item) {
        for (const item of stkCallback.CallbackMetadata.Item) {
          switch (item.Name) {
            case 'MpesaReceiptNumber':
              mpesaReceiptNumber = item.Value;
              break;
            case 'Amount':
              amount = item.Value;
              break;
            case 'PhoneNumber':
              phoneNumber = String(item.Value);
              break;
            case 'TransactionDate':
              transactionDate = String(item.Value);
              break;
          }
        }
      }

      return {
        valid: true,
        resultCode,
        resultDesc,
        checkoutRequestID,
        merchantRequestID,
        mpesaReceiptNumber,
        amount,
        phoneNumber: phoneNumber ? formatPhoneNumber(phoneNumber) : null,
        transactionDate: transactionDate ? new Date(
          `${transactionDate.slice(0,4)}-${transactionDate.slice(4,6)}-${transactionDate.slice(6,8)}T${transactionDate.slice(8,10)}:${transactionDate.slice(10,12)}:${transactionDate.slice(12,14)}`
        ) : null,
      };
    } catch (error) {
      logger.error({ err: error, body }, 'Failed to parse M-Pesa callback');
      return { valid: false, error: error.message };
    }
  },
};

export { formatPhoneNumber, generateTimestamp };