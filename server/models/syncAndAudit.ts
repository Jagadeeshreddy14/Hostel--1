import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const SessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    deviceId: { type: String, required: true, trim: true, index: true },
    refreshTokenHash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null, index: true },
    userAgent: { type: String, default: '', maxlength: 300 },
    ipAddress: { type: String, default: '', maxlength: 64 },
  },
  { timestamps: true }
);
SessionSchema.index({ userId: 1, deviceId: 1, revokedAt: 1 });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const DeviceSchema = new Schema(
  {
    deviceId: { type: String, required: true, trim: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    deviceName: { type: String, required: true, trim: true, maxlength: 140 },
    deviceType: {
      type: String,
      enum: ['WINDOWS_DESKTOP', 'ANDROID_PWA', 'WEB'],
      required: true,
    },
    lastSeenAt: { type: Date, default: Date.now, index: true },
    lastSyncAt: { type: Date, default: null },
    isTrusted: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
DeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });
DeviceSchema.index({ hostelId: 1, isTrusted: 1 });

const AuditLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, trim: true, index: true },
    resource: { type: String, required: true, trim: true },
    resourceId: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now, index: true },
    deviceId: { type: String, default: '' },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);
AuditLogSchema.index({ hostelId: 1, timestamp: -1 });
AuditLogSchema.index({ hostelId: 1, resource: 1, resourceId: 1 });

const SyncEventSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    deviceId: { type: String, default: '' },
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

const BackupRecordSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    algorithm: { type: String, enum: ['AES-256-GCM'], default: 'AES-256-GCM' },
    checksumSha256: { type: String, required: true, trim: true, index: true },
    ivHex: { type: String, required: true, trim: true },
    authTagHex: { type: String, required: true, trim: true },
    byteSize: { type: Number, required: true, min: 0 },
    totalRecords: { type: Number, required: true, min: 0 },
    recordCounts: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['COMPLETED', 'VERIFIED', 'RESTORED'],
      default: 'COMPLETED',
    },
    notes: { type: String, default: '', maxlength: 300 },
    lastVerifiedAt: { type: Date, default: null },
    lastRestoredAt: { type: Date, default: null },
  },
  { timestamps: true }
);
BackupRecordSchema.index({ hostelId: 1, createdAt: -1 });

export type SessionDoc = InferSchemaType<typeof SessionSchema>;
export type DeviceDoc = InferSchemaType<typeof DeviceSchema>;
export type AuditLogDoc = InferSchemaType<typeof AuditLogSchema>;
export type SyncEventDoc = InferSchemaType<typeof SyncEventSchema>;
export type BackupRecordDoc = InferSchemaType<typeof BackupRecordSchema>;

export const Session = mongoose.models.Session || mongoose.model('Session', SessionSchema);
export const Device = mongoose.models.Device || mongoose.model('Device', DeviceSchema);
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const SyncEvent = mongoose.models.SyncEvent || mongoose.model('SyncEvent', SyncEventSchema);
export const BackupRecord =
  mongoose.models.BackupRecord || mongoose.model('BackupRecord', BackupRecordSchema);

