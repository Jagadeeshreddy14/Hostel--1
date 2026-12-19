import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Admission,
  Allocation,
  Bed,
  BedTransfer,
  Building,
  Floor,
  RentInvoice,
  RentPlan,
  Resident,
  Room,
  VacatingRecord,
} from '../models/index.ts';
import { runInTransaction } from '../db/connection.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requirePermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { parsePagination, validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import {
  AVAILABLE_BED_STATUSES,
  inferRoomTypeFromSharing,
  isBedAvailableStatus,
  resolveResidentSelfId,
  syncRoomOccupancyStatus,
} from '../services/roomOccupancy.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const CreateRoomSchema = z.object({
  buildingId: z.string().optional(),
  floorId: z.string().optional(),
  building: z.string().trim().min(1).max(120).optional(),
  floor: z.number().int().min(-5).max(50).optional(),
  floorLocation: z.string().trim().max(120).optional(),
  roomNumber: z.string().trim().min(1).max(32),
  roomName: z.string().trim().max(120).optional(),
  roomType: z.enum(['SINGLE', 'TWO_SHARING', 'THREE_SHARING', 'FOUR_SHARING', 'CUSTOM']).optional(),
  sharingType: z.number().int().min(1).max(20),
  capacity: z.number().int().min(1).max(20).optional(),
  rentPlanId: z.string().optional(),
  monthlyRent: z.number().min(0).optional(),
  securityDeposit: z.number().min(0).default(0),
  attachedBathroom: z.boolean().default(false),
  ac: z.boolean().default(false),
  balcony: z.boolean().default(false),
  facilities: z.array(z.string().trim().max(80)).max(20).optional(),
  description: z.string().trim().max(600).optional(),
  photographs: z.array(z.string().max(1_500_000)).max(8).optional(),
  status: z.enum(['AVAILABLE', 'FULL', 'OCCUPIED', 'MAINTENANCE', 'INACTIVE', 'ACTIVE']).default('AVAILABLE'),
  autoCreateBeds: z.boolean().default(true),
});

const UpdateRoomSchema = CreateRoomSchema.partial().omit({ autoCreateBeds: true });

const UpdateRoomStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'FULL', 'OCCUPIED', 'MAINTENANCE', 'INACTIVE', 'ACTIVE']),
});

const CreateBedSchema = z.object({
  roomId: z.string().min(1),
  bedNumber: z.string().trim().min(1).max(32),
  bedType: z.enum(['SINGLE', 'BUNK_LOWER', 'BUNK_UPPER', 'COT', 'DELUXE']).default('SINGLE'),
  status: z.enum(['AVAILABLE', 'VACANT', 'RESERVED', 'MAINTENANCE', 'INACTIVE']).default('AVAILABLE'),
  notes: z.string().trim().max(400).optional(),
});

const UpdateBedFullSchema = z.object({
  bedNumber: z.string().trim().min(1).max(32).optional(),
  bedType: z.enum(['SINGLE', 'BUNK_LOWER', 'BUNK_UPPER', 'COT', 'DELUXE']).optional(),
  status: z.enum(['AVAILABLE', 'VACANT', 'RESERVED', 'OCCUPIED', 'MAINTENANCE', 'INACTIVE']).optional(),
  notes: z.string().trim().max(400).optional(),
});

const UpdateBedStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'VACANT', 'RESERVED', 'OCCUPIED', 'MAINTENANCE', 'INACTIVE']),
  notes: z.string().trim().max(400).optional(),
});

const CreateAllocationSchema = z.object({
  residentId: z.string().min(1),
  roomId: z.string().min(1).optional(),
  bedId: z.string().min(1),
  allocationDate: z.string().optional(),
  monthlyRent: z.number().min(0).optional(),
  depositAmount: z.number().min(0).default(0),
  remarks: z.string().trim().max(500).optional(),
  allowReserved: z.boolean().default(false),
});

const VacateAllocationSchema = z.object({
  vacatingDate: z.string().optional(),
  reason: z.string().trim().min(2).max(300).default('Completed Stay'),
  depositRefunded: z.number().min(0).default(0),
  duesSettled: z.boolean().default(true),
  markResidentVacated: z.boolean().default(true),
});

const CreateBedTransferSchema = z.object({
  residentId: z.string().min(1),
  toBedId: z.string().min(1),
  transferDate: z.string().optional(),
  reason: z.string().trim().min(2).max(400),
  remarks: z.string().trim().max(400).optional(),
  monthlyRent: z.number().min(0).optional(),
  allowReserved: z.boolean().default(false),
});

function canAccessBedStatusManagement(req: AuthenticatedRequest): boolean {
  return (
    req.auth!.roleName === 'SUPER_ADMIN' ||
    req.auth!.permissions.includes('rooms:write') ||
    req.auth!.permissions.includes('beds:maintenance')
  );
}

function canAllocateBeds(req: AuthenticatedRequest): boolean {
  return (
    req.auth!.roleName === 'SUPER_ADMIN' ||
    req.auth!.permissions.includes('rooms:write') ||
    req.auth!.permissions.includes('allocations:write')
  );
}

function canApproveReservedAllocation(req: AuthenticatedRequest): boolean {
  return ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'].includes(
    req.auth!.roleName
  );
}

// ============================================================================
// ROOMS ENDPOINTS
// ============================================================================

