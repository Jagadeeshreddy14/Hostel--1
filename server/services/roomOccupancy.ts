import type { ClientSession } from 'mongoose';
import mongoose from 'mongoose';
import { Bed, Resident, Room } from '../models/index.ts';
import type { AuthContext } from '../middleware/auth.ts';

export const AVAILABLE_BED_STATUSES = ['AVAILABLE', 'VACANT'] as const;

export function isBedAvailableStatus(status: string | undefined | null): boolean {
  return status === 'AVAILABLE' || status === 'VACANT';
}

export function normalizeBedStatusLabel(status: string | undefined | null): string {
  if (!status || status === 'VACANT') return 'AVAILABLE';
  return status;
}

export function inferRoomTypeFromSharing(sharingType: number): 'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING' | 'CUSTOM' {
  if (sharingType === 1) return 'SINGLE';
  if (sharingType === 2) return 'TWO_SHARING';
  if (sharingType === 3) return 'THREE_SHARING';
  if (sharingType === 4) return 'FOUR_SHARING';
  return 'CUSTOM';
}

export async function resolveResidentSelfId(
  auth: AuthContext,
  hostelId: string
): Promise<string | null> {
  const orConds: Array<Record<string, unknown>> = [];
  if (auth.phone) orConds.push({ mobile: auth.phone });
  if (auth.email) orConds.push({ email: auth.email.toLowerCase() });
  if (orConds.length === 0) return null;

  const resident = await Resident.findOne({
    hostelId,
    $or: orConds,
  })
    .sort({ status: 1, createdAt: -1 })
    .select('_id')
    .lean();

  return resident ? String(resident._id) : null;
}

/**
 * Recalculates a Room's operational status (AVAILABLE / OCCUPIED / FULL) and bed count
 * based on its active beds, while preserving explicit MAINTENANCE or INACTIVE states.
 */
export async function syncRoomOccupancyStatus(
  roomId: string | mongoose.Types.ObjectId,
  hostelId: string,
  session: ClientSession | null = null
): Promise<void> {
  const room = await Room.findOne({ _id: roomId, hostelId }).session(session);
  if (!room) return;

  const beds = await Bed.find({ roomId: room._id, hostelId })
    .select('status')
    .session(session)
    .lean();

  const nonInactive = beds.filter((b) => b.status !== 'INACTIVE');
  const occupiedCount = nonInactive.filter((b) => b.status === 'OCCUPIED').length;

  room.numberOfBeds = nonInactive.length;

  if (room.status !== 'MAINTENANCE' && room.status !== 'INACTIVE') {
    if (nonInactive.length > 0 && occupiedCount >= nonInactive.length) {
      room.status = 'FULL';
    } else if (occupiedCount > 0) {
      room.status = 'OCCUPIED';
    } else {
      room.status = 'AVAILABLE';
    }
  }

  await room.save({ session: session ?? undefined });
}
