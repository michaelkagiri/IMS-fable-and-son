import mongoose from 'mongoose';

const packageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300 },
    priceKes: { type: Number, required: true, min: 1 }, // whole shillings (STK Push needs integers)
    durationMinutes: { type: Number, required: true, min: 1 },
    dataLimitMb: { type: Number, min: 1, default: null }, // null = unlimited data
    mikrotikProfile: { type: String, trim: true, default: null }, // hotspot user profile (speed limits)
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Package = mongoose.model('Package', packageSchema);
