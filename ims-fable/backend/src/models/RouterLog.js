import mongoose from 'mongoose';

const routerLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true }, // create, update, delete, disable, enable, sync
    targetType: { type: String, enum: ['user', 'profile', 'system'], required: true },
    targetId: { type: String, index: true }, // username or profile name
    payload: { type: mongoose.Schema.Types.Mixed },
    response: { type: mongoose.Schema.Types.Mixed },
    success: { type: Boolean, required: true, index: true },
    error: { type: String },
    durationMs: { type: Number },
    initiatedBy: { type: String, enum: ['system', 'admin', 'payment', 'voucher'], default: 'system' },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', index: true },
  },
  { timestamps: true }
);

routerLogSchema.index({ createdAt: -1 });
routerLogSchema.index({ action: 1, success: 1 });

export const RouterLog = mongoose.model('RouterLog', routerLogSchema);