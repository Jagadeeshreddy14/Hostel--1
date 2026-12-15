import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { USER_ROLES, type UserRoleType } from '../security/permissions.ts';

export { USER_ROLES, type UserRoleType };

const OrganizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    ownerEmail: { type: String, required: true, trim: true, lowercase: true },
    plan: { type: String, enum: ['STARTER', 'COMMERCIAL', 'ENTERPRISE'], default: 'COMMERCIAL' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const HostelSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    slug: { type: String, default: '', trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    type: { type: String, enum: ['BOYS', 'GIRLS', 'CO_LIVING'], default: 'BOYS' },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    capacity: { type: Number, required: true, min: 1, max: 5000 },
    logo: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    ownerName: { type: String, default: '', trim: true, maxlength: 120 },
    contactDetails: {
      contactNumber: { type: String, default: '', trim: true, maxlength: 20 },
      alternateContactNumber: { type: String, default: '', trim: true, maxlength: 20 },
      email: { type: String, default: '', trim: true, lowercase: true, maxlength: 140 },
    },
    address: {
      fullAddress: { type: String, default: '', trim: true, maxlength: 300 },
      area: { type: String, default: 'Dilsukhnagar', trim: true, maxlength: 100 },
      city: { type: String, default: 'Hyderabad', trim: true, maxlength: 100 },
      state: { type: String, default: 'Telangana', trim: true, maxlength: 100 },
      pinCode: { type: String, default: '500060', trim: true, maxlength: 12 },
      googleMapsLocation: { type: String, default: '', trim: true, maxlength: 500 },
      website: { type: String, default: '', trim: true, maxlength: 200 },
    },
    businessDetails: {
      registeredBusinessName: { type: String, default: '', trim: true, maxlength: 160 },
      gstin: { type: String, default: '', trim: true, uppercase: true, maxlength: 20 },
      businessRegistrationNumber: { type: String, default: '', trim: true, maxlength: 60 },
    },
    operatingSettings: {
      receptionHours: { type: String, default: '07:00 AM - 10:00 PM', trim: true, maxlength: 80 },
      staffOperatingHours: { type: String, default: '06:00 AM - 10:30 PM', trim: true, maxlength: 80 },
      visitorTimings: { type: String, default: '09:00 AM - 08:00 PM', trim: true, maxlength: 80 },
      emergencyContacts: [
        {
          label: { type: String, required: true, trim: true, maxlength: 80 },
          phone: { type: String, required: true, trim: true, maxlength: 20 },
        },
      ],
      notificationPreferences: {
        rentReminders: { type: Boolean, default: true },
        paymentAlerts: { type: Boolean, default: true },
        maintenanceAlerts: { type: Boolean, default: true },
        visitorAlerts: { type: Boolean, default: true },
      },
      rentReminderSettings: {
        enabled: { type: Boolean, default: true },
        daysBeforeDue: { type: Number, default: 3, min: 0, max: 15 },
        repeatIntervalDays: { type: Number, default: 2, min: 1, max: 15 },
      },
      currency: { type: String, default: 'INR', trim: true },
      dateFormat: { type: String, default: 'DD-MM-YYYY', trim: true },
      timezone: { type: String, default: 'Asia/Kolkata', trim: true },
    },
    upiId: { type: String, default: '', trim: true },
    upiDisplayName: { type: String, default: '', trim: true },
    contactMobile: { type: String, default: '', trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'], default: 'ACTIVE', index: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
HostelSchema.index({ organizationId: 1, code: 1 }, { unique: true });
HostelSchema.index({ organizationId: 1, status: 1 });

const RoleSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, enum: USER_ROLES, required: true },
    permissions: [{ type: String, required: true }],
    description: { type: String, default: '' },
  },
  { timestamps: true }
);
RoleSchema.index({ organizationId: 1, name: 1 }, { unique: true });

const UserSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelIds: [{ type: Schema.Types.ObjectId, ref: 'Hostel', index: true }],
    primaryHostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    role: { type: String, enum: USER_ROLES, required: true, index: true },
    permissions: [{ type: String, required: true }],
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: {
      type: String,
      required: true,
      trim: true,
      match: /^[6-9]\d{9}$/,
    },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    passwordResetTokenHash: { type: String, default: null },
    passwordResetExpiresAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
UserSchema.index({ organizationId: 1, email: 1 }, { unique: true });
UserSchema.index({ organizationId: 1, phone: 1 }, { unique: true });
UserSchema.index({ primaryHostelId: 1, role: 1, isActive: 1 });

export type OrganizationDoc = InferSchemaType<typeof OrganizationSchema>;
export type HostelDoc = InferSchemaType<typeof HostelSchema>;
export type RoleDoc = InferSchemaType<typeof RoleSchema>;
export type UserDoc = InferSchemaType<typeof UserSchema>;

export const Organization =
  mongoose.models.Organization || mongoose.model('Organization', OrganizationSchema);
export const Hostel = mongoose.models.Hostel || mongoose.model('Hostel', HostelSchema);
export const Role = mongoose.models.Role || mongoose.model('Role', RoleSchema);
export const User = mongoose.models.User || mongoose.model('User', UserSchema);
