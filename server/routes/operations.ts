import { Router } from 'express';
import { z } from 'zod';
import {
  Allocation,
  Attendance,
  AuditLog,
  Bed,
  Device,
  Expense,
  FoodMenu,
  Hostel,
  Maintenance,
  Notification,
  ProtectedDocument,
  RentInvoice,
  Resident,
  Room,
  Staff,
  SyncEvent,
  User,
  Visitor,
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
import { sendEmail } from '../services/emailService.ts';
import { recordAuditLog } from '../services/audit.ts';
import {
  AVAILABLE_BED_STATUSES,
  inferRoomTypeFromSharing,
  resolveResidentSelfId,
  syncRoomOccupancyStatus,
} from '../services/roomOccupancy.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const CreateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(80),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/),
  monthlySalary: z.number().min(0),
});

const UpdateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  roleTitle: z.string().trim().min(2).max(80).optional(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  monthlySalary: z.number().min(0).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const BroadcastNotificationSchema = z.object({
  title: z.string().trim().min(2).max(160),
  message: z.string().trim().min(3).max(500),
  category: z.enum(['RENT_REMINDER', 'PAYMENT', 'MAINTENANCE', 'SYSTEM']).default('SYSTEM'),
  recipientResidentId: z.string().optional(),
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
      entityType: z.enum([
        'VISITOR',
        'MAINTENANCE',
        'EXPENSE',
        'ATTENDANCE',
        'ROOM',
        'BED',
        'BED_ALLOCATION',
        'RESIDENT',
        'ADMISSION',
      ]),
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('staff:write'),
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

router.patch(
  '/staff/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('staff:write'),
  validateBody(UpdateStaffSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof UpdateStaffSchema>;
      const staff = await Staff.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: payload },
        { new: true, runValidators: true }
      );
      if (!staff) {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_STAFF',
        entityType: 'Staff',
        entityId: String(staff._id),
        details: payload,
        ipAddress: req.ip || '',
      });
      res.json({ staff });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Staff update failed.' });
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
  requirePermissions('attendance:write'),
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
    const hostelId = req.scopedHostelId!;
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      const ownResident = await Resident.findById(selfId).select('roomId').lean();
      filter.$or = [
        { residentId: selfId },
        ...(ownResident?.roomId ? [{ roomId: ownResident.roomId }] : []),
      ];
    }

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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN', 'RECEPTIONIST', 'RESIDENT'),
  validateBody(CreateMaintenanceSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateMaintenanceSchema>;
      const hostelId = req.scopedHostelId!;
      let residentId: string | null = null;
      let bedId: string | null = null;
      let roomId: string | null = payload.roomId || null;

      if (req.auth!.roleName === 'RESIDENT') {
        residentId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!residentId) {
          res.status(403).json({ error: 'Resident profile not linked to this account.' });
          return;
        }
        const ownResident = await Resident.findById(residentId).select('roomId bedId').lean();
        if (roomId && ownResident?.roomId && String(ownResident.roomId) !== roomId) {
          res.status(403).json({ error: 'Forbidden: Residents can only raise complaints for their own room.' });
          return;
        }
        roomId = ownResident?.roomId ? String(ownResident.roomId) : roomId;
        bedId = ownResident?.bedId ? String(ownResident.bedId) : null;
      }

      const ticket = await Maintenance.create({
        organizationId: req.auth!.organizationId,
        hostelId,
        residentId,
        bedId,
        title: payload.title,
        category: payload.category,
        priority: payload.priority,
        roomId,
      });
      res.status(201).json({ ticket });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Ticket creation failed.' });
    }
  }
);

router.patch(
  '/maintenance/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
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
        .populate({
          path: 'residentId',
          select: 'fullName residentCode roomId',
          populate: { path: 'roomId', select: 'roomNumber' },
        })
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST', 'WARDEN'),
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST', 'WARDEN'),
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN'),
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
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (req.auth!.roleName === 'RESIDENT') {
      filter.$or = [
        { recipientUserId: req.auth!.userId },
        { recipientUserId: null, category: { $in: ['MAINTENANCE', 'SYSTEM', 'RENT_REMINDER'] } },
      ];
    }
    const items = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load notifications.' });
  }
});

