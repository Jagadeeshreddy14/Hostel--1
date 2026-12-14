import { Router } from 'express';
import { z } from 'zod';
import {
  Admission,
  Allocation,
  Bed,
  Resident,
  Room,
  VacatingRecord,
} from '../models/index.ts';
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

const CreateResidentSchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile required'),
  emergencyContact: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit emergency mobile required'),
  guardianName: z.string().trim().max(140).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0).default(0),
  joiningDate: z.string().optional(),
  roomId: z.string().optional(),
  bedId: z.string().optional(),
  notes: z.string().max(500).optional(),
});

const UpdateResidentSchema = z.object({
  fullName: z.string().trim().min(2).max(140).optional(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  emergencyContact: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  guardianName: z.string().trim().max(140).optional(),
  monthlyRent: z.number().min(0).optional(),
});

const VacateSchema = z.object({
  reason: z.string().trim().min(2).max(300).default('Completed Stay'),
  depositRefunded: z.number().min(0).default(0),
  duesSettled: z.boolean().default(true),
});

router.get('/residents', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (status === 'ACTIVE' || status === 'VACATED') {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { mobile: { $regex: search, $options: 'i' } },
        { residentCode: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      Resident.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('roomId', 'roomNumber building floor sharingType')
        .populate('bedId', 'bedCode status')
        .lean(),
      Resident.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch residents.',
    });
  }
});

router.post(
  '/residents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RECEPTIONIST'),
  validateBody(CreateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateResidentSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const created = await runInTransaction(async (session) => {
        const count = await Resident.countDocuments({ hostelId }).session(session);
        const residentCode = `SSBH-${String(count + 1).padStart(4, '0')}`;

        let roomId: string | null = null;
        let bedId: string | null = null;

        if (payload.bedId) {
          const bed = await Bed.findOne({ _id: payload.bedId, hostelId }).session(session);
          if (!bed) {
            throw new Error('Selected bed was not found in this hostel.');
          }
          if (bed.status !== 'VACANT') {
            throw new Error(`Bed ${bed.bedCode} is not vacant (current status: ${bed.status}).`);
          }
          bedId = String(bed._id);
          roomId = String(bed.roomId);
        } else if (payload.roomId) {
          const room = await Room.findOne({ _id: payload.roomId, hostelId }).session(session);
          if (!room) {
            throw new Error('Selected room was not found in this hostel.');
          }
          roomId = String(room._id);
        }

        const resident = new Resident({
          organizationId,
          hostelId,
          residentCode,
          fullName: payload.fullName,
          mobile: payload.mobile,
          emergencyContact: payload.emergencyContact,
          guardianName: payload.guardianName ?? '',
          email: payload.email ?? '',
          joiningDate: payload.joiningDate ? new Date(payload.joiningDate) : new Date(),
          status: 'ACTIVE',
          roomId,
          bedId,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
        });
        await resident.save({ session: session ?? undefined });

        if (bedId && roomId) {
          const updatedBed = await Bed.findOneAndUpdate(
            { _id: bedId, hostelId, status: 'VACANT' },
            { $set: { status: 'OCCUPIED', currentResidentId: resident._id } },
            { new: true, session: session ?? undefined }
          );
          if (!updatedBed) {
            throw new Error('Bed allocation conflict: bed was claimed concurrently.');
          }

          const allocation = new Allocation({
            organizationId,
            hostelId,
            residentId: resident._id,
            roomId,
            bedId,
            allocatedAt: new Date(),
            isActive: true,
            allocatedBy: req.auth!.userId,
          });
          await allocation.save({ session: session ?? undefined });

          const admission = new Admission({
            organizationId,
            hostelId,
            residentId: resident._id,
            roomId,
            bedId,
            admissionDate: resident.joiningDate,
            monthlyRent: payload.monthlyRent,
            securityDeposit: payload.securityDeposit,
            status: 'CONFIRMED',
            notes: payload.notes ?? '',
            admittedBy: req.auth!.userId,
          });
          await admission.save({ session: session ?? undefined });
        }

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'CREATE_RESIDENT_ADMISSION',
          entityType: 'Resident',
          entityId: String(resident._id),
          details: { residentCode, roomId, bedId, monthlyRent: payload.monthlyRent },
          ipAddress: req.ip || '',
          session,
        });

        return resident;
      });

      res.status(201).json({ resident: created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to admit resident.';
      const status = message.includes('conflict') || message.includes('vacant') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  }
);

router.patch(
  '/residents/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RECEPTIONIST'),
  validateBody(UpdateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const updated = await Resident.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: req.body, $inc: { version: 1 } },
        { new: true, runValidators: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_RESIDENT',
        entityType: 'Resident',
        entityId: String(updated._id),
        details: req.body,
        ipAddress: req.ip || '',
      });
      res.json({ resident: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Update failed.' });
    }
  }
);