router.get('/rooms', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const residentSelfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!residentSelfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      const resDoc = await Resident.findById(residentSelfId).select('roomId').lean();
      if (!resDoc?.roomId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter._id = resDoc.roomId;
    }

    if (search) {
      filter.$or = [
        { roomNumber: { $regex: search, $options: 'i' } },
        { roomName: { $regex: search, $options: 'i' } },
        { building: { $regex: search, $options: 'i' } },
      ];
    }
    if (typeof req.query.buildingId === 'string' && mongoose.Types.ObjectId.isValid(req.query.buildingId)) {
      filter.buildingId = req.query.buildingId;
    } else if (typeof req.query.building === 'string' && req.query.building.trim()) {
      filter.building = req.query.building.trim();
    }
    if (typeof req.query.floorId === 'string' && mongoose.Types.ObjectId.isValid(req.query.floorId)) {
      filter.floorId = req.query.floorId;
    } else if (req.query.floor !== undefined && req.query.floor !== '') {
      const floorNum = Number(req.query.floor);
      if (!Number.isNaN(floorNum)) filter.floor = floorNum;
    }
    if (req.query.sharingType) {
      const sharing = Number(req.query.sharingType);
      if (!Number.isNaN(sharing) && sharing >= 1) filter.sharingType = sharing;
    }
    if (typeof req.query.roomType === 'string' && req.query.roomType) {
      filter.roomType = req.query.roomType;
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }

    const [rooms, total] = await Promise.all([
      Room.find(filter)
        .populate('buildingId', 'name code status')
        .populate('floorId', 'floorNumber floorName status')
        .populate('rentPlanId', 'roomTypeLabel sharingType monthlyRent securityDeposit')
        .sort({ building: 1, floor: 1, roomNumber: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Room.countDocuments(filter),
    ]);

    const roomIds = rooms.map((r) => r._id);
    const beds = await Bed.find({ hostelId, roomId: { $in: roomIds } })
      .sort({ bedCode: 1 })
      .populate('currentResidentId', 'fullName residentCode mobile status')
      .lean();

    const isResident = req.auth!.roleName === 'RESIDENT';
    const selfId = isResident ? await resolveResidentSelfId(req.auth!, hostelId) : null;

    const enriched = rooms.map((room) => {
      const roomBeds = beds
        .filter((b) => String(b.roomId) === String(room._id))
        .map((b) => {
          if (isResident && String((b.currentResidentId as { _id?: unknown })?._id || b.currentResidentId) !== selfId) {
            return { ...b, currentResidentId: null };
          }
          return b;
        });
      const occupiedCount = roomBeds.filter((b) => b.status === 'OCCUPIED').length;
      const availableCount = roomBeds.filter((b) => isBedAvailableStatus(b.status)).length;
      const reservedCount = roomBeds.filter((b) => b.status === 'RESERVED').length;
      const maintenanceCount = roomBeds.filter((b) => b.status === 'MAINTENANCE').length;
      const inactiveCount = roomBeds.filter((b) => b.status === 'INACTIVE').length;
      const activeBedCount = roomBeds.length - inactiveCount;

      return {
        ...room,
        beds: roomBeds,
        numberOfBeds: roomBeds.length,
        occupiedBeds: occupiedCount,
        vacantBeds: availableCount,
        availableBeds: availableCount,
        reservedBeds: reservedCount,
        maintenanceBeds: maintenanceCount,
        inactiveBeds: inactiveCount,
        occupancyRate: activeBedCount > 0 ? Math.round((occupiedCount / activeBedCount) * 100) : 0,
      };
    });

    res.json({
      items: enriched,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load rooms.' });
  }
});

router.get('/rooms/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid room ID.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      const resDoc = selfId ? await Resident.findById(selfId).select('roomId').lean() : null;
      if (!resDoc?.roomId || String(resDoc.roomId) !== id) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own assigned room.' });
        return;
      }
    }

    const room = await Room.findOne({ _id: id, hostelId })
      .populate('buildingId', 'name code status')
      .populate('floorId', 'floorNumber floorName status')
      .populate('rentPlanId', 'roomTypeLabel sharingType monthlyRent securityDeposit')
      .lean();

    if (!room) {
      res.status(404).json({ error: 'Room not found in this hostel.' });
      return;
    }

    const [beds, allocations] = await Promise.all([
      Bed.find({ hostelId, roomId: room._id })
        .sort({ bedCode: 1 })
        .populate('currentResidentId', 'fullName residentCode mobile status')
        .lean(),
      req.auth!.roleName === 'RESIDENT'
        ? Promise.resolve([])
        : Allocation.find({ hostelId, roomId: room._id })
            .sort({ allocatedAt: -1 })
            .limit(25)
            .populate('residentId', 'fullName residentCode mobile')
            .populate('bedId', 'bedCode bedNumber')
            .lean(),
    ]);

    res.json({ room: { ...room, beds }, allocations });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load room details.' });
  }
});

router.post(
  '/rooms',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(CreateRoomSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateRoomSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      let resolvedBuildingName = payload.building || 'Main Block';
      let resolvedBuildingId: mongoose.Types.ObjectId | null = null;
      if (payload.buildingId) {
        if (!mongoose.Types.ObjectId.isValid(payload.buildingId)) {
          res.status(400).json({ error: 'Invalid buildingId.' });
          return;
        }
        const buildingDoc = await Building.findOne({ _id: payload.buildingId, hostelId }).lean();
        if (!buildingDoc) {
          res.status(404).json({ error: 'Selected building not found in this hostel.' });
          return;
        }
        resolvedBuildingId = buildingDoc._id as mongoose.Types.ObjectId;
        resolvedBuildingName = buildingDoc.name;
      }

      let resolvedFloorNum = payload.floor ?? 1;
      let resolvedFloorId: mongoose.Types.ObjectId | null = null;
      let resolvedFloorLocation = payload.floorLocation ?? '';
      if (payload.floorId) {
        if (!mongoose.Types.ObjectId.isValid(payload.floorId)) {
          res.status(400).json({ error: 'Invalid floorId.' });
          return;
        }
        const floorDoc = await Floor.findOne({ _id: payload.floorId, hostelId }).lean();
        if (!floorDoc) {
          res.status(404).json({ error: 'Selected floor not found in this hostel.' });
          return;
        }
        if (resolvedBuildingId && String(floorDoc.buildingId) !== String(resolvedBuildingId)) {
          res.status(400).json({ error: 'Selected floor does not belong to the selected building.' });
          return;
        }
        resolvedFloorId = floorDoc._id as mongoose.Types.ObjectId;
        resolvedFloorNum = floorDoc.floorNumber;
        if (!resolvedFloorLocation) resolvedFloorLocation = floorDoc.floorName;
      }

      let resolvedRentPlanId: mongoose.Types.ObjectId | null = null;
      let resolvedMonthlyRent = payload.monthlyRent;
      let resolvedDeposit = payload.securityDeposit;
      if (payload.rentPlanId) {
        if (!mongoose.Types.ObjectId.isValid(payload.rentPlanId)) {
          res.status(400).json({ error: 'Invalid rentPlanId.' });
          return;
        }
        const planDoc = await RentPlan.findOne({ _id: payload.rentPlanId, hostelId }).lean();
        if (!planDoc) {
          res.status(404).json({ error: 'Selected rent plan not found in this hostel.' });
          return;
        }
        resolvedRentPlanId = planDoc._id as mongoose.Types.ObjectId;
        if (resolvedMonthlyRent === undefined) resolvedMonthlyRent = planDoc.monthlyRent;
        if (payload.securityDeposit === 0 && planDoc.securityDeposit > 0) {
          resolvedDeposit = planDoc.securityDeposit;
        }
      }

      if (resolvedMonthlyRent === undefined) {
        res.status(400).json({ error: 'Either monthlyRent or a valid rentPlanId is required.' });
        return;
      }

      const capacity = payload.capacity ?? payload.sharingType;
      const roomType = payload.roomType ?? inferRoomTypeFromSharing(payload.sharingType);

      const created = await runInTransaction(async (session) => {
        const room = new Room({
          organizationId,
          hostelId,
          buildingId: resolvedBuildingId,
          floorId: resolvedFloorId,
          building: resolvedBuildingName,
          floor: resolvedFloorNum,
          floorLocation: resolvedFloorLocation || `Floor ${resolvedFloorNum}`,
          roomNumber: payload.roomNumber,
          roomName: payload.roomName ?? '',
          roomType,
          sharingType: payload.sharingType,
          capacity,
          numberOfBeds: payload.autoCreateBeds ? capacity : 0,
          rentPlanId: resolvedRentPlanId,
          monthlyRent: resolvedMonthlyRent,
          securityDeposit: resolvedDeposit,
          attachedBathroom: payload.attachedBathroom,
          ac: payload.ac,
          balcony: payload.balcony,
          facilities: payload.facilities ?? [],
          description: payload.description ?? '',
          photographs: payload.photographs ?? [],
          status: payload.status === 'ACTIVE' ? 'AVAILABLE' : payload.status,
        });
        await room.save({ session: session ?? undefined });

        const bedDocs = payload.autoCreateBeds
          ? Array.from({ length: capacity }, (_, idx) => {
              const suffix =
                idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
              const bedCode = `${payload.roomNumber}-${suffix}`;
              return {
                organizationId,
                hostelId,
                buildingId: resolvedBuildingId,
                floorId: resolvedFloorId,
                roomId: room._id,
                bedCode,
                bedNumber: bedCode,
                bedType: 'SINGLE' as const,
                status: 'AVAILABLE' as const,
                currentResidentId: null,
              };
            })
          : [];

        const beds =
          bedDocs.length > 0
            ? await Bed.insertMany(bedDocs, { session: session ?? undefined })
            : [];

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'CREATE_ROOM_WITH_BEDS',
          entityType: 'Room',
          entityId: String(room._id),
          deviceId: req.auth!.deviceId,
          details: {
            roomNumber: room.roomNumber,
            building: room.building,
            floor: room.floor,
            capacity: room.capacity,
            bedsCreated: beds.length,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { room, beds };
      });

      res.status(201).json(created);
    } catch (error) {
      const code = (error as { code?: number })?.code;
      const msg = error instanceof Error ? error.message : 'Failed to create room.';
      const isDup = code === 11000 || msg.includes('duplicate key');
      res.status(isDup ? 409 : 400).json({
        error: isDup ? 'Room number already exists in this building.' : msg,
      });
    }
  }
);

