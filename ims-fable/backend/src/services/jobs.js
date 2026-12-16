import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { connectDB } from '../db/mongoose.js';
import { HotspotUser } from '../models/HotspotUser.js';
import { Payment } from '../models/Payment.js';
import { Voucher } from '../models/Voucher.js';
import { mikrotik, syncHotspotUserToRouter, logoutUserFromRouter, removeHotspotUserFromRouter } from './mikrotik.js';
import { mpesa } from './mpesa.js';

let jobsRunning = false;
let jobInterval = null;

export async function startJobs() {
  if (jobsRunning) {
    logger.warn('Jobs already running');
    return;
  }

  await connectDB();
  jobsRunning = true;

  // Run every minute
  jobInterval = setInterval(runAllJobs, 60 * 1000);

  // Run immediately on start
  runAllJobs().catch(err => logger.error({ err }, 'Initial job run failed'));

  logger.info('Background jobs started');
}

export async function stopJobs() {
  if (jobInterval) {
    clearInterval(jobInterval);
    jobInterval = null;
  }
  jobsRunning = false;
  logger.info('Background jobs stopped');
}

async function runAllJobs() {
  const start = Date.now();
  try {
    await Promise.allSettled([
      expireHotspotUsers(),
      retryFailedPayments(),
      retryRouterSync(),
      expireVouchers(),
    ]);
  } catch (error) {
    logger.error({ err: error }, 'Job run failed');
  }
  const duration = Date.now() - start;
  if (duration > 5000) {
    logger.warn({ duration }, 'Job run took longer than 5s');
  }
}

async function expireHotspotUsers() {
  const now = new Date();
  const expiredUsers = await HotspotUser.find({
    status: 'active',
    expiresAt: { $lte: now },
  }).limit(100);

  if (expiredUsers.length === 0) return;

  logger.info({ count: expiredUsers.length }, 'Expiring hotspot users');

  for (const user of expiredUsers) {
    try {
      // Logout from router first
      await logoutUserFromRouter(user.username);
      // Then remove from router
      await removeHotspotUserFromRouter(user.username);

      user.status = 'expired';
      user.routerSynced = true;
      user.lastRouterSyncAt = new Date();
      await user.save();
    } catch (error) {
      logger.error({ err: error, username: user.username }, 'Failed to expire user');
    }
  }
}

async function retryFailedPayments() {
  // Find pending payments older than 5 minutes that haven't been retried too many times
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  const pendingPayments = await Payment.find({
    status: 'pending',
    createdAt: { $lte: fiveMinutesAgo },
    retryCount: { $lt: 3 },
  }).limit(20).populate('package');

  if (pendingPayments.length === 0) return;

  logger.info({ count: pendingPayments.length }, 'Retrying pending payments');

  for (const payment of pendingPayments) {
    try {
      const result = await mpesa.querySTKStatus(payment.checkoutRequestID);

      if (result.resultCode === '0') {
        // Payment succeeded - process it
        await processSuccessfulPayment(payment, result);
      } else if (result.resultCode && result.resultCode !== '1032') {
        // 1032 = pending, others = failed/cancelled
        payment.status = 'failed';
        payment.resultCode = parseInt(result.resultCode);
        payment.resultDesc = result.resultDesc;
        await payment.save();
      }

      payment.retryCount += 1;
      payment.lastRetryAt = new Date();
      await payment.save();
    } catch (error) {
      logger.error({ err: error, paymentId: payment._id }, 'Payment retry failed');
      payment.retryCount += 1;
      payment.lastRetryAt = new Date();
      await payment.save();
    }
  }
}

async function processSuccessfulPayment(payment, mpesaResult) {
  payment.status = 'completed';
  payment.mpesaReceiptNumber = mpesaResult.mpesaReceiptNumber || payment.mpesaReceiptNumber;
  payment.resultCode = 0;
  payment.resultDesc = mpesaResult.resultDesc;
  await payment.save();

  // Create hotspot user
  const pkg = payment.package;
  const username = `user_${payment._id.toString().slice(-8)}`;
  const password = generateRandomPassword(8);

  const hotspotUser = await HotspotUser.create({
    username,
    password,
    profile: pkg.speedProfile,
    limitUptime: pkg.durationMinutes * 60,
    status: 'active',
    source: 'payment',
    payment: payment._id,
    activatedAt: new Date(),
    expiresAt: new Date(Date.now() + pkg.durationMinutes * 60 * 1000),
  });

  // Sync to router
  const syncResult = await syncHotspotUserToRouter(hotspotUser);
  if (syncResult.success) {
    hotspotUser.routerSynced = true;
    hotspotUser.lastRouterSyncAt = new Date();
    await hotspotUser.save();
    payment.hotspotUser = username;
    await payment.save();
  } else {
    hotspotUser.routerSyncError = syncResult.error;
    hotspotUser.routerSyncRetries = 1;
    await hotspotUser.save();
  }
}

async function retryRouterSync() {
  const failedUsers = await HotspotUser.find({
    status: 'active',
    routerSynced: false,
    routerSyncRetries: { $lt: 5 },
  }).limit(20).populate('payment').populate('voucher');

  if (failedUsers.length === 0) return;

  logger.info({ count: failedUsers.length }, 'Retrying router sync for failed users');

  for (const user of failedUsers) {
    try {
      const result = await syncHotspotUserToRouter(user);
      if (result.success) {
        user.routerSynced = true;
        user.routerSyncError = undefined;
        user.lastRouterSyncAt = new Date();
      } else {
        user.routerSyncError = result.error;
        user.routerSyncRetries += 1;
      }
      await user.save();
    } catch (error) {
      logger.error({ err: error, username: user.username }, 'Router sync retry failed');
      user.routerSyncRetries += 1;
      user.routerSyncError = error.message;
      await user.save();
    }
  }
}

async function expireVouchers() {
  const now = new Date();
  const result = await Voucher.updateMany(
    { status: 'unused', expiresAt: { $lte: now } },
    { $set: { status: 'expired' } }
  );

  if (result.modifiedCount > 0) {
    logger.info({ count: result.modifiedCount }, 'Expired vouchers');
  }
}

function generateRandomPassword(length = 8) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

export async function runJobsOnce() {
  await connectDB();
  await runAllJobs();
}