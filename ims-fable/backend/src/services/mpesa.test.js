import { describe, it, assert, before } from 'node:test';
import { mpesa } from './mpesa.js';

describe('M-Pesa callback parsing', () => {
  const successCallback = {
    Body: {
      stkCallback: {
        MerchantRequestID: '12345-67890',
        CheckoutRequestID: 'ws_CO_123456789',
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CallbackMetadata: {
          Item: [
            { Name: 'Amount', Value: 100 },
            { Name: 'MpesaReceiptNumber', Value: 'NLJ7RT61SV' },
            { Name: 'TransactionDate', Value: 20241216103000 },
            { Name: 'PhoneNumber', Value: 254712345678 },
          ],
        },
      },
    },
  };

  const failedCallback = {
    Body: {
      stkCallback: {
        MerchantRequestID: '12345-67890',
        CheckoutRequestID: 'ws_CO_123456789',
        ResultCode: 1032,
        ResultDesc: 'Request cancelled by user',
        CallbackMetadata: null,
      },
    },
  };

  const timeoutCallback = {
    Body: {
      stkCallback: {
        MerchantRequestID: '12345-67890',
        CheckoutRequestID: 'ws_CO_123456789',
        ResultCode: 1,
        ResultDesc: 'Transaction timed out',
        CallbackMetadata: null,
      },
    },
  };

  describe('parseCallback', () => {
    it('parses successful payment', () => {
      const result = mpesa.parseCallback(successCallback);

      assert.strictEqual(result.valid, true);
      assert.strictEqual(result.resultCode, 0);
      assert.strictEqual(result.mpesaReceiptNumber, 'NLJ7RT61SV');
      assert.strictEqual(result.amount, 100);
      assert.strictEqual(result.phoneNumber, '254712345678');
      assert.ok(result.transactionDate instanceof Date);
      assert.strictEqual(result.checkoutRequestID, 'ws_CO_123456789');
      assert.strictEqual(result.merchantRequestID, '12345-67890');
    });

    it('parses failed payment', () => {
      const result = mpesa.parseCallback(failedCallback);

      assert.strictEqual(result.valid, true);
      assert.strictEqual(result.resultCode, 1032);
      assert.strictEqual(result.resultDesc, 'Request cancelled by user');
      assert.strictEqual(result.mpesaReceiptNumber, null);
      assert.strictEqual(result.amount, null);
      assert.strictEqual(result.phoneNumber, null);
    });

    it('parses timeout', () => {
      const result = mpesa.parseCallback(timeoutCallback);

      assert.strictEqual(result.valid, true);
      assert.strictEqual(result.resultCode, 1);
      assert.strictEqual(result.resultDesc, 'Transaction timed out');
    });

    it('rejects invalid format', () => {
      const result = mpesa.parseCallback({});
      assert.strictEqual(result.valid, false);
      assert.ok(result.error);
    });

    it('rejects missing stkCallback', () => {
      const result = mpesa.parseCallback({ Body: {} });
      assert.strictEqual(result.valid, false);
    });
  });
});