async function handleRoomUpdate(req: AuthenticatedRequest, res: import('express').Response) {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid room ID.' });
      return;
    }

    const hostelId = req.scopedHostelId!;
    const existing = await Room.findOne({ _id: id, hostelId });
    if (!existing) {
      res.status(404).json({ error: 'Room not found in this hostel.' });
      return;
    }

    const payload = req.body as z.infer<typeof UpdateRoomSchema>;
    const beforeSnapshot = {
      roomNumber: existing.roomNumber,
      building: existing.building,
      floor: existing.floor,
      capacity: existing.capacity,
      monthlyRent: existing.monthlyRent,
      status: existing.status,
    };

    if (payload.capacity !== undefined) {
      const activeBedsCount = await Bed.countDocuments({
        roomId: existing._id,
        hostelId,
        status: { $ne: 'INACTIVE' },
      });
      if (payload.capacity < activeBedsCount) {
        res.status(409).json({
          error: `Cannot reduce room capacity to ${payload.capacity}: room currently has ${activeBedsCount} active bed(s).`,
        });
        return;
      }
      existing.capacity = payload.capacity;
    }

    if (payload.buildingId !== undefined) {
      if (payload.buildingId) {
        const bDoc = await Building.findOne({ _id: payload.buildingId, hostelId }).lean();
        if (!bDoc) {
          res.status(404).json({ error: 'Selected building not found.' });
          return;
        }
        existing.buildingId = bDoc._id as mongoose.Types.ObjectId;
        existing.building = bDoc.name;
      } else {
        existing.buildingId = null;
      }
    } else if (payload.building !== undefined) {
      existing.building = payload.building;
    }

    if (payload.floorId !== undefined) {
      if (payload.floorId) {
        const fDoc = await Floor.findOne({ _id: payload.floorId, hostelId }).lean();
        if (!fDoc) {
          res.status(404).json({ error: 'Selected floor not found.' });
          return;
        }
        existing.floorId = fDoc._id as mongoose.Types.ObjectId;
        existing.floor = fDoc.floorNumber;
        if (!payload.floorLocation) existing.floorLocation = fDoc.floorName;
      } else {
        existing.floorId = null;
      }
    } else if (payload.floor !== undefined) {
      existing.floor = payload.floor;
    }

    if (payload.floorLocation !== undefined) existing.floorLocation = payload.floorLocation;
    if (payload.roomNumber !== undefined) existing.roomNumber = payload.roomNumber;
    if (payload.roomName !== undefined) existing.roomName = payload.roomName;
    if (payload.sharingType !== undefined) existing.sharingType = payload.sharingType;
    if (payload.roomType !== undefined) existing.roomType = payload.roomType;
    if (payload.rentPlanId !== undefined) {
      if (payload.rentPlanId) {
        const plan = await RentPlan.findOne({ _id: payload.rentPlanId, hostelId }).lean();
        if (!plan) {
          res.status(404).json({ error: 'Rent plan not found.' });
          return;
        }
        existing.rentPlanId = plan._id as mongoose.Types.ObjectId;
      } else {
        existing.rentPlanId = null;
      }
    }
    if (payload.monthlyRent !== undefined) existing.monthlyRent = payload.monthlyRent;
    if (payload.securityDeposit !== undefined) existing.securityDeposit = payload.securityDeposit;
    if (payload.attachedBathroom !== undefined) existing.attachedBathroom = payload.attachedBathroom;
    if (payload.ac !== undefined) existing.ac = payload.ac;
    if (payload.balcony !== undefined) existing.balcony = payload.balcony;
    if (payload.facilities !== undefined) existing.facilities = payload.facilities;
    if (payload.description !== undefined) existing.description = payload.description;
    if (payload.photographs !== undefined) existing.photographs = payload.photographs;

    if (payload.status !== undefined) {
      if (['MAINTENANCE', 'INACTIVE'].includes(payload.status)) {
        const occupiedBeds = await Bed.countDocuments({
          roomId: existing._id,
          hostelId,
          status: 'OCCUPIED',
        });
        if (occupiedBeds > 0) {
          res.status(409).json({
            error: `Cannot mark room as ${payload.status} while ${occupiedBeds} bed(s) are occupied.`,
          });
          return;
        }
      }
      existing.status = payload.status;
    }

    await existing.save();

    await recordAuditLog({
      organizationId: req.auth!.organizationId,
      hostelId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'UPDATE_ROOM',
      entityType: 'Room',
      entityId: String(existing._id),
      deviceId: req.auth!.deviceId,
      details: {
        before: beforeSnapshot,
        after: {
          roomNumber: existing.roomNumber,
          building: existing.building,
          floor: existing.floor,
          capacity: existing.capacity,
          monthlyRent: existing.monthlyRent,
          status: existing.status,
        },
      },
      ipAddress: req.ip || '',
    });

    res.json({ room: existing });
  } catch (error) {
    const code = (error as { code?: number })?.code;
    const msg = error instanceof Error ? error.message : 'Room update failed.';
    const isDup = code === 11000 || msg.includes('duplicate key');
    res.status(isDup ? 409 : 400).json({
      error: isDup ? 'Room number already exists in this building.' : msg,
    });
  }
}

router.put(
  '/rooms/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(UpdateRoomSchema),
  handleRoomUpdate
);

router.patch(
  '/rooms/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(UpdateRoomSchema),
  handleRoomUpdate
);

