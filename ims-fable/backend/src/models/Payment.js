import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    // M-Pesa fields
    checkoutRequestID: { type: String, unique: true, sparse: true, index: true },
    merchantRequestID: { type: String, index: true },
    mpesaReceiptNumber: { type: String, unique: true, sparse: true, index: true },
    phoneNumber: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    accountReference: { type: String, trim: true },
    transactionDesc: { type: String, trim: true },

    // Our fields
    package: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'cancelled', 'timeout'],
      default: 'pending',
      index: true,
    },
    resultCode: { type: Number },
    resultDesc: { type: String },
    callbackData: { type: mongoose.Schema.Types.Mixed },
    retryCount: { type: Number, default: 0 },
    lastRetryAt: { type: Date },

    // Link to created user/session
    hotspotUser: { type: String, index: true },
    voucher: { type: mongoose.Schema.Types.ObjectId, ref: 'Voucher', index: true },

    // Customer reference for support
    customerRef: { type: String, unique: true, sparse: true, index: true },

    // Metadata
    ipAddress: { type: String },
    userAgent: { type: String },
  },
  { timestamps: true }
);

paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

// Generate a short customer reference
paymentSchema.statics.generateCustomerRef = function () {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let ref = '';
  for (let i = 0; i < 8; i++) {
    ref += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return ref;
};

export const Payment = mongoose.model('Payment', paymentSchema);