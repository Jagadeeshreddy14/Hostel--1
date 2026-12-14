import { Router } from 'express';
import { z } from 'zod';
import {
  Attendance,
  AuditLog,
  Device,
  FoodMenu,
  Hostel,
  Maintenance,
  Notification,
  ProtectedDocument,
  Staff,
  SyncEvent,
  Visitor,
} from '../models/index.ts';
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

const CreateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(80),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/),
  monthlySalary: z.number().min(0),
});

const MarkAttendanceSchema = z.object({
  staffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE']),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
});

const CreateMaintenanceSchema = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.enum(['PLUMBING', 'ELECTRICAL', 'CLEANING', 'CARPENTRY', 'INTERNET', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  roomId: z.string().optional(),
});

const CreateVisitorSchema = z.object({
  residentId: z.string().min(1),
  visitorName: z.string().trim().min(2).max(120),
  visitorMobile: z.string().trim().regex(/^[6-9]\d{9}$/),
  purpose: z.string().trim().min(2).max(200),
});

const UpdateFoodMenuSchema = z.object({
  breakfast: z.string().trim().max(300),
  lunch: z.string().trim().max(300),
  snacks: z.string().trim().max(300),
  dinner: z.string().trim().max(300),
});

const UpdateHostelSettingsSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  location: z.string().trim().min(2).max(200).optional(),
  capacity: z.number().int().min(10).max(5000).optional(),
  upiId: z.string().trim().max(120).optional(),
  upiDisplayName: z.string().trim().max(120).optional(),
  contactMobile: z.string().trim().max(20).optional(),
});

const SyncPushSchema = z.object({
  deviceKey: z.string().min(2),
  deviceName: z.string().min(1).default('Web Client'),
  platform: z.enum(['WINDOWS_DESKTOP', 'ANDROID_PWA', 'WEB']).default('WEB'),
  operations: z.array(
    z.object({
      idempotencyKey: z.string().min(6),
      entityType: z.enum(['VISITOR', 'MAINTENANCE', 'EXPENSE', 'ATTENDANCE']),
      operation: z.enum(['CREATE', 'UPDATE']),
      expectedVersion: z.number().int().min(0).default(1),
      payload: z.record(z.string(), z.unknown()),
    })
  ),
});

// --- STAFF ---
router.get('/staff', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { roleTitle: { $regex: search, $options: 'i' } },
      ];
    }
    const [items, total] = await Promise.all([
      Staff.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Staff.countDocuments(filter),
    ]);
    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load staff.' });
  }
});

router.post(
  '/staff',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER'),
  validateBody(CreateStaffSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateStaffSchema>;
      const staff = await Staff.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        ...payload,
      });
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_STAFF',
        entityType: 'Staff',
        entityId: String(staff._id),
        details: { fullName: payload.fullName, roleTitle: payload.roleTitle },
        ipAddress: req.ip || '',
      });
      res.status(201).json({ staff });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Staff creation failed.' });
    }
  }
);

// --- ATTENDANCE ---
router.get('/attendance', async (req: AuthenticatedRequest, res) => {
  try {
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.date === 'string' && req.query.date) {
      filter.date = req.query.date;
    }
    const items = await Attendance.find(filter)
      .sort({ date: -1 })
      .limit(100)
      .populate('staffId', 'fullName roleTitle mobile')
      .lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load attendance.' });
  }
});

router.post(
  '/attendance',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'WARDEN'),
  validateBody(MarkAttendanceSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof MarkAttendanceSchema>;
      const staff = await Staff.findOne({ _id: payload.staffId, hostelId: req.scopedHostelId });
      if (!staff) {
        res.status(404).json({ error: 'Staff member not found in this hostel.' });
        return;
      }
      const record = await Attendance.findOneAndUpdate(
        { hostelId: req.scopedHostelId, staffId: payload.staffId, date: payload.date },
        {
          $set: {
            organizationId: req.auth!.organizationId,
            hostelId: req.scopedHostelId!,
            status: payload.status,
            checkInTime: payload.checkInTime ?? '',
            checkOutTime: payload.checkOutTime ?? '',
            markedBy: req.auth!.userId,
          },
        },
        { upsert: true, new: true }
      );
      res.status(201).json({ attendance: record });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Attendance save failed.' });
    }
  }
);