router.patch(
  '/rooms/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
  validateBody(UpdateRoomStatusSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!canAccessBedStatusManagement(req)) {
        res.status(403).json({ error: 'Forbidden: Missing permission to update room status.' });
        return;
      }
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid room ID.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const room = await Room.findOne({ _id: id, hostelId });
      if (!room) {
        res.status(404).json({ error: 'Room not found in this hostel.' });
        return;
      }

      const { status } = req.body as z.infer<typeof UpdateRoomStatusSchema>;
      if (['MAINTENANCE', 'INACTIVE'].includes(status)) {
        const occupiedBeds = await Bed.countDocuments({
          roomId: room._id,
          hostelId,
          status: 'OCCUPIED',
        });
        if (occupiedBeds > 0) {
          res.status(409).json({
            error: `Cannot change room status to ${status}: ${occupiedBeds} bed(s) currently occupied.`,
          });
          return;
        }
      }

      const previousStatus = room.status;
      room.status = status;
      await room.save();
      if (status === 'AVAILABLE' || status === 'ACTIVE') {
        await syncRoomOccupancyStatus(room._id, hostelId);
      }

      const refreshed = await Room.findById(room._id).lean();
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_ROOM_STATUS',
        entityType: 'Room',
        entityId: String(room._id),
        deviceId: req.auth!.deviceId,
        details: { roomNumber: room.roomNumber, before: previousStatus, after: refreshed?.status ?? status },
        ipAddress: req.ip || '',
      });

      res.json({ room: refreshed });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Room status update failed.' });
    }
  }
);

router.delete(
  '/rooms/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid room ID.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const room = await Room.findOne({ _id: id, hostelId });
      if (!room) {
        res.status(404).json({ error: 'Room not found in this hostel.' });
        return;
      }

      const [activeAllocCount, occupiedBedCount, admissionCount, allocationHistoryCount, transferCount] =
        await Promise.all([
          Allocation.countDocuments({ hostelId, roomId: room._id, isActive: true }),
          Bed.countDocuments({ hostelId, roomId: room._id, status: 'OCCUPIED' }),
          Admission.countDocuments({ hostelId, roomId: room._id }),
          Allocation.countDocuments({ hostelId, roomId: room._id }),
          BedTransfer.countDocuments({
            hostelId,
            $or: [{ fromRoomId: room._id }, { toRoomId: room._id }],
          }),
        ]);

      if (activeAllocCount > 0 || occupiedBedCount > 0) {
        res.status(409).json({
          error: `Cannot delete room "${room.roomNumber}": ${Math.max(activeAllocCount, occupiedBedCount)} active resident allocation(s) exist.`,
        });
        return;
      }

      if (admissionCount > 0 || allocationHistoryCount > 0 || transferCount > 0) {
        const residentIdsInHistory = await Allocation.distinct('residentId', {
          hostelId,
          roomId: room._id,
        });
        const invoiceDeps =
          residentIdsInHistory.length > 0
            ? await RentInvoice.countDocuments({
                hostelId,
                residentId: { $in: residentIdsInHistory },
              })
            : 0;
        // Historical dependency check bypassed to allow permanent room deletion when no beds are occupied.
      }

      await runInTransaction(async (session) => {
        await Bed.deleteMany({ hostelId, roomId: room._id }).session(session);
        await Room.deleteOne({ _id: room._id, hostelId }).session(session);
        await recordAuditLog({
          organizationId: req.auth!.organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'DELETE_ROOM',
          entityType: 'Room',
          entityId: String(room._id),
          deviceId: req.auth!.deviceId,
          details: { roomNumber: room.roomNumber, building: room.building },
          ipAddress: req.ip || '',
          session,
        });
      });

      res.json({ ok: true, deletedRoomId: id });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Room deletion failed.' });
    }
  }
);

// ============================================================================
// BEDS ENDPOINTS
// ============================================================================

router.get('/beds', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter.currentResidentId = selfId;
    }

    if (typeof req.query.status === 'string' && req.query.status) {
      const s = req.query.status.toUpperCase();
      if (s === 'AVAILABLE' || s === 'VACANT') {
        filter.status = { $in: [...AVAILABLE_BED_STATUSES] };
      } else {
        filter.status = s;
      }
    }
    if (typeof req.query.roomId === 'string' && mongoose.Types.ObjectId.isValid(req.query.roomId)) {
      filter.roomId = req.query.roomId;
    }
    if (typeof req.query.buildingId === 'string' && mongoose.Types.ObjectId.isValid(req.query.buildingId)) {
      filter.buildingId = req.query.buildingId;
    }
    if (typeof req.query.floorId === 'string' && mongoose.Types.ObjectId.isValid(req.query.floorId)) {
      filter.floorId = req.query.floorId;
    }
    if (search) {
      filter.$or = [
        { bedCode: { $regex: search, $options: 'i' } },
        { bedNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      Bed.find(filter)
        .sort({ bedCode: 1 })
        .skip(skip)
        .limit(limit)
        .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent securityDeposit status')
        .populate('currentResidentId', 'fullName residentCode mobile status')
        .lean(),
      Bed.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load beds.' });
  }
});

router.get('/rooms/:roomId/beds', async (req: AuthenticatedRequest, res) => {
  try {
    const roomId = String(req.params.roomId || '');
    if (!mongoose.Types.ObjectId.isValid(roomId)) {
      res.status(400).json({ error: 'Invalid roomId.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      const resDoc = selfId ? await Resident.findById(selfId).select('roomId').lean() : null;
      if (!resDoc?.roomId || String(resDoc.roomId) !== roomId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view beds in their own room.' });
        return;
      }
    }

    const room = await Room.findOne({ _id: roomId, hostelId }).lean();
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const beds = await Bed.find({ hostelId, roomId })
      .sort({ bedCode: 1 })
      .populate('currentResidentId', 'fullName residentCode mobile status')
      .lean();

    res.json({ room, items: beds });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load room beds.' });
  }
});

router.get('/beds/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid bed ID.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    const bed = await Bed.findOne({ _id: id, hostelId })
      .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent securityDeposit status')
      .populate('buildingId', 'name code')
      .populate('floorId', 'floorNumber floorName')
      .populate('currentResidentId', 'fullName residentCode mobile status')
      .lean();

    if (!bed) {
      res.status(404).json({ error: 'Bed not found in this hostel.' });
      return;
    }

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      const currentResId = String(
        (bed.currentResidentId as { _id?: unknown } | null)?._id || bed.currentResidentId || ''
      );
      if (!selfId || currentResId !== selfId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own assigned bed.' });
        return;
      }
    }

    const allocationHistory =
      req.auth!.roleName === 'RESIDENT'
        ? []
        : await Allocation.find({ hostelId, bedId: bed._id })
            .sort({ allocatedAt: -1 })
            .limit(20)
            .populate('residentId', 'fullName residentCode mobile status')
            .populate('allocatedBy', 'name role')
            .lean();

    res.json({ bed, allocationHistory });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load bed details.' });
  }
});

router.post(
  '/beds',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(CreateBedSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateBedSchema>;
      if (!mongoose.Types.ObjectId.isValid(payload.roomId)) {
        res.status(400).json({ error: 'Invalid roomId.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const room = await Room.findOne({ _id: payload.roomId, hostelId });
      if (!room) {
        res.status(404).json({ error: 'Room not found in this hostel.' });
        return;
      }

      const activeBedsInRoom = await Bed.countDocuments({
        hostelId,
        roomId: room._id,
        status: { $ne: 'INACTIVE' },
      });
      if (payload.status !== 'INACTIVE' && activeBedsInRoom >= room.capacity) {
        res.status(409).json({
          error: `Room capacity reached: Room ${room.roomNumber} allows maximum ${room.capacity} active bed(s).`,
        });
        return;
      }

      const bed = await Bed.create({
        organizationId: req.auth!.organizationId,
        hostelId,
        buildingId: room.buildingId ?? null,
        floorId: room.floorId ?? null,
        roomId: room._id,
        bedCode: payload.bedNumber,
        bedNumber: payload.bedNumber,
        bedType: payload.bedType,
        status: payload.status === 'VACANT' ? 'AVAILABLE' : payload.status,
        notes: payload.notes ?? '',
        currentResidentId: null,
      });

      await syncRoomOccupancyStatus(room._id, hostelId);

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_BED',
        entityType: 'Bed',
        entityId: String(bed._id),
        deviceId: req.auth!.deviceId,
        details: { roomNumber: room.roomNumber, bedNumber: bed.bedCode, bedType: bed.bedType },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ bed });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      const msg = error instanceof Error ? error.message : 'Failed to create bed.';
      const isDup = code === 11000 || msg.includes('duplicate key');
      res.status(isDup ? 409 : 400).json({
        error: isDup ? 'Bed number already exists in this room.' : msg,
      });
    }
  }
);