router.post(
  '/residents/:id/vacate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER'),
  validateBody(VacateSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof VacateSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const result = await runInTransaction(async (session) => {
        const resident = await Resident.findOne({
          _id: req.params.id,
          hostelId,
        }).session(session);

        if (!resident) {
          throw new Error('Resident not found.');
        }
        if (resident.status === 'VACATED') {
          throw new Error('Resident is already vacated.');
        }

        const vacatedAt = new Date();
        const prevRoomId = resident.roomId;
        const prevBedId = resident.bedId;

        if (prevBedId) {
          await Bed.updateOne(
            { _id: prevBedId, hostelId },
            { $set: { status: 'VACANT', currentResidentId: null } },
            { session: session ?? undefined }
          );
          await Allocation.updateMany(
            { residentId: resident._id, bedId: prevBedId, isActive: true },
            { $set: { isActive: false, vacatedAt } },
            { session: session ?? undefined }
          );
        }

        resident.status = 'VACATED';
        resident.vacatedAt = vacatedAt;
        resident.roomId = null;
        resident.bedId = null;
        resident.version += 1;
        await resident.save({ session: session ?? undefined });

        const vacating = new VacatingRecord({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: prevRoomId,
          bedId: prevBedId,
          vacatedAt,
          reason: payload.reason,
          depositRefunded: payload.depositRefunded,
          duesSettled: payload.duesSettled,
          processedBy: req.auth!.userId,
        });
        await vacating.save({ session: session ?? undefined });

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'VACATE_RESIDENT',
          entityType: 'Resident',
          entityId: String(resident._id),
          details: { reason: payload.reason, depositRefunded: payload.depositRefunded },
          ipAddress: req.ip || '',
          session,
        });

        return resident;
      });

      res.json({ resident: result });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Vacate failed.' });
    }
  }
);

router.get('/admissions', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };

    if (req.query.from || req.query.to) {
      const dateRange: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) {
        dateRange.$gte = new Date(req.query.from);
      }
      if (typeof req.query.to === 'string' && req.query.to) {
        dateRange.$lte = new Date(req.query.to);
      }
      filter.admissionDate = dateRange;
    }

    const [itemsRaw, total] = await Promise.all([
      Admission.find(filter)
        .sort({ admissionDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode mobile status')
        .populate('roomId', 'roomNumber building floor sharingType')
        .populate('bedId', 'bedCode')
        .lean(),
      Admission.countDocuments(filter),
    ]);

    const items = search
      ? itemsRaw.filter((item) => {
          const r = item.residentId as { fullName?: string; residentCode?: string; mobile?: string } | null;
          if (!r) return false;
          const q = search.toLowerCase();
          return (
            (r.fullName ?? '').toLowerCase().includes(q) ||
            (r.residentCode ?? '').toLowerCase().includes(q) ||
            (r.mobile ?? '').toLowerCase().includes(q)
          );
        })
      : itemsRaw;

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load admissions.',
    });
  }
});

router.post(
  '/admissions',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RECEPTIONIST'),
  validateBody(CreateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    // Delegates cleanly to resident + bed transactional admission
    req.url = '/residents';
    res.status(400);
    // Reuse handler inline via redirect-free call:
    try {
      const payload = req.body as z.infer<typeof CreateResidentSchema>;
      if (!payload.bedId) {
        res.status(400).json({ error: 'A vacant bedId is required for a formal admission.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const created = await runInTransaction(async (session) => {
        const bed = await Bed.findOne({ _id: payload.bedId, hostelId }).session(session);
        if (!bed) throw new Error('Bed not found in this hostel.');
        if (bed.status !== 'VACANT') {
          throw new Error(`Bed ${bed.bedCode} is currently ${bed.status}.`);
        }

        const count = await Resident.countDocuments({ hostelId }).session(session);
        const residentCode = `SSBH-${String(count + 1).padStart(4, '0')}`;

        const resident = new Resident({
          organizationId,
          hostelId,
          residentCode,
          fullName: payload.fullName,
          mobile: payload.mobile,
          emergencyContact: payload.emergencyContact,
          guardianName: payload.guardianName ?? '',
          email: payload.email ?? '',
          joiningDate: payload.joiningDate ? new Date(payload.joiningDate) : new Date(),
          status: 'ACTIVE',
          roomId: bed.roomId,
          bedId: bed._id,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
        });
        await resident.save({ session: session ?? undefined });

        const lockedBed = await Bed.findOneAndUpdate(
          { _id: bed._id, hostelId, status: 'VACANT' },
          { $set: { status: 'OCCUPIED', currentResidentId: resident._id } },
          { new: true, session: session ?? undefined }
        );
        if (!lockedBed) {
          throw new Error('Concurrent bed allocation detected. Please choose another vacant bed.');
        }

        const allocation = new Allocation({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: bed.roomId,
          bedId: bed._id,
          allocatedAt: new Date(),
          isActive: true,
          allocatedBy: req.auth!.userId,
        });
        await allocation.save({ session: session ?? undefined });

        const admission = new Admission({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: bed.roomId,
          bedId: bed._id,
          admissionDate: resident.joiningDate,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
          status: 'CONFIRMED',
          notes: payload.notes ?? '',
          admittedBy: req.auth!.userId,
        });
        await admission.save({ session: session ?? undefined });

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'ADMISSION_CONFIRMED',
          entityType: 'Admission',
          entityId: String(admission._id),
          details: { residentCode, bedCode: bed.bedCode },
          ipAddress: req.ip || '',
          session,
        });

        return { admission, resident };
      });

      res.status(201).json(created);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Admission failed.';
      res.status(msg.includes('Concurrent') || msg.includes('currently') ? 409 : 400).json({ error: msg });
    }
  }
);

export default router;
