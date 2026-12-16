import express from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { Payment } from '../models/Payment.js';
import { Package } from '../models/Package.js';
import { HotspotUser } from '../models/HotspotUser.js';
import { Voucher } from '../models/Voucher.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { paymentLimiter, callbackLimiter } from '../middleware/rateLimiter.js';
import { mpesa } from '../services/mpesa.js';
import { syncHotspotUserToRouter, logoutUserFromRouter, removeHotspotUserFromRouter } from '../services/mikrotik.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const initiateSchema = z.object({
  packageId: z.string().min(1),
  phoneNumber: z.string().min(10).max(15),
  customerRef: z.string().optional(),
});

const querySchema = z.object({
  status: z.enum(['pending', 'completed', 'failed', 'cancelled', 'timeout']).optional(),
  phoneNumber: z.string().optional(),
  mpesaReceiptNumber: z.string().optional(),
  customerRef: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

// Customer portal: initiate payment
router.post('/initiate', paymentLimiter, validateBody(initiateSchema), asyncHandler(async (req, res) => {
  const { packageId, phoneNumber, customerRef } = req.validated;

  const pkg = await Package.findById(packageId);
  if (!pkg || !pkg.isActive) {
    throw new AppError('Package not found or inactive', 404, 'PACKAGE_NOT_FOUND');
  }

  // Generate customer reference if not provided
  const ref = customerRef || Payment.generateCustomerRef();

  // Create pending payment
  const payment = await Payment.create({
    package: pkg._id,
    phoneNumber: mpesa.formatPhoneNumber(phoneNumber),
    amount: pkg.price,
    accountReference: pkg.name,
    transactionDesc: `Internet package: ${pkg.name}`,
    status: 'pending',
    customerRef: ref,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  // Initiate STK Push
  try {
    const result = await mpesa.stkPush(
      phoneNumber,
      pkg.price,
      pkg.name,
      `Internet package: ${pkg.name}`,
      undefined // uses default callback URL
    );

    payment.checkoutRequestID = result.checkoutRequestID;
    payment.merchantRequestID = result.merchantRequestID;
    await payment.save();

    res.json({
      payment: {
        id: payment._id,
        customerRef: payment.customerRef,
        checkoutRequestID: payment.checkoutRequestID,
        amount: payment.amount,
        status: payment.status,
      },
      stkPush: {
        checkoutRequestID: result.checkoutRequestID,
        merchantRequestID: result.merchantRequestID,
        customerMessage: result.customerMessage,
      },
    });
  } catch (error) {
    payment.status = 'failed';
    payment.resultDesc = error.message;
    await payment.save();
    throw error;
  }
}));

// Customer portal: check payment status
router.get('/status/:customerRef', asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ customerRef: req.params.customerRef })
    .populate('package', 'name price durationMinutes speedProfile')
    .populate('hotspotUser')
    .populate('voucher');

  if (!payment) {
    throw new AppError('Payment not found', 404, 'NOT_FOUND');
  }

  res.json({ payment });
}));

// M-Pesa callback
router.post('/callback', callbackLimiter, asyncHandler(async (req, res) => {
  const secret = req.headers['x-callback-secret'] || req.query.secret;
  if (!mpesa.verifyCallbackSecret(secret)) {
    logger.warn({ ip: req.ip }, 'Invalid callback secret');
    return res.status(401).json({ error: 'Invalid secret' });
  }

  const parsed = mpesa.parseCallback(req.body);

  if (!parsed.valid) {
    logger.error({ body: req.body, error: parsed.error }, 'Invalid callback format');
    return res.status(400).json({ error: 'Invalid callback' });
  }

  const payment = await Payment.findOne({ checkoutRequestID: parsed.checkoutRequestID })
    .populate('package');

  if (!payment) {
    logger.warn({ checkoutRequestID: parsed.checkoutRequestID }, 'Payment not found for callback');
    return res.status(404).json({ error: 'Payment not found' });
  }

  // Prevent duplicate processing
  if (payment.status === 'completed') {
    logger.info({ paymentId: payment._id }, 'Duplicate callback ignored');
    return res.json({ message: 'Already processed' });
  }

  if (parsed.resultCode === 0) {
    // Success
    payment.status = 'completed';
    payment.mpesaReceiptNumber = parsed.mpesaReceiptNumber;
    payment.resultCode = 0;
    payment.resultDesc = parsed.resultDesc;
    payment.callbackData = req.body;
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

    logger.info({ paymentId: payment._id, username }, 'Payment completed, user created');
  } else {
    // Failed
    payment.status = 'failed';
    payment.resultCode = parsed.resultCode;
    payment.resultDesc = parsed.resultDesc;
    payment.callbackData = req.body;
    await payment.save();

    logger.info({ paymentId: payment._id, resultCode: parsed.resultCode }, 'Payment failed');
  }

  res.json({ message: 'Callback processed' });
}));

// M-Pesa timeout
router.post('/timeout', callbackLimiter, asyncHandler(async (req, res) => {
  const { CheckoutRequestID } = req.body;
  const payment = await Payment.findOne({ checkoutRequestID: CheckoutRequestID });

  if (payment && payment.status === 'pending') {
    payment.status = 'timeout';
    payment.resultDesc = 'Transaction timed out';
    await payment.save();
    logger.info({ paymentId: payment._id }, 'Payment timed out');
  }

  res.json({ message: 'Timeout processed' });
}));

// Admin: list payments
router.get('/', authenticateAdmin, validateQuery(querySchema), asyncHandler(async (req, res) => {
  const { status, phoneNumber, mpesaReceiptNumber, customerRef, page = 1, limit = 50, startDate, endDate } = req.validatedQuery;

  const filter = {};
  if (status) filter.status = status;
  if (phoneNumber) filter.phoneNumber = phoneNumber;
  if (mpesaReceiptNumber) filter.mpesaReceiptNumber = mpesaReceiptNumber;
  if (customerRef) filter.customerRef = customerRef;
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('package', 'name price durationMinutes speedProfile')
      .populate('hotspotUser', 'username status expiresAt')
      .populate('voucher', 'code')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);

  res.json({
    payments,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}));

// Admin: connect user manually (for failed router sync)
router.post('/:id/connect', authenticateAdmin, asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate('package');
  if (!payment) {
    throw new AppError('Payment not found', 404, 'NOT_FOUND');
  }

  if (payment.status !== 'completed') {
    throw new AppError('Payment not completed', 400, 'INVALID_STATUS');
  }

  if (payment.hotspotUser) {
    throw new AppError('User already connected', 400, 'ALREADY_CONNECTED');
  }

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
    throw new AppError(`Router sync failed: ${syncResult.error}`, 500, 'ROUTER_SYNC_FAILED');
  }

  res.json({ hotspotUser, payment });
}));

function generateRandomPassword(length = 8) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

export default router;