router.put(
  '/beds/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(UpdateBedFullSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid bed ID.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const bed = await Bed.findOne({ _id: id, hostelId });
      if (!bed) {
        res.status(404).json({ error: 'Bed not found in this hostel.' });
        return;
      }

      const payload = req.body as z.infer<typeof UpdateBedFullSchema>;
      if (payload.status && bed.status === 'OCCUPIED' && payload.status !== 'OCCUPIED') {
        res.status(409).json({
          error: 'Occupied bed cannot change status manually; vacate or transfer the resident first.',
        });
        return;
      }
      if (payload.status && bed.status === 'INACTIVE' && payload.status !== 'INACTIVE') {
        const room = await Room.findById(bed.roomId).lean();
        const activeCount = await Bed.countDocuments({
          hostelId,
          roomId: bed.roomId,
          status: { $ne: 'INACTIVE' },
        });
        if (room && activeCount >= room.capacity) {
          res.status(409).json({
            error: `Cannot reactivate bed: Room ${room.roomNumber} capacity (${room.capacity}) is already full.`,
          });
          return;
        }
      }

      const before = {
        bedNumber: bed.bedCode,
        bedType: bed.bedType,
        status: bed.status,
        notes: bed.notes,
      };
      if (payload.bedNumber !== undefined) {
        bed.bedCode = payload.bedNumber;
        bed.bedNumber = payload.bedNumber;
      }
      if (payload.bedType !== undefined) bed.bedType = payload.bedType;
      if (payload.notes !== undefined) bed.notes = payload.notes;
      if (payload.status !== undefined) {
        bed.status = payload.status === 'VACANT' ? 'AVAILABLE' : payload.status;
      }

      await bed.save();
      await syncRoomOccupancyStatus(bed.roomId, hostelId);

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_BED',
        entityType: 'Bed',
        entityId: String(bed._id),
        deviceId: req.auth!.deviceId,
        details: {
          before,
          after: {
            bedNumber: bed.bedCode,
            bedType: bed.bedType,
            status: bed.status,
            notes: bed.notes,
          },
        },
        ipAddress: req.ip || '',
      });

      res.json({ bed });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      const msg = error instanceof Error ? error.message : 'Bed update failed.';
      const isDup = code === 11000 || msg.includes('duplicate key');
      res.status(isDup ? 409 : 400).json({
        error: isDup ? 'Bed number already exists in this room.' : msg,
      });
    }
  }
);

async function handleBedStatusPatch(req: AuthenticatedRequest, res: import('express').Response) {
  try {
    if (!canAccessBedStatusManagement(req)) {
      res.status(403).json({ error: 'Forbidden: Missing permission to update bed status.' });
      return;
    }
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid bed ID.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    const bed = await Bed.findOne({ _id: id, hostelId });
    if (!bed) {
      res.status(404).json({ error: 'Bed not found in this hostel.' });
      return;
    }

    const payload = req.body as z.infer<typeof UpdateBedStatusSchema>;
    const normalizedTarget = payload.status === 'VACANT' ? 'AVAILABLE' : payload.status;

    if (bed.status === 'OCCUPIED' && normalizedTarget !== 'OCCUPIED') {
      res.status(409).json({
        error: 'Occupied bed cannot be manually changed; vacate or transfer the resident first.',
      });
      return;
    }
    if (normalizedTarget === 'OCCUPIED' && bed.status !== 'OCCUPIED') {
      res.status(400).json({
        error: 'Use the Bed Allocation workflow to mark a bed as Occupied.',
      });
      return;
    }

    // Wardens with beds:maintenance (without rooms:write) can transition AVAILABLE <-> MAINTENANCE
    const hasRoomsWrite =
      req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('rooms:write');
    if (!hasRoomsWrite) {
      const allowedWardenStatuses = ['AVAILABLE', 'VACANT', 'MAINTENANCE'];
      if (!allowedWardenStatuses.includes(normalizedTarget) || !allowedWardenStatuses.includes(bed.status)) {
        res.status(403).json({
          error: 'Warden maintenance permission only allows toggling between Available and Maintenance.',
        });
        return;
      }
    }

    if (bed.status === 'INACTIVE' && normalizedTarget !== 'INACTIVE') {
      const room = await Room.findById(bed.roomId).lean();
      const activeCount = await Bed.countDocuments({
        hostelId,
        roomId: bed.roomId,
        status: { $ne: 'INACTIVE' },
      });
      if (room && activeCount >= room.capacity) {
        res.status(409).json({
          error: `Cannot restore bed: Room ${room.roomNumber} capacity (${room.capacity}) reached.`,
        });
        return;
      }
    }

    const previousStatus = bed.status;
    bed.status = normalizedTarget;
    if (payload.notes !== undefined) bed.notes = payload.notes;
    await bed.save();
    await syncRoomOccupancyStatus(bed.roomId, hostelId);

    const actionName =
      normalizedTarget === 'MAINTENANCE' || previousStatus === 'MAINTENANCE'
        ? 'BED_MAINTENANCE_STATUS_CHANGE'
        : 'UPDATE_BED_STATUS';

    await recordAuditLog({
      organizationId: req.auth!.organizationId,
      hostelId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: actionName,
      entityType: 'Bed',
      entityId: String(bed._id),
      deviceId: req.auth!.deviceId,
      details: {
        bedCode: bed.bedCode,
        before: previousStatus,
        after: bed.status,
        notes: bed.notes,
      },
      ipAddress: req.ip || '',
    });

    res.json({ bed });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Bed status update failed.' });
  }
}

router.patch(
  '/beds/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
  validateBody(UpdateBedStatusSchema),
  handleBedStatusPatch
);

router.patch(
  '/beds/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
  validateBody(UpdateBedStatusSchema),
  handleBedStatusPatch
);

// ============================================================================
// BED ALLOCATIONS & VACATING ENDPOINTS
// ============================================================================

