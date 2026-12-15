import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const ResidentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentCode: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 140 },
    mobile: {
      type: String,
      required: true,
      trim: true,
      match: /^[6-9]\d{9}$/,
    },
    alternateMobile: { type: String, default: '', trim: true },
    emergencyContact: {
      type: String,
      required: true,
      trim: true,
      match: /^[6-9]\d{9}$/,
    },
    emergencyContactName: { type: String, default: '', trim: true, maxlength: 140 },
    emergencyContactRelation: { type: String, default: '', trim: true, maxlength: 60 },
    guardianName: { type: String, default: '', trim: true, maxlength: 140 },
    guardianRelation: { type: String, default: 'Father / Parent', trim: true, maxlength: 60 },
    guardianMobile: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    dateOfBirth: { type: Date, default: null },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'], default: 'MALE' },
    bloodGroup: { type: String, default: '', trim: true, maxlength: 12 },
    occupationOrCollege: { type: String, default: '', trim: true, maxlength: 160 },
    organizationOrInstitution: { type: String, default: '', trim: true, maxlength: 160 },
    permanentAddress: {
      line1: { type: String, default: '', trim: true, maxlength: 240 },
      city: { type: String, default: '', trim: true, maxlength: 100 },
      state: { type: String, default: '', trim: true, maxlength: 100 },
      pinCode: { type: String, default: '', trim: true, maxlength: 12 },
    },
    idProofType: {
      type: String,
      enum: ['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENSE', 'COLLEGE_ID'],
      default: 'AADHAAR',
    },
    idNumberMasked: { type: String, default: '', trim: true, maxlength: 40 },
    idNumberEncrypted: { type: String, default: '' },
    idNumberIv: { type: String, default: '' },
    idNumberAuthTag: { type: String, default: '' },
    kycStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    kycVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    kycVerifiedAt: { type: Date, default: null },
    kycRemarks: { type: String, default: '', trim: true, maxlength: 400 },
    profilePhotoDocId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
    joiningDate: { type: Date, required: true, default: Date.now },
    noticeSubmittedAt: { type: Date, default: null },
    expectedVacatingDate: { type: Date, default: null },
    vacatedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['ACTIVE', 'NOTICE_PERIOD', 'VACATED'],
      default: 'ACTIVE',
      index: true,
    },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', default: null },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, default: '', trim: true, maxlength: 600 },
    version: { type: Number, required: true, default: 1 },
  },
  { timestamps: true }
);
ResidentSchema.index({ hostelId: 1, residentCode: 1 }, { unique: true });
ResidentSchema.index({ hostelId: 1, status: 1, joiningDate: -1 });
ResidentSchema.index({ hostelId: 1, kycStatus: 1 });
ResidentSchema.index({ hostelId: 1, fullName: 'text', mobile: 'text', residentCode: 'text' });

const AdmissionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    admissionNumber: { type: String, default: '', trim: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true },
    rentPlanId: { type: Schema.Types.ObjectId, ref: 'RentPlan', default: null },
    admissionDate: { type: Date, required: true, default: Date.now, index: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0, default: 0 },
    advancePaid: { type: Number, min: 0, default: 0 },
    admissionSource: {
      type: String,
      enum: ['WALK_IN', 'ONLINE', 'REFERRAL'],
      default: 'WALK_IN',
    },
    agreementAccepted: { type: Boolean, default: true },
    status: { type: String, enum: ['CONFIRMED', 'PENDING', 'CANCELLED'], default: 'CONFIRMED' },
    cancelReason: { type: String, default: '', maxlength: 300 },
    cancelledAt: { type: Date, default: null },
    notes: { type: String, default: '', maxlength: 500 },
    admittedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
AdmissionSchema.index({ hostelId: 1, admissionDate: -1 });

const VacatingRecordSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', default: null },
    noticeDate: { type: Date, default: null },
    vacatedAt: { type: Date, required: true, default: Date.now, index: true },
    reason: { type: String, default: 'Normal Exit', maxlength: 300 },
    pendingDuesAmount: { type: Number, min: 0, default: 0 },
    damageDeduction: { type: Number, min: 0, default: 0 },
    depositRefunded: { type: Number, min: 0, default: 0 },
    refundMode: { type: String, enum: ['CASH', 'UPI', 'BANK_TRANSFER'], default: 'UPI' },
    refundReference: { type: String, default: '', trim: true, maxlength: 120 },
    roomInspectionPassed: { type: Boolean, default: true },
    duesSettled: { type: Boolean, default: true },
    remarks: { type: String, default: '', trim: true, maxlength: 400 },
    processedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
VacatingRecordSchema.index({ hostelId: 1, vacatedAt: -1 });

const DocumentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    ownerType: { type: String, enum: ['RESIDENT', 'PAYMENT', 'STAFF', 'HOSTEL'], required: true },
    ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
    docType: {
      type: String,
      enum: [
        'PROFILE_PHOTO',
        'AADHAAR_FRONT',
        'AADHAAR_BACK',
        'PAN_CARD',
        'COLLEGE_ID',
        'POLICE_VERIFICATION',
        'AGREEMENT',
        'PAYMENT_SCREENSHOT',
        'ADMISSION_FORM',
      ],
      required: true,
    },
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    mimeType: { type: String, required: true, trim: true, maxlength: 100 },
    storageRef: { type: String, required: true, trim: true },
    encryptedDataB64: { type: String, default: '' },
    ivHex: { type: String, default: '' },
    authTagHex: { type: String, default: '' },
    checksumSha256: { type: String, default: '' },
    byteSize: { type: Number, min: 0, default: 0 },
    isProtected: { type: Boolean, default: true },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED'],
      default: 'PENDING',
    },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    remarks: { type: String, default: '', trim: true, maxlength: 300 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
DocumentSchema.index({ hostelId: 1, ownerType: 1, ownerId: 1 });

export type ResidentDoc = InferSchemaType<typeof ResidentSchema>;
export type AdmissionDoc = InferSchemaType<typeof AdmissionSchema>;
export type VacatingRecordDoc = InferSchemaType<typeof VacatingRecordSchema>;
export type ProtectedDocumentDoc = InferSchemaType<typeof DocumentSchema>;

export const Resident = mongoose.models.Resident || mongoose.model('Resident', ResidentSchema);
export const Admission = mongoose.models.Admission || mongoose.model('Admission', AdmissionSchema);
export const VacatingRecord =
  mongoose.models.VacatingRecord || mongoose.model('VacatingRecord', VacatingRecordSchema);
export const ProtectedDocument =
  mongoose.models.Document || mongoose.model('Document', DocumentSchema);
