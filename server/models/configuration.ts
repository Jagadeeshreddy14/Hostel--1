import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const BuildingSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    totalFloors: { type: Number, required: true, min: 1, max: 50 },
    photographs: [{ type: String }],
    status: {
      type: String,
      enum: ['ACTIVE', 'MAINTENANCE', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);
BuildingSchema.index({ hostelId: 1, code: 1 }, { unique: true });
BuildingSchema.index({ hostelId: 1, status: 1 });

const FloorSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', required: true, index: true },
    floorNumber: { type: Number, required: true, min: -5, max: 50 },
    floorName: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: ['ACTIVE', 'MAINTENANCE', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);
FloorSchema.index({ hostelId: 1, buildingId: 1, floorNumber: 1 }, { unique: true });
FloorSchema.index({ hostelId: 1, status: 1 });

const FacilitySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: {
      type: String,
      enum: ['UTILITY', 'SECURITY', 'AMENITY', 'RECREATION', 'HOUSEKEEPING', 'CUSTOM'],
      default: 'AMENITY',
    },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    icon: { type: String, default: 'CheckCircle2', trim: true, maxlength: 60 },
    image: { type: String, default: '' },
    isCustom: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['AVAILABLE', 'MAINTENANCE', 'UNAVAILABLE'],
      default: 'AVAILABLE',
      index: true,
    },
  },
  { timestamps: true }
);
FacilitySchema.index({ hostelId: 1, name: 1 }, { unique: true });

const RentPlanSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roomTypeLabel: { type: String, required: true, trim: true, default: 'Standard', maxlength: 80 },
    sharingType: { type: Number, required: true, enum: [1, 2, 3, 4], index: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0, default: 0 },
    admissionFee: { type: Number, required: true, min: 0, default: 0 },
    latePaymentFee: { type: Number, required: true, min: 0, default: 0 },
    rentDueDay: { type: Number, required: true, min: 1, max: 28, default: 5 },
    gracePeriodDays: { type: Number, required: true, min: 0, max: 30, default: 5 },
    prorationPolicy: {
      type: String,
      enum: ['DAILY_PRORATED', 'HALF_MONTH', 'FULL_MONTH'],
      default: 'DAILY_PRORATED',
    },
    refundPolicy: { type: String, default: 'Refundable after 30-day vacating notice and dues clearance.', maxlength: 400 },
    effectiveFrom: { type: Date, required: true, default: Date.now },
    effectiveUntil: { type: Date, default: null },
    version: { type: Number, required: true, min: 1, default: 1 },
    status: {
      type: String,
      enum: ['ACTIVE', 'HISTORICAL'],
      default: 'ACTIVE',
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
RentPlanSchema.index({ hostelId: 1, sharingType: 1, roomTypeLabel: 1, status: 1 });
RentPlanSchema.index({ hostelId: 1, effectiveFrom: -1 });

const PaymentSettingsSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, unique: true },
    upiId: { type: String, default: '', trim: true, maxlength: 120 },
    accountHolder: { type: String, default: '', trim: true, maxlength: 140 },
    bankDetails: {
      bankName: { type: String, default: '', trim: true, maxlength: 120 },
      accountNumber: { type: String, default: '', trim: true, maxlength: 40 },
      ifsc: { type: String, default: '', trim: true, uppercase: true, maxlength: 20 },
      branch: { type: String, default: '', trim: true, maxlength: 120 },
    },
    qrImage: { type: String, default: '' },
    acceptedPaymentMethods: {
      type: [String],
      enum: ['UPI', 'BANK_TRANSFER', 'CASH', 'CARD'],
      default: ['UPI', 'BANK_TRANSFER', 'CASH'],
    },
    paymentInstructions: {
      type: String,
      default: 'Transfer rent via UPI or Bank Transfer and upload screenshot/UTR. Payments remain Pending Approval until verified by Administration.',
      trim: true,
      maxlength: 800,
    },
    requireVerificationBeforeCompletion: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const POLICY_CATEGORIES = [
  'HOSTEL_RULES',
  'VISITOR_POLICY',
  'SECURITY_POLICY',
  'RENT_POLICY',
  'REFUND_POLICY',
  'VACATING_NOTICE',
  'MAINTENANCE_RULES',
  'GENERAL_INSTRUCTIONS',
] as const;

const HostelPolicySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    policyKey: { type: String, required: true, trim: true, index: true },
    category: { type: String, enum: POLICY_CATEGORIES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    content: { type: String, required: true, trim: true, maxlength: 4000 },
    noticePeriodDays: { type: Number, default: 30, min: 0, max: 180 },
    version: { type: Number, required: true, min: 1, default: 1 },
    effectiveDate: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: ['PUBLISHED', 'DRAFT', 'SUPERSEDED', 'ARCHIVED'],
      default: 'PUBLISHED',
      index: true,
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
HostelPolicySchema.index({ hostelId: 1, category: 1, status: 1, version: -1 });
HostelPolicySchema.index({ hostelId: 1, policyKey: 1, version: -1 });

export type BuildingDoc = InferSchemaType<typeof BuildingSchema>;
export type FloorDoc = InferSchemaType<typeof FloorSchema>;
export type FacilityDoc = InferSchemaType<typeof FacilitySchema>;
export type RentPlanDoc = InferSchemaType<typeof RentPlanSchema>;
export type PaymentSettingsDoc = InferSchemaType<typeof PaymentSettingsSchema>;
export type HostelPolicyDoc = InferSchemaType<typeof HostelPolicySchema>;

export const Building = mongoose.models.Building || mongoose.model('Building', BuildingSchema);
export const Floor = mongoose.models.Floor || mongoose.model('Floor', FloorSchema);
export const Facility = mongoose.models.Facility || mongoose.model('Facility', FacilitySchema);
export const RentPlan = mongoose.models.RentPlan || mongoose.model('RentPlan', RentPlanSchema);
export const PaymentSettings =
  mongoose.models.PaymentSettings || mongoose.model('PaymentSettings', PaymentSettingsSchema);
export const HostelPolicy =
  mongoose.models.HostelPolicy || mongoose.model('HostelPolicy', HostelPolicySchema);