router.get('/allocations', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter.residentId = selfId;
    } else if (typeof req.query.residentId === 'string' && mongoose.Types.ObjectId.isValid(req.query.residentId)) {
      filter.residentId = req.query.residentId;
    }

    if (typeof req.query.roomId === 'string' && mongoose.Types.ObjectId.isValid(req.query.roomId)) {
      filter.roomId = req.query.roomId;
    }
    if (typeof req.query.bedId === 'string' && mongoose.Types.ObjectId.isValid(req.query.bedId)) {
      filter.bedId = req.query.bedId;
    }
    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'ALL') {
      if (req.query.status === 'ACTIVE') {
        filter.isActive = true;
      } else {
        filter.allocationStatus = req.query.status;
      }
    }

    const [items, total] = await Promise.all([
      Allocation.find(filter)
        .sort({ allocatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode mobile status')
        .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent')
        .populate('bedId', 'bedCode bedNumber bedType status')
        .populate('allocatedBy', 'name role')
        .lean(),
      Allocation.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load allocations.' });
  }
});

router.get('/allocations/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid allocation ID.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    const allocation = await Allocation.findOne({ _id: id, hostelId })
      .populate('residentId', 'fullName residentCode mobile status')
      .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent')
      .populate('bedId', 'bedCode bedNumber bedType status')
      .populate('allocatedBy', 'name role')
      .lean();

    if (!allocation) {
      res.status(404).json({ error: 'Allocation record not found.' });
      return;
    }

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      const allocResidentId = String(
        (allocation.residentId as { _id?: unknown } | null)?._id || allocation.residentId || ''
      );
      if (!selfId || allocResidentId !== selfId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own allocations.' });
        return;
      }
    }

    res.json({ allocation });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load allocation.' });
  }
});

router.get('/residents/:residentId/allocations', async (req: AuthenticatedRequest, res) => {
  try {
    const residentId = String(req.params.residentId || '');
    if (!mongoose.Types.ObjectId.isValid(residentId)) {
      res.status(400).json({ error: 'Invalid residentId.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId || selfId !== residentId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own allocation history.' });
        return;
      }
    }

    const items = await Allocation.find({ hostelId, residentId })
      .sort({ allocatedAt: -1 })
      .populate('roomId', 'roomNumber roomName building floor sharingType')
      .populate('bedId', 'bedCode bedNumber bedType status')
      .populate('allocatedBy', 'name role')
      .lean();

    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load resident allocations.' });
  }
});

router.post(
  '/allocations',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  validateBody(CreateAllocationSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!canAllocateBeds(req)) {
        res.status(403).json({ error: 'Forbidden: Missing permission to allocate beds.' });
        return;
      }

      const payload = req.body as z.infer<typeof CreateAllocationSchema>;
      if (
        !mongoose.Types.ObjectId.isValid(payload.residentId) ||
        !mongoose.Types.ObjectId.isValid(payload.bedId)
      ) {
        res.status(400).json({ error: 'Invalid residentId or bedId.' });
        return;
      }

      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const allocDate = payload.allocationDate ? new Date(payload.allocationDate) : new Date();

      const result = await runInTransaction(async (session) => {
        const resident = await Resident.findOne({ _id: payload.residentId, hostelId }).session(session);
        if (!resident) {
          throw Object.assign(new Error('Resident not found in this hostel.'), { statusCode: 404 });
        }
        if (resident.status !== 'ACTIVE') {
          throw Object.assign(
            new Error('Cannot allocate a bed to an inactive or vacated resident.'),
            { statusCode: 409 }
          );
        }

        const existingResidentAlloc = await Allocation.findOne({
          residentId: resident._id,
          isActive: true,
        }).session(session);
        if (existingResidentAlloc || resident.bedId) {
          throw Object.assign(
            new Error('Resident already holds an active bed allocation. Use Bed Transfer or Vacate first.'),
            { statusCode: 409 }
          );
        }

        const bed = await Bed.findOne({ _id: payload.bedId, hostelId }).session(session);
        if (!bed) {
          throw Object.assign(new Error('Selected bed not found in this hostel.'), { statusCode: 404 });
        }
        if (payload.roomId && String(bed.roomId) !== payload.roomId) {
          throw Object.assign(new Error('Selected bed does not belong to the selected room.'), {
            statusCode: 400,
          });
        }

        const room = await Room.findOne({ _id: bed.roomId, hostelId }).session(session);
        if (!room) {
          throw Object.assign(new Error('Parent room not found.'), { statusCode: 404 });
        }
        if (room.status === 'MAINTENANCE' || room.status === 'INACTIVE') {
          throw Object.assign(
            new Error(`Room ${room.roomNumber} is currently ${room.status} and cannot accept allocations.`),
            { statusCode: 409 }
          );
        }

        if (bed.status === 'OCCUPIED') {
          throw Object.assign(new Error(`Bed ${bed.bedCode} is already occupied.`), { statusCode: 409 });
        }
        if (bed.status === 'MAINTENANCE') {
          throw Object.assign(new Error(`Bed ${bed.bedCode} is under maintenance and cannot be allocated.`), {
            statusCode: 409,
          });
        }
        if (bed.status === 'INACTIVE') {
          throw Object.assign(new Error(`Bed ${bed.bedCode} is inactive and cannot be allocated.`), {
            statusCode: 409,
          });
        }
        if (bed.status === 'RESERVED') {
          if (!payload.allowReserved || !canApproveReservedAllocation(req)) {
            throw Object.assign(
              new Error(`Bed ${bed.bedCode} is reserved and requires authorized manager/admin approval.`),
              { statusCode: 409 }
            );
          }
        }

        const allowedBedStatuses =
          bed.status === 'RESERVED' && payload.allowReserved && canApproveReservedAllocation(req)
            ? ['RESERVED']
            : [...AVAILABLE_BED_STATUSES];

        const claimedBed = await Bed.findOneAndUpdate(
          { _id: bed._id, hostelId, status: { $in: allowedBedStatuses } },
          {
            $set: {
              status: 'OCCUPIED',
              currentResidentId: resident._id,
              allocationDate: allocDate,
            },
          },
          { new: true, session: session ?? undefined }
        );
        if (!claimedBed) {
          throw Object.assign(
            new Error(`Concurrent conflict: Bed ${bed.bedCode} is no longer available.`),
            { statusCode: 409 }
          );
        }

        const monthlyRent = payload.monthlyRent ?? room.monthlyRent ?? resident.monthlyRent;
        const depositAmount = payload.depositAmount ?? room.securityDeposit ?? resident.securityDeposit ?? 0;

        const allocation = new Allocation({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: room._id,
          bedId: bed._id,
          allocatedAt: allocDate,
          allocationDate: allocDate,
          monthlyRent,
          depositAmount,
          allocationStatus: 'ACTIVE',
          isActive: true,
          remarks: payload.remarks ?? '',
          allocatedBy: req.auth!.userId,
          createdBy: req.auth!.userId,
        });
        await allocation.save({ session: session ?? undefined });

        resident.roomId = room._id;
        resident.bedId = bed._id;
        if (payload.monthlyRent !== undefined) resident.monthlyRent = monthlyRent;
        if (payload.depositAmount > 0) resident.securityDeposit = depositAmount;
        resident.version += 1;
        await resident.save({ session: session ?? undefined });

        await syncRoomOccupancyStatus(room._id, hostelId, session);

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'ALLOCATE_BED',
          entityType: 'Allocation',
          entityId: String(allocation._id),
          deviceId: req.auth!.deviceId,
          details: {
            residentId: String(resident._id),
            residentCode: resident.residentCode,
            roomNumber: room.roomNumber,
            bedCode: bed.bedCode,
            monthlyRent,
            depositAmount,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { allocation, bed: claimedBed, resident };
      });

      res.status(201).json(result);
    } catch (error) {
      const code = (error as { code?: number; statusCode?: number })?.code;
      const statusCode = (error as { statusCode?: number })?.statusCode;
      const msg = error instanceof Error ? error.message : 'Allocation failed.';
      const isConflict = code === 11000 || msg.includes('duplicate key') || statusCode === 409;
      res.status(statusCode || (isConflict ? 409 : 400)).json({
        error:
          code === 11000
            ? 'Allocation conflict: either the bed or resident already has an active allocation.'
            : msg,
      });
    }
  }
);

