import mongoose from 'mongoose';

const hotspotUserSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, index: true },
    password: { type: String, required: true },
    profile: { type: String, required: true }, // speed profile name on router
    limitUptime: { type: Number, required: true }, // seconds
    bytesIn: { type: Number, default: 0 },
    bytesOut: { type: Number, default: 0 },
    packetsIn: { type: Number, default: 0 },
    packetsOut: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'expired', 'disabled', 'pending'],
      default: 'pending',
      index: true,
    },
    // Source
    source: { type: String, enum: ['payment', 'voucher', 'manual'], default: 'manual' },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', index: true },
    voucher: { type: mongoose.Schema.Types.ObjectId, ref: 'Voucher', index: true },

    // Timing
    activatedAt: { type: Date },
    expiresAt: { type: Date, index: true },
    lastSeenAt: { type: Date },

    // Router sync
    routerSynced: { type: Boolean, default: false },
    routerSyncError: { type: String },
    routerSyncRetries: { type: Number, default: 0 },
    lastRouterSyncAt: { type: Date },

    // Device info
    macAddress: { type: String },
    ipAddress: { type: String },
    deviceName: { type: String },
  },
  { timestamps: true }
);

hotspotUserSchema.index({ status: 1, expiresAt: 1 });
hotspotUserSchema.index({ activatedAt: -1 });

export const HotspotUser = mongoose.model('HotspotUser', hotspotUserSchema);