router.post(
  '/notifications/broadcast',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'WARDEN', 'ACCOUNTANT'),
  validateBody(BroadcastNotificationSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof BroadcastNotificationSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      let recipientUserId: string | null = null;

      if (payload.recipientResidentId) {
        const resDoc = await Resident.findOne({ _id: payload.recipientResidentId, hostelId })
          .select('mobile email')
          .lean();
        if (!resDoc) {
          res.status(404).json({ error: 'Target resident not found.' });
          return;
        }
        const clauses: Array<Record<string, unknown>> = [];
        if (resDoc.mobile) clauses.push({ phone: resDoc.mobile });
        if (resDoc.email) clauses.push({ email: String(resDoc.email).toLowerCase() });
        if (clauses.length > 0) {
          const user = await User.findOne({
            organizationId,
            role: 'RESIDENT',
            isActive: true,
            $or: clauses,
          })
            .select('_id')
            .lean();
          if (user?._id) recipientUserId = String(user._id);
        }
      }

      const notification = await Notification.create({
        organizationId,
        hostelId,
        recipientUserId,
        title: payload.title,
        message: payload.message,
        category: payload.category,
      });

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'BROADCAST_NOTIFICATION',
        entityType: 'Notification',
        entityId: String(notification._id),
        details: { category: payload.category, targeted: Boolean(payload.recipientResidentId) },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ notification });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to send notification.' });
    }
  }
);

router.post(
  '/notifications/send-rent-reminders',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const openInvoices = await RentInvoice.find({
        hostelId,
        status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
        balanceDue: { $gt: 0 },
      })
        .populate('residentId', 'fullName mobile email')
        .lean();

      let sentCount = 0;
      let linkedPortalCount = 0;
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

      for (const inv of openInvoices) {
        const resident = inv.residentId as { fullName?: string; mobile?: string; email?: string } | null;
        if (!resident) continue;
        const clauses: Array<Record<string, unknown>> = [];
        if (resident.mobile) clauses.push({ phone: resident.mobile });
        if (resident.email) clauses.push({ email: String(resident.email).toLowerCase() });
        if (clauses.length === 0) continue;

        const portalUser = await User.findOne({
          organizationId,
          role: 'RESIDENT',
          isActive: true,
          $or: clauses,
        })
          .select('_id')
          .lean();

        if (!portalUser?._id) continue;
        linkedPortalCount += 1;

        const recentDup = await Notification.findOne({
          hostelId,
          recipientUserId: portalUser._id,
          category: 'RENT_REMINDER',
          createdAt: { $gte: since },
        }).lean();
        if (recentDup) continue;

        await Notification.create({
          organizationId,
          hostelId,
          recipientUserId: portalUser._id,
          title: `Rent Due Reminder · ${inv.billingMonth}`,
          message: `Dear ${resident.fullName || 'Resident'}, your invoice ${inv.invoiceNumber} has an outstanding balance of INR ${Number(inv.balanceDue).toLocaleString('en-IN')}. Please pay via PhonePe / UPI.`,
          category: 'RENT_REMINDER',
        });
        sentCount += 1;
      }

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'SEND_RENT_REMINDERS',
        entityType: 'Notification',
        entityId: hostelId,
        details: { sentCount, totalOpenInvoices: openInvoices.length, linkedPortalCount },
        ipAddress: req.ip || '',
      });

      res.json({
        sentCount,
        totalOpenInvoices: openInvoices.length,
        linkedPortalCount,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to send rent reminders.' });
    }
  }
);

