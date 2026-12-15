import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const ROOM_TYPES = [
  'SINGLE',
  'TWO_SHARING',
  'THREE_SHARING',
  'FOUR_SHARING',
  'CUSTOM',
] as const;

export const ROOM_STATUSES = [
  'AVAILABLE',
  'FULL',
  'OCCUPIED',
  'MAINTENANCE',
  'INACTIVE',
  'ACTIVE',
] as const;

export const BED_TYPES = [
  'SINGLE',
  'BUNK_LOWER',
  'BUNK_UPPER',
  'COT',
  'DELUXE',
] as const;

export const BED_STATUSES = [
  'AVAILABLE',
  'VACANT',
  'RESERVED',
  'OCCUPIED',
  'MAINTENANCE',
  'INACTIVE',
] as const;

const RoomSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', default: null, index: true },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', default: null, index: true },
    building: { type: String, required: true, trim: true, default: 'Main Block' },
    floor: { type: Number, required: true, min: -5, max: 50 },
    floorLocation: { type: String, default: '', trim: true, maxlength: 120 },
    roomNumber: { type: String, required: true, trim: true, maxlength: 32 },
    roomName: { type: String, default: '', trim: true, maxlength: 120 },
    roomType: { type: String, enum: ROOM_TYPES, default: 'THREE_SHARING' },
    sharingType: { type: Number, required: true, min: 1, max: 20 },
    capacity: { type: Number, required: true, min: 1, max: 20 },
    numberOfBeds: { type: Number, default: 0, min: 0, max: 20 },
    rentPlanId: { type: Schema.Types.ObjectId, ref: 'RentPlan', default: null },
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, default: 0, min: 0 },
    attachedBathroom: { type: Boolean, default: false },
    ac: { type: Boolean, default: false },
    balcony: { type: Boolean, default: false },
    facilities: [{ type: String, trim: true, maxlength: 80 }],
    description: { type: String, default: '', trim: true, maxlength: 600 },
    photographs: [{ type: String }],
    status: { type: String, enum: ROOM_STATUSES, default: 'AVAILABLE', index: true },
  },
  { timestamps: true }
);
RoomSchema.index({ hostelId: 1, building: 1, roomNumber: 1 }, { unique: true });
RoomSchema.index(
  { hostelId: 1, buildingId: 1, roomNumber: 1 },
  { unique: true, partialFilterExpression: { buildingId: { $type: 'objectId' } } }
);
RoomSchema.index({ hostelId: 1, floor: 1, status: 1 });

const BedSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', default: null, index: true },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', default: null, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    bedCode: { type: String, required: true, trim: true, maxlength: 32 },
    bedNumber: { type: String, trim: true, maxlength: 32, default: '' },
    bedType: { type: String, enum: BED_TYPES, default: 'SINGLE' },
    status: {
      type: String,
      enum: BED_STATUSES,
      default: 'AVAILABLE',
      index: true,
    },
    currentResidentId: { type: Schema.Types.ObjectId, ref: 'Resident', default: null },
    allocationDate: { type: Date, default: null },
    notes: { type: String, default: '', trim: true, maxlength: 400 },
  },
  { timestamps: true }
);
BedSchema.pre('validate', function syncBedIdentifiers() {
  if (!this.bedCode && this.bedNumber) {
    this.bedCode = this.bedNumber;
  }
  if (!this.bedNumber && this.bedCode) {
    this.bedNumber = this.bedCode;
  }
});
BedSchema.index({ hostelId: 1, roomId: 1, bedCode: 1 }, { unique: true });
BedSchema.index(
  { roomId: 1, bedNumber: 1 },
  { unique: true, partialFilterExpression: { bedNumber: { $type: 'string', $gt: '' } } }
);
BedSchema.index({ hostelId: 1, status: 1 });

const AllocationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true, index: true },
    allocatedAt: { type: Date, required: true, default: Date.now },
    allocationDate: { type: Date, required: true, default: Date.now },
    vacatedAt: { type: Date, default: null },
    vacatingDate: { type: Date, default: null },
    monthlyRent: { type: Number, default: 0, min: 0 },
    depositAmount: { type: Number, default: 0, min: 0 },
    allocationStatus: {
      type: String,
      enum: ['ACTIVE', 'TRANSFERRED', 'VACATED', 'CANCELLED'],
      default: 'ACTIVE',
      index: true,
    },
    isActive: { type: Boolean, required: true, default: true },
    transferFromAllocationId: { type: Schema.Types.ObjectId, ref: 'Allocation', default: null },
    remarks: { type: String, default: '', trim: true, maxlength: 500 },
    vacateReason: { type: String, default: '', trim: true, maxlength: 300 },
    allocatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
AllocationSchema.pre('validate', function syncAllocationDates() {
  if (!this.allocationDate && this.allocatedAt) {
    this.allocationDate = this.allocatedAt;
  }
  if (!this.allocatedAt && this.allocationDate) {
    this.allocatedAt = this.allocationDate;
  }
  if (!this.createdBy && this.allocatedBy) {
    this.createdBy = this.allocatedBy;
  }
  if (!this.allocatedBy && this.createdBy) {
    this.allocatedBy = this.createdBy;
  }
  if (this.vacatedAt && !this.vacatingDate) {
    this.vacatingDate = this.vacatedAt;
  }
  if (this.vacatingDate && !this.vacatedAt) {
    this.vacatedAt = this.vacatingDate;
  }
  this.isActive = this.allocationStatus === 'ACTIVE' && this.isActive !== false;
});
// Enforce duplicate bed AND resident active allocation prevention at MongoDB index level
AllocationSchema.index(
  { bedId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
AllocationSchema.index(
  { residentId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
AllocationSchema.index({ hostelId: 1, residentId: 1, isActive: 1 });

const BedTransferSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    fromBedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true },
    toBedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true },
    fromRoomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    toRoomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    fromAllocationId: { type: Schema.Types.ObjectId, ref: 'Allocation', default: null },
    toAllocationId: { type: Schema.Types.ObjectId, ref: 'Allocation', default: null },
    transferDate: { type: Date, required: true, default: Date.now, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 400 },
    remarks: { type: String, default: '', trim: true, maxlength: 400 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
BedTransferSchema.index({ hostelId: 1, transferDate: -1 });
BedTransferSchema.index({ hostelId: 1, residentId: 1, transferDate: -1 });

export type RoomDoc = InferSchemaType<typeof RoomSchema>;
export type BedDoc = InferSchemaType<typeof BedSchema>;
export type AllocationDoc = InferSchemaType<typeof AllocationSchema>;
export type BedTransferDoc = InferSchemaType<typeof BedTransferSchema>;

export const Room = mongoose.models.Room || mongoose.model('Room', RoomSchema);
export const Bed = mongoose.models.Bed || mongoose.model('Bed', BedSchema);
export const Allocation =
  mongoose.models.Allocation || mongoose.model('Allocation', AllocationSchema);
export const BedAllocation = Allocation;
export const BedTransfer =
  mongoose.models.BedTransfer || mongoose.model('BedTransfer', BedTransferSchema);
