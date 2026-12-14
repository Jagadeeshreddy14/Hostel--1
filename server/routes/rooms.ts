import { Router } from 'express';
import { z } from 'zod';
import { Bed, Room } from '../models/index.ts';
import { runInTransaction } from '../db/connection.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { parsePagination, validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const CreateRoomSchema = z.object({
  building: z.string().trim().min(1).max(80).default('Main Block'),
  floor: z.number().int().min(0).max(30),
  roomNumber: z.string().trim().min(1).max(32),
  sharingType: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  monthlyRent: z.number().min(0),
});

const UpdateRoomSchema = z.object({
  monthlyRent: z.number().min(0).optional(),
  status: z.enum(['ACTIVE', 'MAINTENANCE']).optional(),
});

const UpdateBedSchema = z.object({
  status: z.enum(['VACANT', 'OCCUPIED', 'RESERVED', 'MAINTENANCE']),
});

router.get('/rooms', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (search) {
      filter.$or = [
        { roomNumber: { $regex: search, $options: 'i' } },
        { building: { $regex: search, $options: 'i' } },
      ];
    }
    if (req.query.sharingType) {
      const sharing = Number(req.query.sharingType);
      if ([1, 2, 3, 4].includes(sharing)) {
        filter.sharingType = sharing;
      }
    }

    const [rooms, total] = await Promise.all([
      Room.find(filter).sort({ floor: 1, roomNumber: 1 }).skip(skip).limit(limit).lean(),
      Room.countDocuments(filter),
    ]);

    const roomIds = rooms.map((r) => r._id);
    const beds = await Bed.find({ hostelId: req.scopedHostelId, roomId: { $in: roomIds } })
      .populate('currentResidentId', 'fullName residentCode')
      .lean();

    const enriched = rooms.map((room) => {
      const roomBeds = beds.filter((b) => String(b.roomId) === String(room._id));
      const occupiedCount = roomBeds.filter((b) => b.status === 'OCCUPIED').length;
      return {
        ...room,
        beds: roomBeds,
        occupiedBeds: occupiedCount,
        vacantBeds: roomBeds.filter((b) => b.status === 'VACANT').length,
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

router.post(
  '/rooms',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER'),
  validateBody(CreateRoomSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateRoomSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const created = await runInTransaction(async (session) => {
        const room = new Room({
          organizationId,
          hostelId,
          building: payload.building,
          floor: payload.floor,
          roomNumber: payload.roomNumber,
          sharingType: payload.sharingType,
          capacity: payload.sharingType,
          monthlyRent: payload.monthlyRent,
          status: 'ACTIVE',
        });
        await room.save({ session: session ?? undefined });

        const bedLetters = ['A', 'B', 'C', 'D'];
        const bedsToCreate = Array.from({ length: payload.sharingType }, (_, idx) => ({
          organizationId,
          hostelId,
          roomId: room._id,
          bedCode: `${payload.roomNumber}-${bedLetters[idx]}`,
          status: 'VACANT' as const,
          currentResidentId: null,
        }));

        const beds = await Bed.insertMany(bedsToCreate, { session: session ?? undefined });

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'CREATE_ROOM_WITH_BEDS',
          entityType: 'Room',
          entityId: String(room._id),
          details: { roomNumber: payload.roomNumber, sharingType: payload.sharingType },
          ipAddress: req.ip || '',
          session,
        });

        return { room, beds };
      });

      res.status(201).json(created);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to create room.';
      res.status(msg.includes('duplicate key') ? 409 : 400).json({
        error: msg.includes('duplicate key') ? 'Room number already exists in this building.' : msg,
      });
    }
  }
);

router.patch(
  '/rooms/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER'),
  validateBody(UpdateRoomSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const updated = await Room.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }
      res.json({ room: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Room update failed.' });
    }
  }
);

router.get('/beds', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    if (search) {
      filter.bedCode = { $regex: search, $options: 'i' };
    }

    const [items, total] = await Promise.all([
      Bed.find(filter)
        .sort({ bedCode: 1 })
        .skip(skip)
        .limit(limit)
        .populate('roomId', 'roomNumber building floor sharingType monthlyRent')
        .populate('currentResidentId', 'fullName residentCode mobile')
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

router.patch(
  '/beds/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'WARDEN'),
  validateBody(UpdateBedSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const bed = await Bed.findOne({ _id: req.params.id, hostelId: req.scopedHostelId });
      if (!bed) {
        res.status(404).json({ error: 'Bed not found.' });
        return;
      }
      if (bed.status === 'OCCUPIED' && req.body.status !== 'OCCUPIED') {
        res.status(409).json({
          error: 'Occupied bed cannot be manually changed; vacate or transfer the resident first.',
        });
        return;
      }
      bed.status = req.body.status;
      await bed.save();
      res.json({ bed });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Bed update failed.' });
    }
  }
);

export default router;
