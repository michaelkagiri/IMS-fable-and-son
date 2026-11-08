import { Payment } from '../models/Payment.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { randomCode } from '../utils/codes.js';
import * as mikrotik from './mikrotik.js';

const MAX_ACTIVATION_ATTEMPTS = 5;

/**
 * Record the outcome of an STK Push. Safe to call more than once for the same
 * payment (callback + reconcile job): only the first call that finds the payment
 * still "pending" changes anything. Returns the updated payment, or null if it
 * was unknown or already settled.
 */
export async function settlePayment({ checkoutRequestId, resultCode, resultDesc, amount, receipt, merchantRequestId }) {
  const current = await Payment.findOne({ checkoutRequestId });
  if (!current || current.status !== 'pending') return null;

  const update = { resultCode, resultDesc };
  if (merchantRequestId) update.merchantRequestId = merchantRequestId;

  if (resultCode === 0) {
    if (amount !== undefined && amount < current.amount) {
      update.status = 'failed';
      update.resultDesc = `Amount mismatch: expected ${current.amount}, received ${amount}`;
      logger.error({ ref: current.ref, expected: current.amount, amount }, 'M-Pesa amount mismatch');
    } else {
      update.status = 'paid';
      update.paidAt = new Date();
      if (receipt) update.mpesaReceipt = receipt;
    }
  } else {
    update.status = resultCode === 1032 ? 'cancelled' : 'failed';
  }

  // The status filter makes this atomic: a concurrent settle loses the race and gets null.
  const settled = await Payment.findOneAndUpdate(
    { _id: current._id, status: 'pending' },
    { $set: update },
    { returnDocument: 'after' },
  );
  return settled;
}

/** Create the hotspot account for a paid payment and start the access clock. */
export async function activatePayment(paymentOrId) {
  const payment = paymentOrId?._id ? paymentOrId : await Payment.findById(paymentOrId);
  if (!payment) throw new Error('Payment not found');
  if (payment.status !== 'paid') throw new Error('Payment is not paid');
  if (payment.accessStatus === 'active') return payment;

  // Claim the activation so overlapping callers/jobs don't both create a router account.
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, accessStatus: { $in: ['none', 'failed'] } },
    { $inc: { activationAttempts: 1 } },
    { returnDocument: 'after' },
  );
  if (!claimed) return payment;

  const username = claimed.hotspotUsername || randomCode(8, 'P');
  const password = claimed.hotspotPassword || randomCode(6);
  const snap = claimed.packageSnapshot;

  try {
    await mikrotik.createHotspotUser({
      name: username,
      password,
      profile: snap.mikrotikProfile,
      minutes: snap.durationMinutes,
      dataLimitMb: snap.dataLimitMb,
      mac: claimed.mac,
      comment: `mpesa ${claimed.mpesaReceipt || claimed.ref} ${claimed.phone}`,
    });
  } catch (err) {
    // A previous attempt may have created the user before failing to respond.
    const alreadyThere = await mikrotik.findHotspotUser(username).catch(() => null);
    if (!alreadyThere) {
      await Payment.updateOne(
        { _id: claimed._id },
        { $set: { accessStatus: 'failed', activationError: err.message, hotspotUsername: username, hotspotPassword: password } },
      );
      logger.error({ err, ref: claimed.ref }, 'Hotspot activation failed');
      throw err;
    }
  }

  const now = new Date();
  return Payment.findByIdAndUpdate(
    claimed._id,
    {
      $set: {
        accessStatus: 'active',
        hotspotUsername: username,
        hotspotPassword: password,
        activatedAt: now,
        expiresAt: new Date(now.getTime() + snap.durationMinutes * 60_000),
        activationError: null,
      },
    },
    { returnDocument: 'after' },
  );
}

export const canRetryActivation = (p) => p.activationAttempts < MAX_ACTIVATION_ATTEMPTS;

export function isAllowedCallbackIp(ip) {
  if (!env.mpesaCallbackIps.length) return true;
  const clean = String(ip || '').replace(/^::ffff:/, '');
  return env.mpesaCallbackIps.includes(clean);
}
