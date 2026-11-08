import { Payment } from '../models/Payment.js';
import { logger } from '../utils/logger.js';
import * as mikrotik from '../services/mikrotik.js';
import * as mpesa from '../services/mpesa.js';
import { settlePayment, activatePayment, canRetryActivation } from '../services/payments.js';

const PENDING_QUERY_AFTER_MS = 90_000; // give the callback a chance first
const PENDING_GIVE_UP_MS = 15 * 60_000;

// Wall-clock expiry: remove the router account of anyone whose paid time has run out.
async function expireAccess() {
  const due = await Payment.find({ accessStatus: 'active', expiresAt: { $lte: new Date() } }).limit(100);
  for (const p of due) {
    try {
      await mikrotik.removeHotspotUser(p.hotspotUsername);
      await Payment.updateOne({ _id: p._id }, { $set: { accessStatus: 'expired' } });
    } catch (err) {
      logger.warn({ err, ref: p.ref }, 'Expiry failed, will retry');
    }
  }
}

// If the callback never arrives, ask Daraja what happened.
async function reconcilePending() {
  const now = Date.now();
  const stale = await Payment.find({
    status: 'pending',
    checkoutRequestId: { $exists: true },
    createdAt: { $lte: new Date(now - PENDING_QUERY_AFTER_MS) },
  }).limit(50);

  for (const p of stale) {
    if (now - p.createdAt.getTime() > PENDING_GIVE_UP_MS) {
      await Payment.updateOne({ _id: p._id, status: 'pending' }, { $set: { status: 'failed', resultDesc: 'No response from M-Pesa' } });
      continue;
    }
    try {
      const { resultCode, resultDesc } = await mpesa.stkQuery(p.checkoutRequestId);
      const settled = await settlePayment({ checkoutRequestId: p.checkoutRequestId, resultCode, resultDesc });
      if (settled?.status === 'paid') await activatePayment(settled);
    } catch (err) {
      // Daraja errors while the request is still being processed; try again next tick
      logger.debug({ err: err.message, ref: p.ref }, 'STK query not ready');
    }
  }
}

// Paid but the router was unreachable earlier.
async function retryActivations() {
  const stuck = await Payment.find({
    status: 'paid',
    accessStatus: { $in: ['none', 'failed'] },
    paidAt: { $gte: new Date(Date.now() - 24 * 3600_000) },
  }).limit(50);

  for (const p of stuck) {
    if (!canRetryActivation(p)) continue;
    await activatePayment(p).catch(() => {}); // already logged inside
  }
}

export function startJobs({ intervalMs = 60_000 } = {}) {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (const job of [retryActivations, reconcilePending, expireAccess]) {
        await job().catch((err) => logger.error({ err, job: job.name }, 'Job failed'));
      }
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, intervalMs);
  timer.unref();
  logger.info({ intervalMs }, 'Background jobs started');
  return () => clearInterval(timer);
}