router.post('/notifications/mark-read', async (req: AuthenticatedRequest, res) => {
  try {
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId, isRead: false };
    if (req.auth!.roleName === 'RESIDENT') {
      filter.recipientUserId = req.auth!.userId;
    }
    await Notification.updateMany(filter, { $set: { isRead: true } });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

// --- PROTECTED DOCUMENTS (RBAC + HOSTEL ISOLATION) ---
router.get(
  '/documents/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST', 'RESIDENT'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const doc = await ProtectedDocument.findOne({
        _id: req.params.id,
        hostelId: req.scopedHostelId,
      })
        .select('-encryptedDataB64 -ivHex -authTagHex')
        .lean();
      if (!doc) {
        res.status(404).json({ error: 'Protected document not found.' });
        return;
      }
      if (req.auth!.roleName === 'RESIDENT') {
        const resDoc = await Resident.findOne({
          hostelId: req.scopedHostelId,
          $or: [{ email: req.auth!.email }, { mobile: req.auth!.phone }],
        })
          .select('_id')
          .lean();
        if (!resDoc || String(doc.ownerId) !== String(resDoc._id)) {
          res.status(403).json({ error: 'Forbidden: Residents can only access their own documents.' });
          return;
        }
      } else if (
        req.auth!.roleName !== 'SUPER_ADMIN' &&
        !req.auth!.permissions.includes('documents:read')
      ) {
        res.status(403).json({ error: 'Forbidden: Missing permission documents:read.' });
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
      AuditLog.find({ hostelId: req.scopedHostelId }).sort({ timestamp: -1 }).limit(15).lean(),
    ]);
    res.json({ hostel, recentAudits });
  } catch {
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

router.put(
  '/settings/hostel',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN'),
  requirePermissions('hostel:configure'),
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
        { userId: req.auth!.userId, deviceId: payload.deviceKey },
        {
          $set: {
            organizationId,
            hostelId,
            userId: req.auth!.userId,
            deviceId: payload.deviceKey,
            deviceName: payload.deviceName,
            deviceType: payload.platform,
            lastSeenAt: new Date(),
            lastSyncAt: new Date(),
            isTrusted: true,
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
              deviceId: device.deviceId,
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
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(m._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'ROOM') {
            const hasRoomPerm =
              req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('rooms:write');
            if (!hasRoomPerm) {
              throw new Error('Role does not have permission to create rooms.');
            }
            const roomPayload = op.payload as {
              building?: string;
              floor?: number;
              roomNumber?: string;
              sharingType?: number;
              capacity?: number;
              monthlyRent?: number;
              roomName?: string;
            };
            if (!roomPayload.roomNumber) throw new Error('Room number is required.');
            const cap = Number(roomPayload.capacity || roomPayload.sharingType || 1);
            const sharing = Number(roomPayload.sharingType || cap);
            const dup = await Room.findOne({
              hostelId,
              building: roomPayload.building || 'Main Block',
              roomNumber: roomPayload.roomNumber,
            }).lean();
            if (dup) {
              await SyncEvent.create({
                organizationId,
                hostelId,
                deviceId: device.deviceId,
                idempotencyKey: op.idempotencyKey,
                entityType: op.entityType,
                entityId: String(dup._id),
                operation: op.operation,
                status: 'CONFLICT',
                conflictReason: `Room ${roomPayload.roomNumber} already exists in ${roomPayload.building || 'Main Block'}. Cloud record preserved.`,
              });
              results.push({
                idempotencyKey: op.idempotencyKey,
                status: 'CONFLICT',
                message: `Room ${roomPayload.roomNumber} already exists in cloud.`,
              });
              continue;
            }
            const createdRoom = await runInTransaction(async (session) => {
              const room = new Room({
                organizationId,
                hostelId,
                building: roomPayload.building || 'Main Block',
                floor: Number(roomPayload.floor ?? 0),
                roomNumber: String(roomPayload.roomNumber),
                roomName: roomPayload.roomName || '',
                roomType: inferRoomTypeFromSharing(sharing),
                sharingType: sharing,
                capacity: cap,
                numberOfBeds: cap,
                monthlyRent: Number(roomPayload.monthlyRent ?? 6500),
                status: 'AVAILABLE',
              });
              await room.save({ session: session ?? undefined });
              const bedDocs = Array.from({ length: cap }, (_, idx) => {
                const suffix = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
                const code = `${room.roomNumber}-${suffix}`;
                return {
                  organizationId,
                  hostelId,
                  roomId: room._id,
                  bedCode: code,
                  bedNumber: code,
                  status: 'AVAILABLE' as const,
                };
              });
              await Bed.insertMany(bedDocs, { session: session ?? undefined });
              return room;
            });
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(createdRoom._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'BED') {
            const hasRoomPerm =
              req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('rooms:write');
            if (!hasRoomPerm) {
              throw new Error('Role does not have permission to create beds.');
            }
            const bedPayload = op.payload as {
              roomId?: string;
              bedNumber?: string;
              bedType?: string;
            };
            if (!bedPayload.roomId || !bedPayload.bedNumber) {
              throw new Error('roomId and bedNumber are required for bed sync.');
            }
            const room = await Room.findOne({ _id: bedPayload.roomId, hostelId }).lean();
            if (!room) throw new Error('Target room not found.');
            const activeCount = await Bed.countDocuments({
              hostelId,
              roomId: room._id,
              status: { $ne: 'INACTIVE' },
            });
            const dupBed = await Bed.findOne({
              hostelId,
              roomId: room._id,
              bedCode: bedPayload.bedNumber,
            }).lean();
            if (dupBed || activeCount >= room.capacity) {
              const reason = dupBed
                ? `Bed ${bedPayload.bedNumber} already exists in room ${room.roomNumber}.`
                : `Room ${room.roomNumber} capacity (${room.capacity}) reached.`;
              await SyncEvent.create({
                organizationId,
                hostelId,
                deviceId: device.deviceId,
                idempotencyKey: op.idempotencyKey,
                entityType: op.entityType,
                entityId: '',
                operation: op.operation,
                status: 'CONFLICT',
                conflictReason: reason,
              });
              results.push({ idempotencyKey: op.idempotencyKey, status: 'CONFLICT', message: reason });
              continue;
            }
            const createdBed = await Bed.create({
              organizationId,
              hostelId,
              roomId: room._id,
              bedCode: bedPayload.bedNumber,
              bedNumber: bedPayload.bedNumber,
              bedType: bedPayload.bedType || 'SINGLE',
              status: 'AVAILABLE',
            });
            await syncRoomOccupancyStatus(room._id, hostelId);
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(createdBed._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'BED_ALLOCATION') {
            const canAlloc =
              req.auth!.roleName === 'SUPER_ADMIN' ||
              req.auth!.permissions.includes('rooms:write') ||
              req.auth!.permissions.includes('allocations:write');
            if (!canAlloc) {
              throw new Error('Role does not have permission to allocate beds.');
            }
            const allocPayload = op.payload as {
              residentId?: string;
              bedId?: string;
              allocationDate?: string;
              monthlyRent?: number;
              depositAmount?: number;
              remarks?: string;
            };
            if (!allocPayload.residentId || !allocPayload.bedId) {
              throw new Error('Provisional allocation requires residentId and bedId.');
            }
            // Never silently overwrite cloud allocations: strictly validate bed & resident availability
            const syncOutcome = await runInTransaction(async (session) => {
              const resident = await Resident.findOne({
                _id: allocPayload.residentId,
                hostelId,
              }).session(session);
              if (!resident || resident.status !== 'ACTIVE') {
                return {
                  conflict: 'Resident is no longer active or was not found in cloud database.',
                };
              }
              const existingResAlloc = await Allocation.findOne({
                residentId: resident._id,
                isActive: true,
              }).session(session);
              if (existingResAlloc) {
                return {
                  conflict: `Resident ${resident.fullName} already has a confirmed cloud bed allocation. Newer cloud allocation preserved.`,
                };
              }
              const bed = await Bed.findOne({ _id: allocPayload.bedId, hostelId }).session(session);
              if (!bed) {
                return { conflict: 'Selected bed no longer exists in cloud database.' };
              }
              if (!['AVAILABLE', 'VACANT'].includes(bed.status)) {
                return {
                  conflict: `Bed ${bed.bedCode} is no longer available (cloud status: ${bed.status}). Newer cloud state preserved.`,
                };
              }
              const claimed = await Bed.findOneAndUpdate(
                { _id: bed._id, hostelId, status: { $in: [...AVAILABLE_BED_STATUSES] } },
                {
                  $set: {
                    status: 'OCCUPIED',
                    currentResidentId: resident._id,
                    allocationDate: allocPayload.allocationDate
                      ? new Date(allocPayload.allocationDate)
                      : new Date(),
                  },
                },
                { new: true, session: session ?? undefined }
              );
              if (!claimed) {
                return { conflict: `Bed ${bed.bedCode} was claimed concurrently by another session.` };
              }
              const allocation = new Allocation({
                organizationId,
                hostelId,
                residentId: resident._id,
                roomId: bed.roomId,
                bedId: bed._id,
                allocatedAt: allocPayload.allocationDate
                  ? new Date(allocPayload.allocationDate)
                  : new Date(),
                allocationDate: allocPayload.allocationDate
                  ? new Date(allocPayload.allocationDate)
                  : new Date(),
                monthlyRent: Number(allocPayload.monthlyRent ?? resident.monthlyRent),
                depositAmount: Number(allocPayload.depositAmount ?? resident.securityDeposit ?? 0),
                allocationStatus: 'ACTIVE',
                isActive: true,
                remarks: `${allocPayload.remarks ? `${allocPayload.remarks} · ` : ''}Synced from offline provisional request`,
                allocatedBy: req.auth!.userId,
                createdBy: req.auth!.userId,
              });
              await allocation.save({ session: session ?? undefined });
              resident.roomId = bed.roomId;
              resident.bedId = bed._id;
              resident.version += 1;
              await resident.save({ session: session ?? undefined });
              await syncRoomOccupancyStatus(bed.roomId, hostelId, session);
              await recordAuditLog({
                organizationId,
                hostelId,
                actorId: req.auth!.userId,
                actorRole: req.auth!.roleName,
                action: 'SYNC_CONFIRM_PROVISIONAL_ALLOCATION',
                entityType: 'Allocation',
                entityId: String(allocation._id),
                deviceId: device.deviceId,
                details: { residentId: String(resident._id), bedCode: bed.bedCode },
                ipAddress: req.ip || '',
                session,
              });
              return { allocation };
            });

            if ('conflict' in syncOutcome && syncOutcome.conflict) {
              await SyncEvent.create({
                organizationId,
                hostelId,
                deviceId: device.deviceId,
                idempotencyKey: op.idempotencyKey,
                entityType: op.entityType,
                entityId: String(allocPayload.bedId),
                operation: op.operation,
                status: 'CONFLICT',
                conflictReason: syncOutcome.conflict,
              });
              results.push({
                idempotencyKey: op.idempotencyKey,
                status: 'CONFLICT',
                message: syncOutcome.conflict,
              });
              continue;
            }

            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(syncOutcome.allocation._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'RESIDENT' || op.entityType === 'ADMISSION') {
            const canWriteRes =
              req.auth!.roleName === 'SUPER_ADMIN' ||
              req.auth!.permissions.includes('residents:write') ||
              req.auth!.permissions.includes('admissions:write');
            if (!canWriteRes) {
              throw new Error('Role does not have permission to register residents or admissions.');
            }
            const resPayload = op.payload as {
              fullName?: string;
              mobile?: string;
              emergencyContact?: string;
              monthlyRent?: number;
              securityDeposit?: number;
              bedId?: string;
            };
            if (!resPayload.fullName || !resPayload.mobile || !resPayload.emergencyContact) {
              throw new Error('Offline resident/admission requires fullName, mobile, and emergencyContact.');
            }
            const dupMobile = await Resident.findOne({
              hostelId,
              mobile: resPayload.mobile,
              status: { $ne: 'VACATED' },
            }).lean();
            if (dupMobile) {
              const reason = `Active resident with mobile ${resPayload.mobile} already exists on cloud (${dupMobile.residentCode}).`;
              await SyncEvent.create({
                organizationId,
                hostelId,
                deviceId: device.deviceId,
                idempotencyKey: op.idempotencyKey,
                entityType: op.entityType,
                entityId: String(dupMobile._id),
                operation: op.operation,
                status: 'CONFLICT',
                conflictReason: reason,
              });
              results.push({ idempotencyKey: op.idempotencyKey, status: 'CONFLICT', message: reason });
              continue;
            }
            if (resPayload.bedId) {
              const cloudBed = await Bed.findOne({ _id: resPayload.bedId, hostelId }).lean();
              if (!cloudBed || !['AVAILABLE', 'VACANT'].includes(cloudBed.status)) {
                const reason = `Requested bed is no longer available on cloud (status: ${cloudBed?.status || 'NOT_FOUND'}). Newer cloud state preserved.`;
                await SyncEvent.create({
                  organizationId,
                  hostelId,
                  deviceId: device.deviceId,
                  idempotencyKey: op.idempotencyKey,
                  entityType: op.entityType,
                  entityId: String(resPayload.bedId),
                  operation: op.operation,
                  status: 'CONFLICT',
                  conflictReason: reason,
                });
                results.push({ idempotencyKey: op.idempotencyKey, status: 'CONFLICT', message: reason });
                continue;
              }
            }
            const count = await Resident.countDocuments({ hostelId });
            const createdResident = await Resident.create({
              organizationId,
              hostelId,
              residentCode: `SSBH-${String(count + 1).padStart(4, '0')}`,
              fullName: resPayload.fullName,
              mobile: resPayload.mobile,
              emergencyContact: resPayload.emergencyContact,
              monthlyRent: Number(resPayload.monthlyRent ?? 6500),
              securityDeposit: Number(resPayload.securityDeposit ?? 0),
              status: 'ACTIVE',
            });
            if (typeof resPayload.email === 'string' && resPayload.email.trim()) {
              const portalUrl = `${process.env.APP_URL || 'http://localhost:3000'}/login`;
              await sendEmail({
                to: resPayload.email.trim(),
                subject: 'Welcome to Sri Srinivasa Boys Hostel — Your Admission & Login Details',
                html: `<p>Hello <strong>${resPayload.fullName}</strong>,</p>
                  <p>Your resident profile has been created by the hostel administration.</p>
                  <p><strong>Resident Code:</strong> ${createdResident.residentCode}<br/>
                  <strong>Registered Email:</strong> ${resPayload.email.trim()}<br/>
                  <strong>Monthly Rent:</strong> ₹${createdResident.monthlyRent}<br/>
                  <strong>Portal Login:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
                  <p>Use your registered email with <strong>Email OTP</strong> on the login page to access your resident dashboard.</p>`,
              }).catch(() => undefined);
            }
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(createdResident._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'EXPENSE') {
            const canExp =
              req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('expenses:write');
            if (!canExp) {
              throw new Error('Role does not have permission to record expenses.');
            }
            const expSchema = z.object({
              category: z.enum([
                'GROCERIES',
                'ELECTRICITY',
                'WATER',
                'MAINTENANCE',
                'SALARY',
                'INTERNET',
                'RENT',
                'OTHER',
              ]),
              description: z.string().trim().min(2).max(300),
              amount: z.number().min(1),
              expenseDate: z.string().optional(),
              paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('UPI'),
              vendorName: z.string().max(120).optional(),
              receiptRef: z.string().max(120).optional(),
            });
            const parsedExp = expSchema.safeParse(op.payload);
            if (!parsedExp.success) throw new Error('Invalid offline expense payload.');
            const createdExp = await Expense.create({
              organizationId,
              hostelId,
              category: parsedExp.data.category,
              description: parsedExp.data.description,
              amount: parsedExp.data.amount,
              expenseDate: parsedExp.data.expenseDate
                ? new Date(parsedExp.data.expenseDate)
                : new Date(),
              paymentMode: parsedExp.data.paymentMode,
              vendorName: parsedExp.data.vendorName ?? '',
              receiptRef: parsedExp.data.receiptRef ?? '',
              recordedBy: req.auth!.userId,
            });
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(createdExp._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else if (op.entityType === 'ATTENDANCE') {
            const canAtt =
              req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('attendance:write');
            if (!canAtt) {
              throw new Error('Role does not have permission to mark staff attendance.');
            }
            const parsedAtt = MarkAttendanceSchema.safeParse(op.payload);
            if (!parsedAtt.success) throw new Error('Invalid offline attendance payload.');
            const staffDoc = await Staff.findOne({ _id: parsedAtt.data.staffId, hostelId }).lean();
            if (!staffDoc) throw new Error('Target staff member not found in this hostel.');

            const existingAtt = await Attendance.findOne({
              hostelId,
              staffId: parsedAtt.data.staffId,
              date: parsedAtt.data.date,
            }).lean();
            if (existingAtt && op.operation === 'CREATE') {
              const reason = `Attendance for ${staffDoc.fullName} on ${parsedAtt.data.date} already exists in cloud (${existingAtt.status}). Newer cloud state preserved.`;
              await SyncEvent.create({
                organizationId,
                hostelId,
                deviceId: device.deviceId,
                idempotencyKey: op.idempotencyKey,
                entityType: op.entityType,
                entityId: String(existingAtt._id),
                operation: op.operation,
                status: 'CONFLICT',
                conflictReason: reason,
              });
              results.push({ idempotencyKey: op.idempotencyKey, status: 'CONFLICT', message: reason });
              continue;
            }
            const attRecord = await Attendance.findOneAndUpdate(
              { hostelId, staffId: parsedAtt.data.staffId, date: parsedAtt.data.date },
              {
                $set: {
                  organizationId,
                  hostelId,
                  status: parsedAtt.data.status,
                  checkInTime: parsedAtt.data.checkInTime ?? '',
                  checkOutTime: parsedAtt.data.checkOutTime ?? '',
                  markedBy: req.auth!.userId,
                },
              },
              { upsert: true, new: true }
            );
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
              idempotencyKey: op.idempotencyKey,
              entityType: op.entityType,
              entityId: String(attRecord._id),
              operation: op.operation,
              status: 'APPLIED',
            });
            results.push({ idempotencyKey: op.idempotencyKey, status: 'APPLIED' });
          } else {
            await SyncEvent.create({
              organizationId,
              hostelId,
              deviceId: device.deviceId,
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
            deviceId: device.deviceId,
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
