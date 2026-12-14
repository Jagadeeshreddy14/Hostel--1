import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const AuditLogSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, required: true, trim: true },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);
AuditLogSchema.index({ hostelId: 1, createdAt: -1 });
AuditLogSchema.index({ hostelId: 1, entityType: 1, entityId: 1 });

const DeviceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deviceKey: { type: String, required: true, trim: true },
    deviceName: { type: String, required: true, trim: true },
    platform: { type: String, enum: ['WINDOWS_DESKTOP', 'ANDROID_PWA', 'WEB'], required: true },
    lastSyncAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
DeviceSchema.index({ hostelId: 1, deviceKey: 1 }, { unique: true });

const SyncEventSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    deviceId: { type: Schema.Types.ObjectId, ref: 'Device', default: null },
    idempotencyKey: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, default: '' },
    operation: { type: String, enum: ['CREATE', 'UPDATE', 'TRANSFER'], required: true },
    status: { type: String, enum: ['APPLIED', 'CONFLICT', 'FAILED'], required: true },
    conflictReason: { type: String, default: '' },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
SyncEventSchema.index({ hostelId: 1, idempotencyKey: 1 }, { unique: true });
SyncEventSchema.index({ hostelId: 1, syncedAt: -1 });

export type AuditLogDoc = InferSchemaType<typeof AuditLogSchema>;
export type DeviceDoc = InferSchemaType<typeof DeviceSchema>;
export type SyncEventDoc = InferSchemaType<typeof SyncEventSchema>;

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const Device = mongoose.models.Device || mongoose.model('Device', DeviceSchema);
export const SyncEvent = mongoose.models.SyncEvent || mongoose.model('SyncEvent', SyncEventSchema);