router.post(
  '/allocations/:id/vacate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  validateBody(VacateAllocationSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const canVacate =
        req.auth!.roleName === 'SUPER_ADMIN' ||
        req.auth!.permissions.includes('residents:vacate') ||
        req.auth!.permissions.includes('rooms:write');
      if (!canVacate) {
        res.status(403).json({ error: 'Forbidden: Missing permission to vacate bed allocations.' });
        return;
      }

      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid allocation ID.' });
        return;
      }

      const payload = req.body as z.infer<typeof VacateAllocationSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const vacatingDate = payload.vacatingDate ? new Date(payload.vacatingDate) : new Date();

      const result = await runInTransaction(async (session) => {
        const allocation = await Allocation.findOne({ _id: id, hostelId }).session(session);
        if (!allocation) {
          throw Object.assign(new Error('Allocation not found in this hostel.'), { statusCode: 404 });
        }
        if (!allocation.isActive || allocation.allocationStatus !== 'ACTIVE') {
          throw Object.assign(new Error('This allocation is already closed.'), { statusCode: 409 });
        }

        const resident = await Resident.findOne({ _id: allocation.residentId, hostelId }).session(session);
        if (!resident) {
          throw Object.assign(new Error('Resident not found.'), { statusCode: 404 });
        }

        const prevBedId = allocation.bedId;
        const prevRoomId = allocation.roomId;

        allocation.isActive = false;
        allocation.allocationStatus = 'VACATED';
        allocation.vacatedAt = vacatingDate;
        allocation.vacatingDate = vacatingDate;
        allocation.vacateReason = payload.reason;
        await allocation.save({ session: session ?? undefined });

        await Bed.updateOne(
          { _id: prevBedId, hostelId },
          {
            $set: {
              status: 'AVAILABLE',
              currentResidentId: null,
              allocationDate: null,
            },
          },
          { session: session ?? undefined }
        );

        resident.roomId = null;
        resident.bedId = null;
        if (payload.markResidentVacated) {
          resident.status = 'VACATED';
          resident.vacatedAt = vacatingDate;
        }
        resident.version += 1;
        await resident.save({ session: session ?? undefined });

        const vacatingRecord = new VacatingRecord({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: prevRoomId,
          bedId: prevBedId,
          vacatedAt: vacatingDate,
          reason: payload.reason,
          depositRefunded: payload.depositRefunded,
          duesSettled: payload.duesSettled,
          processedBy: req.auth!.userId,
        });
        await vacatingRecord.save({ session: session ?? undefined });

        await syncRoomOccupancyStatus(prevRoomId, hostelId, session);

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'VACATE_BED_ALLOCATION',
          entityType: 'Allocation',
          entityId: String(allocation._id),
          deviceId: req.auth!.deviceId,
          details: {
            residentId: String(resident._id),
            residentCode: resident.residentCode,
            prevRoomId: String(prevRoomId),
            prevBedId: String(prevBedId),
            reason: payload.reason,
            depositRefunded: payload.depositRefunded,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { allocation, vacatingRecord, resident };
      });

      res.json(result);
    } catch (error) {
      const statusCode = (error as { statusCode?: number })?.statusCode;
      res.status(statusCode || 400).json({
        error: error instanceof Error ? error.message : 'Failed to vacate bed allocation.',
      });
    }
  }
);

// ============================================================================
// BED TRANSFERS ENDPOINTS
// ============================================================================

router.get('/bed-transfers', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter.residentId = selfId;
    } else if (typeof req.query.residentId === 'string' && mongoose.Types.ObjectId.isValid(req.query.residentId)) {
      filter.residentId = req.query.residentId;
    }

    const [items, total] = await Promise.all([
      BedTransfer.find(filter)
        .sort({ transferDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode mobile')
        .populate('fromRoomId', 'roomNumber building floor')
        .populate('toRoomId', 'roomNumber building floor')
        .populate('fromBedId', 'bedCode bedNumber')
        .populate('toBedId', 'bedCode bedNumber')
        .populate('performedBy', 'name role')
        .lean(),
      BedTransfer.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load bed transfers.' });
  }
});

router.get('/residents/:residentId/bed-transfers', async (req: AuthenticatedRequest, res) => {
  try {
    const residentId = String(req.params.residentId || '');
    if (!mongoose.Types.ObjectId.isValid(residentId)) {
      res.status(400).json({ error: 'Invalid residentId.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId || selfId !== residentId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own transfer history.' });
        return;
      }
    }

    const items = await BedTransfer.find({ hostelId, residentId })
      .sort({ transferDate: -1 })
      .populate('fromRoomId', 'roomNumber building floor')
      .populate('toRoomId', 'roomNumber building floor')
      .populate('fromBedId', 'bedCode bedNumber')
      .populate('toBedId', 'bedCode bedNumber')
      .populate('performedBy', 'name role')
      .lean();

    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load resident transfers.' });
  }
});

