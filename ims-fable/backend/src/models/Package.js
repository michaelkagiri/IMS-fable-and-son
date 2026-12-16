import mongoose from 'mongoose';

const packageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'KES' },
    durationMinutes: { type: Number, required: true, min: 1 },
    dataLimitMB: { type: Number, min: 0 },
    speedProfile: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    // For display
    label: { type: String, trim: true }, // e.g., "1 Hour", "1 Day", "5 GB"
    color: { type: String, default: '#3b82f6' }, // Tailwind color for UI
  },
  { timestamps: true }
);

packageSchema.index({ isActive: 1, sortOrder: 1 });

export const Package = mongoose.model('Package', packageSchema);