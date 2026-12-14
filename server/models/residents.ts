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
    emergencyContact: {
      type: String,
      required: true,
      trim: true,
      match: /^[6-9]\d{9}$/,
    },
    guardianName: { type: String, default: '', trim: true, maxlength: 140 },
    email: { type: String, default: '', trim: true, lowercase: true },
    joiningDate: { type: Date, required: true, default: Date.now },
    vacatedAt: { type: Date, default: null },
    status: { type: String, enum: ['ACTIVE', 'VACATED'], default: 'ACTIVE', index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', default: null },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0, default: 0 },
    version: { type: Number, required: true, default: 1 },
  },
  { timestamps: true }
);
ResidentSchema.index({ hostelId: 1, residentCode: 1 }, { unique: true });
ResidentSchema.index({ hostelId: 1, status: 1, joiningDate: -1 });
ResidentSchema.index({ hostelId: 1, fullName: 'text', mobile: 'text', residentCode: 'text' });

const AdmissionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true },
    admissionDate: { type: Date, required: true, default: Date.now, index: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0, default: 0 },
    status: { type: String, enum: ['CONFIRMED', 'PENDING', 'CANCELLED'], default: 'CONFIRMED' },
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
    vacatedAt: { type: Date, required: true, default: Date.now, index: true },
    reason: { type: String, default: 'Normal Exit', maxlength: 300 },
    depositRefunded: { type: Number, min: 0, default: 0 },
    duesSettled: { type: Boolean, default: true },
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
      enum: ['PROFILE_PHOTO', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'PAYMENT_SCREENSHOT', 'ADMISSION_FORM'],
      required: true,
    },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    storageRef: { type: String, required: true, trim: true },
    isProtected: { type: Boolean, default: true },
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
