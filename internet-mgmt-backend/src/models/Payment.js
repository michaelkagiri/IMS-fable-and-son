import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    ref: { type: String, required: true, unique: true }, // public, unguessable id used by the portal
    package: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', required: true },
    packageSnapshot: {
      name: String,
      durationMinutes: Number,
      dataLimitMb: Number,
      mikrotikProfile: String,
    },
    phone: { type: String, required: true },
    amount: { type: Number, required: true },
    mac: { type: String, default: null },

    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'cancelled'],
      default: 'pending',
    },
    checkoutRequestId: { type: String, index: { unique: true, sparse: true } },
    merchantRequestId: String,
    mpesaReceipt: String,
    resultCode: Number,
    resultDesc: String,
    paidAt: Date,

    accessStatus: {
      type: String,
      enum: ['none', 'active', 'expired', 'failed'],
      default: 'none',
    },
    hotspotUsername: String,
    hotspotPassword: String,
    activatedAt: Date,
    expiresAt: Date,
    activationError: String,
    activationAttempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ accessStatus: 1, expiresAt: 1 });
paymentSchema.index({ phone: 1, createdAt: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