// --- MAINTENANCE ---
router.get('/maintenance', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    const [items, total] = await Promise.all([
      Maintenance.find(filter)
        .sort({ reportedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('roomId', 'roomNumber building')
        .lean(),
      Maintenance.countDocuments(filter),
    ]);
    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load maintenance.' });
  }
});

router.post(
  '/maintenance',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'WARDEN', 'RECEPTIONIST', 'RESIDENT'),
  validateBody(CreateMaintenanceSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateMaintenanceSchema>;
      const ticket = await Maintenance.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        title: payload.title,
        category: payload.category,
        priority: payload.priority,
        roomId: payload.roomId || null,
      });
      res.status(201).json({ ticket });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Ticket creation failed.' });
    }
  }
);

router.patch(
  '/maintenance/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'WARDEN'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const status = req.body.status;
      if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }
      const updated = await Maintenance.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: { status, resolvedAt: status === 'RESOLVED' ? new Date() : null } },
        { new: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Maintenance ticket not found.' });
        return;
      }
      res.json({ ticket: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Update failed.' });
    }
  }
);

// --- VISITORS ---
router.get('/visitors', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (search) {
      filter.$or = [
        { visitorName: { $regex: search, $options: 'i' } },
        { visitorMobile: { $regex: search, $options: 'i' } },
      ];
    }
    const [items, total] = await Promise.all([
      Visitor.find(filter)
        .sort({ checkInAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode')
        .lean(),
      Visitor.countDocuments(filter),
    ]);
    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load visitors.' });
  }
});

router.post(
  '/visitors',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WARDEN'),
  validateBody(CreateVisitorSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateVisitorSchema>;
      const visitor = await Visitor.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        residentId: payload.residentId,
        visitorName: payload.visitorName,
        visitorMobile: payload.visitorMobile,
        purpose: payload.purpose,
        loggedBy: req.auth!.userId,
      });
      res.status(201).json({ visitor });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Visitor log failed.' });
    }
  }
);

router.patch(
  '/visitors/:id/checkout',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WARDEN'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const visitor = await Visitor.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: { checkOutAt: new Date() } },
        { new: true }
      );
      if (!visitor) {
        res.status(404).json({ error: 'Visitor entry not found.' });
        return;
      }
      res.json({ visitor });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Checkout failed.' });
    }
  }
);

// --- FOOD MANAGEMENT ---
router.get('/food', async (req: AuthenticatedRequest, res) => {
  try {
    const items = await FoodMenu.find({ hostelId: req.scopedHostelId }).lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load food menu.' });
  }
});

router.put(
  '/food/:dayOfWeek',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'WARDEN'),
  validateBody(UpdateFoodMenuSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const dayOfWeek = String(req.params.dayOfWeek).toUpperCase();
      const validDays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
      if (!validDays.includes(dayOfWeek)) {
        res.status(400).json({ error: 'Invalid day of week.' });
        return;
      }
      const item = await FoodMenu.findOneAndUpdate(
        { hostelId: req.scopedHostelId, dayOfWeek },
        {
          $set: {
            organizationId: req.auth!.organizationId,
            hostelId: req.scopedHostelId!,
            ...req.body,
            updatedBy: req.auth!.userId,
          },
        },
        { upsert: true, new: true }
      );
      res.json({ item });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Food menu update failed.' });
    }
  }
);

