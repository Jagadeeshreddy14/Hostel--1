import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const StaffSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    roleTitle: { type: String, required: true, trim: true, maxlength: 80 },
    mobile: { type: String, required: true, trim: true, match: /^[6-9]\d{9}$/ },
    joiningDate: { type: Date, required: true, default: Date.now },
    monthlySalary: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
StaffSchema.index({ hostelId: 1, status: 1 });

const AttendanceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: ['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'], required: true },
    checkInTime: { type: String, default: '' },
    checkOutTime: { type: String, default: '' },
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
AttendanceSchema.index({ hostelId: 1, staffId: 1, date: 1 }, { unique: true });

const MaintenanceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', default: null },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', default: null },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: {
      type: String,
      enum: ['PLUMBING', 'ELECTRICAL', 'CLEANING', 'CARPENTRY', 'INTERNET', 'OTHER'],
      default: 'OTHER',
    },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'], default: 'OPEN', index: true },
    reportedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
MaintenanceSchema.index({ hostelId: 1, status: 1, reportedAt: -1 });

const VisitorSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    visitorName: { type: String, required: true, trim: true, maxlength: 120 },
    visitorMobile: { type: String, required: true, trim: true, match: /^[6-9]\d{9}$/ },
    purpose: { type: String, required: true, trim: true, maxlength: 200 },
    checkInAt: { type: Date, required: true, default: Date.now, index: true },
    checkOutAt: { type: Date, default: null },
    loggedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
VisitorSchema.index({ hostelId: 1, checkInAt: -1 });

const FoodMenuSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    dayOfWeek: {
      type: String,
      enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
      required: true,
    },
    breakfast: { type: String, default: '', trim: true },
    lunch: { type: String, default: '', trim: true },
    snacks: { type: String, default: '', trim: true },
    dinner: { type: String, default: '', trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
FoodMenuSchema.index({ hostelId: 1, dayOfWeek: 1 }, { unique: true });

const NotificationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    category: {
      type: String,
      enum: ['RENT_REMINDER', 'PAYMENT', 'MAINTENANCE', 'SYSTEM'],
      default: 'SYSTEM',
    },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
NotificationSchema.index({ hostelId: 1, isRead: 1, createdAt: -1 });

export type StaffDoc = InferSchemaType<typeof StaffSchema>;
export type AttendanceDoc = InferSchemaType<typeof AttendanceSchema>;
export type MaintenanceDoc = InferSchemaType<typeof MaintenanceSchema>;
export type VisitorDoc = InferSchemaType<typeof VisitorSchema>;
export type FoodMenuDoc = InferSchemaType<typeof FoodMenuSchema>;
export type NotificationDoc = InferSchemaType<typeof NotificationSchema>;

export const Staff = mongoose.models.Staff || mongoose.model('Staff', StaffSchema);
export const Attendance =
  mongoose.models.Attendance || mongoose.model('Attendance', AttendanceSchema);
export const Maintenance =
  mongoose.models.Maintenance || mongoose.model('Maintenance', MaintenanceSchema);
export const Visitor = mongoose.models.Visitor || mongoose.model('Visitor', VisitorSchema);
export const FoodMenu = mongoose.models.FoodMenu || mongoose.model('FoodMenu', FoodMenuSchema);
export const Notification =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