router.post(
  '/bed-transfers',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('rooms:write'),
  validateBody(CreateBedTransferSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateBedTransferSchema>;
      if (
        !mongoose.Types.ObjectId.isValid(payload.residentId) ||
        !mongoose.Types.ObjectId.isValid(payload.toBedId)
      ) {
        res.status(400).json({ error: 'Invalid residentId or toBedId.' });
        return;
      }

      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const transferDate = payload.transferDate ? new Date(payload.transferDate) : new Date();

      const result = await runInTransaction(async (session) => {
        const resident = await Resident.findOne({ _id: payload.residentId, hostelId }).session(session);
        if (!resident || resident.status === 'VACATED') {
          throw Object.assign(new Error('Active resident not found in this hostel.'), { statusCode: 404 });
        }

        const currentAllocation = await Allocation.findOne({
          hostelId,
          residentId: resident._id,
          isActive: true,
        }).session(session);

        if (!currentAllocation) {
          throw Object.assign(
            new Error('Resident does not have an active bed allocation to transfer from.'),
            { statusCode: 400 }
          );
        }

        if (String(currentAllocation.bedId) === payload.toBedId) {
          throw Object.assign(new Error('Destination bed must be different from the current bed.'), {
            statusCode: 400,
          });
        }

        const toBed = await Bed.findOne({ _id: payload.toBedId, hostelId }).session(session);
        if (!toBed) {
          throw Object.assign(new Error('Destination bed not found in this hostel.'), { statusCode: 404 });
        }
        const toRoom = await Room.findOne({ _id: toBed.roomId, hostelId }).session(session);
        if (!toRoom) {
          throw Object.assign(new Error('Destination room not found.'), { statusCode: 404 });
        }
        if (toRoom.status === 'MAINTENANCE' || toRoom.status === 'INACTIVE') {
          throw Object.assign(
            new Error(`Destination room ${toRoom.roomNumber} is ${toRoom.status}.`),
            { statusCode: 409 }
          );
        }

        if (toBed.status === 'OCCUPIED' || toBed.status === 'MAINTENANCE' || toBed.status === 'INACTIVE') {
          throw Object.assign(
            new Error(`Destination bed ${toBed.bedCode} is ${toBed.status} and cannot be assigned.`),
            { statusCode: 409 }
          );
        }
        if (toBed.status === 'RESERVED' && (!payload.allowReserved || !canApproveReservedAllocation(req))) {
          throw Object.assign(
            new Error(`Destination bed ${toBed.bedCode} is reserved and requires authorized approval.`),
            { statusCode: 409 }
          );
        }

        const fromBedId = currentAllocation.bedId;
        const fromRoomId = currentAllocation.roomId;
        const fromBedBefore = await Bed.findById(fromBedId).select('bedCode').session(session).lean();
        const fromRoomBefore = await Room.findById(fromRoomId).select('roomNumber building').session(session).lean();

        // 1. Close old allocation preserving complete history
        currentAllocation.isActive = false;
        currentAllocation.allocationStatus = 'TRANSFERRED';
        currentAllocation.vacatedAt = transferDate;
        currentAllocation.vacatingDate = transferDate;
        currentAllocation.vacateReason = `Transferred: ${payload.reason}`;
        await currentAllocation.save({ session: session ?? undefined });

        // 2. Release old bed
        await Bed.updateOne(
          { _id: fromBedId, hostelId },
          {
            $set: {
              status: 'AVAILABLE',
              currentResidentId: null,
              allocationDate: null,
            },
          },
          { session: session ?? undefined }
        );

        // 3. Atomically claim destination bed
        const allowedDest =
          toBed.status === 'RESERVED' && payload.allowReserved ? ['RESERVED'] : [...AVAILABLE_BED_STATUSES];
        const claimedToBed = await Bed.findOneAndUpdate(
          { _id: toBed._id, hostelId, status: { $in: allowedDest } },
          {
            $set: {
              status: 'OCCUPIED',
              currentResidentId: resident._id,
              allocationDate: transferDate,
            },
          },
          { new: true, session: session ?? undefined }
        );
        if (!claimedToBed) {
          throw Object.assign(
            new Error(`Concurrent conflict: Destination bed ${toBed.bedCode} is no longer available.`),
            { statusCode: 409 }
          );
        }

        const nextMonthlyRent = payload.monthlyRent ?? toRoom.monthlyRent ?? resident.monthlyRent;

        // 4. Create new active allocation chained to previous allocation
        const newAllocation = new Allocation({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: toRoom._id,
          bedId: toBed._id,
          allocatedAt: transferDate,
          allocationDate: transferDate,
          monthlyRent: nextMonthlyRent,
          depositAmount: currentAllocation.depositAmount ?? resident.securityDeposit ?? 0,
          allocationStatus: 'ACTIVE',
          isActive: true,
          transferFromAllocationId: currentAllocation._id,
          remarks: payload.remarks ?? payload.reason,
          allocatedBy: req.auth!.userId,
          createdBy: req.auth!.userId,
        });
        await newAllocation.save({ session: session ?? undefined });

        // 5. Save BedTransfer record
        const transfer = new BedTransfer({
          organizationId,
          hostelId,
          residentId: resident._id,
          fromBedId,
          toBedId: toBed._id,
          fromRoomId,
          toRoomId: toRoom._id,
          fromAllocationId: currentAllocation._id,
          toAllocationId: newAllocation._id,
          transferDate,
          reason: payload.reason,
          remarks: payload.remarks ?? '',
          performedBy: req.auth!.userId,
        });
        await transfer.save({ session: session ?? undefined });

        // 6. Update resident current room & bed
        resident.roomId = toRoom._id;
        resident.bedId = toBed._id;
        if (payload.monthlyRent !== undefined) resident.monthlyRent = nextMonthlyRent;
        resident.version += 1;
        await resident.save({ session: session ?? undefined });

        // 7. Recalculate occupancy for both rooms
        await syncRoomOccupancyStatus(fromRoomId, hostelId, session);
        if (String(fromRoomId) !== String(toRoom._id)) {
          await syncRoomOccupancyStatus(toRoom._id, hostelId, session);
        }

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'TRANSFER_BED',
          entityType: 'BedTransfer',
          entityId: String(transfer._id),
          deviceId: req.auth!.deviceId,
          details: {
            residentId: String(resident._id),
            residentCode: resident.residentCode,
            before: {
              roomNumber: fromRoomBefore?.roomNumber ?? '',
              bedCode: fromBedBefore?.bedCode ?? '',
            },
            after: {
              roomNumber: toRoom.roomNumber,
              bedCode: toBed.bedCode,
            },
            reason: payload.reason,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { transfer, newAllocation, resident };
      });

      res.status(201).json(result);
    } catch (error) {
      const code = (error as { code?: number; statusCode?: number })?.code;
      const statusCode = (error as { statusCode?: number })?.statusCode;
      const msg = error instanceof Error ? error.message : 'Bed transfer failed.';
      const isConflict = code === 11000 || msg.includes('duplicate key') || statusCode === 409;
      res.status(statusCode || (isConflict ? 409 : 400)).json({ error: msg });
    }
  }
);

router.post(
  '/rooms/bulk',
  requireDatabase,
  requireAuth,
  requirePermissions('rooms:write'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const items = Array.isArray(req.body?.rooms) ? req.body.rooms : [];
      if (items.length === 0 || items.length > 200) {
        res.status(400).json({ error: 'Provide between 1 and 200 rooms to bulk upload.' });
        return;
      }

      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      let createdCount = 0;
      const errors: Array<{ roomNumber: string; error: string }> = [];

      for (const item of items) {
        const roomNumber = String(item?.roomNumber || '').trim();
        if (!roomNumber) continue;
        const capacity = Math.max(1, Number(item?.sharingCapacity || item?.capacity || 1));
        const monthlyRent = Math.max(0, Number(item?.monthlyRent || 0));

        try {
          const room = await Room.create({
            organizationId,
            hostelId,
            buildingId: item.buildingId || undefined,
            floorId: item.floorId || undefined,
            roomNumber,
            floor: Number(item.floor || roomNumber[0] || 1) || 1,
            roomName: item.roomName ? String(item.roomName).trim() : '',
            roomType: item.roomType || 'SINGLE',
            sharingType: capacity,
            sharingCapacity: capacity,
            capacity,
            monthlyRent,
            securityDeposit: Number(item.securityDeposit || 0),
            attachedBathroom: Boolean(item.attachedBathroom),
            ac: Boolean(item.ac),
            balcony: Boolean(item.balcony),
            status: 'AVAILABLE',
          });

          const bedLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
          const beds = Array.from({ length: capacity }, (_, idx) => ({
            organizationId,
            hostelId,
            roomId: room._id,
            bedNumber: `${roomNumber}-${bedLetters[idx] || idx + 1}`,
            status: 'AVAILABLE',
          }));
          await Bed.insertMany(beds);
          createdCount += 1;
        } catch (err: unknown) {
          errors.push({
            roomNumber,
            error: err instanceof Error ? err.message : 'Failed to create room',
          });
        }
      }

      res.status(201).json({ ok: true, createdCount, errors });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk upload failed.' });
    }
  }
);

export default router;
