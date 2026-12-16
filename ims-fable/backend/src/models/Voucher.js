import mongoose from 'mongoose';

const voucherSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    package: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', required: true, index: true },
    batch: { type: String, index: true },
    status: {
      type: String,
      enum: ['unused', 'used', 'revoked', 'expired'],
      default: 'unused',
      index: true,
    },
    // When used
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotspotUser', index: true },
    usedAt: { type: Date },
    expiresAt: { type: Date, index: true },

    // Metadata
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', index: true },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

voucherSchema.index({ status: 1, expiresAt: 1 });
voucherSchema.index({ batch: 1, createdAt: -1 });

// Generate a clean voucher code (no confusing chars)
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generateCode(length = 8) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  }
  return code;
}

voucherSchema.statics.generateCodes = async function (count, pkg, options = {}) {
  const codes = [];
  const batch = options.batch || `BATCH-${Date.now().toString(36).toUpperCase()}`;
  const expiresAt = options.expiresAt || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

  for (let i = 0; i < count; i++) {
    let code;
    let exists = true;
    let attempts = 0;

    // Ensure uniqueness
    while (exists && attempts < 10) {
      code = generateCode(options.length || 8);
      exists = await this.exists({ code });
      attempts++;
    }

    if (exists) {
      throw new Error('Failed to generate unique voucher code after 10 attempts');
    }

    codes.push({
      code,
      package: pkg._id,
      batch,
      expiresAt,
      createdBy: options.createdBy,
      notes: options.notes,
    });
  }

  return this.insertMany(codes);
};

export const Voucher = mongoose.model('Voucher', voucherSchema);