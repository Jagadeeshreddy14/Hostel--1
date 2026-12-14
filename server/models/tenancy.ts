import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const USER_ROLES = [
  'SUPER_ADMIN',
  'HOSTEL_ADMIN',
  'MANAGER',
  'ACCOUNTANT',
  'RECEPTIONIST',
  'WARDEN',
  'RESIDENT',
] as const;

export type UserRoleType = (typeof USER_ROLES)[number];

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
    name: { type: String, required: true, trim: true, maxlength: 140 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    capacity: { type: Number, required: true, min: 1, max: 5000 },
    upiId: { type: String, default: '', trim: true },
    upiDisplayName: { type: String, default: '', trim: true },
    contactMobile: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
HostelSchema.index({ organizationId: 1, code: 1 }, { unique: true });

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
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    roleName: { type: String, enum: USER_ROLES, required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    mobile: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
UserSchema.index({ organizationId: 1, email: 1 }, { unique: true });
UserSchema.index({ hostelId: 1, roleName: 1 });

export type OrganizationDoc = InferSchemaType<typeof OrganizationSchema>;
export type HostelDoc = InferSchemaType<typeof HostelSchema>;
export type RoleDoc = InferSchemaType<typeof RoleSchema>;
export type UserDoc = InferSchemaType<typeof UserSchema>;

export const Organization =
  mongoose.models.Organization || mongoose.model('Organization', OrganizationSchema);
export const Hostel = mongoose.models.Hostel || mongoose.model('Hostel', HostelSchema);
export const Role = mongoose.models.Role || mongoose.model('Role', RoleSchema);
export const User = mongoose.models.User || mongoose.model('User', UserSchema);