// --- NOTIFICATIONS ---
router.get('/notifications', async (req: AuthenticatedRequest, res) => {
  try {
    const items = await Notification.find({ hostelId: req.scopedHostelId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load notifications.' });
  }
});

router.post('/notifications/mark-read', async (req: AuthenticatedRequest, res) => {
  try {
    await Notification.updateMany({ hostelId: req.scopedHostelId, isRead: false }, { $set: { isRead: true } });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

// --- PROTECTED DOCUMENTS (RBAC + HOSTEL ISOLATION) ---
router.get(
  '/documents/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'MANAGER', 'RESIDENT'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await ProtectedDocument.findOne({
        _id: req.params.id,
        hostelId: req.scopedHostelId,
      }).lean();
      if (!doc) {
        res.status(404).json({ error: 'Protected document not found.' });
        return;
      }
      res.json({ document: doc });
    } catch {
      res.status(400).json({ error: 'Invalid document request.' });
    }
  }
);

// --- HOSTEL SETTINGS & AUDIT LOGS ---
router.get('/settings', async (req: AuthenticatedRequest, res) => {
  try {
    const [hostel, recentAudits] = await Promise.all([
      Hostel.findById(req.scopedHostelId).lean(),
      AuditLog.find({ hostelId: req.scopedHostelId }).sort({ createdAt: -1 }).limit(15).lean(),
    ]);
    res.json({ hostel, recentAudits });
  } catch {
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

router.put(
  '/settings/hostel',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  validateBody(UpdateHostelSettingsSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostel = await Hostel.findByIdAndUpdate(
        req.scopedHostelId,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_HOSTEL_SETTINGS',
        entityType: 'Hostel',
        entityId: String(req.scopedHostelId),
        details: req.body,
        ipAddress: req.ip || '',
      });
      res.json({ hostel });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Settings update failed.' });
    }
  }
);

// --- OFFLINE SYNC ENGINE ---
router.get('/sync/status', async (req: AuthenticatedRequest, res) => {
  try {
    const [devices, recentEvents] = await Promise.all([
      Device.find({ hostelId: req.scopedHostelId }).sort({ lastSyncAt: -1 }).limit(10).lean(),
      SyncEvent.find({ hostelId: req.scopedHostelId }).sort({ syncedAt: -1 }).limit(20).lean(),
    ]);
    res.json({ devices, recentEvents });
  } catch {
    res.status(500).json({ error: 'Failed to load sync status.' });
  }
});

router.post(
  '/sync/push',
  validateBody(SyncPushSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof SyncPushSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const device = await Device.findOneAndUpdate(
        { hostelId, deviceKey: payload.deviceKey },
        {
          $set: {
            organizationId,
            hostelId,
            userId: req.auth!.userId,
            deviceName: payload.deviceName,
            platform: payload.platform,
            lastSyncAt: new Date(),
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );

      const results: Array<{ idempotencyKey: string; status: string; message?: string }> = [];

      for (const op of payload.operations) {
        const alreadyProcessed = await SyncEvent.findOne({
          hostelId,
          idempotencyKey: op.idempotencyKey,
        }).lean();

        if (alreadyProcessed) {
          results.push({
            idempotencyKey: op.idempotencyKey,
            status: 'DEDUPLICATED',
            message: 'Operation already applied.',
          });
          continue;
        }

        try {
          if (op.entityType === 'VISITOR') {
            const parsed = CreateVisitorSchema.safeParse(op.payload);
            if (!parsed.success) throw new Error('Invalid visitor payload');
            const v = await Visitor.create({
              organizationId,
              hostelId,
              ...parsed.data,
              loggedBy: req.auth!.userId,
            });
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device._id,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(v._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'MAINTENANCE') {
            const parsed = CreateMaintenanceSchema.safeParse(op.payload);
            if (!parsed.success) throw new Error('Invalid maintenance payload');
            const m = await Maintenance.create({
              organizationId,
              hostelId,
              title: parsed.data.title,
              category: parsed.data.category,
              priority: parsed.data.priority,
              roomId: parsed.data.roomId || null,
            });
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device._id,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(m._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else {
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device._id,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: '',
              operation: op.operation,
              status: 'CONFLICT',
              conflictReason: 'Entity requires online server-side validation.',
            });
            results.push({
              idempotencyKey: op.idempotencyKey,
              status: 'CONFLICT',
              message: 'Requires manual review.',
            });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Sync operation failed';
          await SyncEvent.create({
            organizationId,
            hostelId,
            deviceId: device._id,
            idempotencyKey: op.idempotencyKey,
            entityType: op.entityType,
            entityId: '',
            operation: op.operation,
            status: 'FAILED',
            conflictReason: msg,
          });
          results.push({ idempotencyKey: op.idempotencyKey, status: 'FAILED', message: msg });
        }
      }

      res.json({ syncedAt: new Date().toISOString(), results });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Sync push failed.' });
    }
  }
);

export default router;
