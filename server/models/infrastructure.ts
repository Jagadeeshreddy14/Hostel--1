import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const RoomSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    building: { type: String, required: true, trim: true, default: 'Main Block' },
    floor: { type: Number, required: true, min: 0, max: 30 },
    roomNumber: { type: String, required: true, trim: true, maxlength: 32 },
    sharingType: { type: Number, required: true, enum: [1, 2, 3, 4] },
    capacity: { type: Number, required: true, min: 1, max: 4 },
    monthlyRent: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['ACTIVE', 'MAINTENANCE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
RoomSchema.index({ hostelId: 1, building: 1, roomNumber: 1 }, { unique: true });
RoomSchema.index({ hostelId: 1, floor: 1, status: 1 });

const BedSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    bedCode: { type: String, required: true, trim: true, maxlength: 32 },
    status: {
      type: String,
      enum: ['VACANT', 'OCCUPIED', 'RESERVED', 'MAINTENANCE'],
      default: 'VACANT',
      index: true,
    },
    currentResidentId: { type: Schema.Types.ObjectId, ref: 'Resident', default: null },
  },
  { timestamps: true }
);
BedSchema.index({ hostelId: 1, roomId: 1, bedCode: 1 }, { unique: true });
BedSchema.index({ hostelId: 1, status: 1 });

const AllocationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true },
    allocatedAt: { type: Date, required: true, default: Date.now },
    vacatedAt: { type: Date, default: null },
    isActive: { type: Boolean, required: true, default: true },
    allocatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
// Enforce duplicate bed allocation prevention at database index level
AllocationSchema.index(
  { bedId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
AllocationSchema.index({ hostelId: 1, residentId: 1, isActive: 1 });

export type RoomDoc = InferSchemaType<typeof RoomSchema>;
export type BedDoc = InferSchemaType<typeof BedSchema>;
export type AllocationDoc = InferSchemaType<typeof AllocationSchema>;

export const Room = mongoose.models.Room || mongoose.model('Room', RoomSchema);
export const Bed = mongoose.models.Bed || mongoose.model('Bed', BedSchema);
export const Allocation =
  mongoose.models.Allocation || mongoose.model('Allocation', AllocationSchema);
