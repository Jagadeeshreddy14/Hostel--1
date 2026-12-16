import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Allocation,
  Bed,
  Building,
  Facility,
  Floor,
  Hostel,
  HostelPolicy,
  PaymentSettings,
  POLICY_CATEGORIES,
  RentPlan,
  Room,
  User,
} from '../models/index.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requirePermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import {
  DEFAULT_WEBSITE_CONFIG,
  UpdateWebsiteConfigSchema,
  mergeWebsiteConfig,
  type WebsiteConfig,
} from '../constants/websiteDefaults.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const DEFAULT_FACILITIES = [
  { name: 'Wi-Fi', category: 'UTILITY', icon: 'Wifi', description: 'High-speed dual-band hostel Wi-Fi across all floors' },
  { name: 'CCTV', category: 'SECURITY', icon: 'Camera', description: '24/7 CCTV surveillance in corridors, entrance, and common areas' },
  { name: 'Drinking water', category: 'UTILITY', icon: 'Droplets', description: 'RO + UV purified cold and normal drinking water dispensers' },
  { name: 'Hot water', category: 'UTILITY', icon: 'Flame', description: 'Solar & geyser hot water supply in washrooms' },
  { name: 'Washing machine', category: 'AMENITY', icon: 'Shirt', description: 'Automatic washing machines for resident laundry' },
  { name: 'Parking', category: 'AMENITY', icon: 'Car', description: 'Covered two-wheeler and bicycle parking bay' },
  { name: 'Power backup', category: 'UTILITY', icon: 'Zap', description: 'Uninterrupted inverter/DG backup for rooms and Wi-Fi' },
  { name: 'Study room', category: 'AMENITY', icon: 'BookOpen', description: 'Quiet dedicated reading & study hall with charging points' },
  { name: 'Gym', category: 'RECREATION', icon: 'Dumbbell', description: 'On-campus resident fitness equipment area' },
  { name: 'Common area', category: 'RECREATION', icon: 'Sofa', description: 'Shared lounge with seating and television' },
  { name: 'Lift', category: 'UTILITY', icon: 'ArrowUpDown', description: 'Passenger elevator access across hostel floors' },
  { name: 'Housekeeping', category: 'HOUSEKEEPING', icon: 'Sparkles', description: 'Daily room & washroom sanitation and housekeeping service' },
] as const;

function slugifyHostel(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function maskBankAccountNumber(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

const CreateHostelSchema = z.object({
  name: z.string().trim().min(2).max(140),
  code: z.string().trim().min(2).max(40).optional(),
  type: z.enum(['BOYS', 'GIRLS', 'CO_LIVING']).default('BOYS'),
  location: z.string().trim().min(2).max(200),
  capacity: z.number().int().min(1).max(5000).default(150),
  ownerName: z.string().trim().max(120).optional(),
  logo: z.string().max(1_500_000).optional(),
  coverImage: z.string().max(2_000_000).optional(),
  contactDetails: z
    .object({
      contactNumber: z.string().trim().max(20).optional(),
      alternateContactNumber: z.string().trim().max(20).optional(),
      email: z.string().trim().email().or(z.literal('')).optional(),
    })
    .optional(),
  address: z
    .object({
      fullAddress: z.string().trim().max(300).optional(),
      area: z.string().trim().max(100).optional(),
      city: z.string().trim().max(100).optional(),
      state: z.string().trim().max(100).optional(),
      pinCode: z.string().trim().max(12).optional(),
      googleMapsLocation: z.string().trim().max(500).optional(),
      website: z.string().trim().max(200).optional(),
    })
    .optional(),
  businessDetails: z
    .object({
      registeredBusinessName: z.string().trim().max(160).optional(),
      gstin: z.string().trim().max(20).optional(),
      businessRegistrationNumber: z.string().trim().max(60).optional(),
    })
    .optional(),
});

const UpdateHostelSchema = CreateHostelSchema.partial().extend({
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  operatingSettings: z
    .object({
      receptionHours: z.string().trim().max(80).optional(),
      staffOperatingHours: z.string().trim().max(80).optional(),
      visitorTimings: z.string().trim().max(80).optional(),
      emergencyContacts: z
        .array(
          z.object({
            label: z.string().trim().min(1).max(80),
            phone: z.string().trim().min(6).max(20),
          })
        )
        .max(10)
        .optional(),
      notificationPreferences: z
        .object({
          rentReminders: z.boolean().optional(),
          paymentAlerts: z.boolean().optional(),
          maintenanceAlerts: z.boolean().optional(),
          visitorAlerts: z.boolean().optional(),
        })
        .optional(),
      rentReminderSettings: z
        .object({
          enabled: z.boolean().optional(),
          daysBeforeDue: z.number().int().min(0).max(15).optional(),
          repeatIntervalDays: z.number().int().min(1).max(15).optional(),
        })
        .optional(),
      currency: z.string().trim().min(3).max(8).optional(),
      dateFormat: z.string().trim().min(6).max(20).optional(),
      timezone: z.string().trim().min(3).max(60).optional(),
    })
    .optional(),
});

const CreateBuildingSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(1).max(32),
  description: z.string().trim().max(500).optional(),
  totalFloors: z.number().int().min(1).max(50),
  photographs: z.array(z.string().max(1_500_000)).max(8).optional(),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'ARCHIVED']).default('ACTIVE'),
});

const UpdateBuildingSchema = CreateBuildingSchema.partial();

const CreateFloorSchema = z.object({
  buildingId: z.string().min(1),
  floorNumber: z.number().int().min(-5).max(50),
  floorName: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300).optional(),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'ARCHIVED']).default('ACTIVE'),
});

const UpdateFloorSchema = CreateFloorSchema.omit({ buildingId: true }).partial();

const CreateFacilitySchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.enum(['UTILITY', 'SECURITY', 'AMENITY', 'RECREATION', 'HOUSEKEEPING', 'CUSTOM']).default('AMENITY'),
  description: z.string().trim().max(400).optional(),
  icon: z.string().trim().max(60).optional(),
  image: z.string().max(1_500_000).optional(),
  isCustom: z.boolean().default(true),
  status: z.enum(['AVAILABLE', 'MAINTENANCE', 'UNAVAILABLE']).default('AVAILABLE'),
});

const UpdateFacilitySchema = CreateFacilitySchema.partial();

const CreateRentPlanSchema = z.object({
  roomTypeLabel: z.string().trim().min(1).max(80).default('Standard'),
  sharingType: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0).default(0),
  admissionFee: z.number().min(0).default(0),
  latePaymentFee: z.number().min(0).default(0),
  rentDueDay: z.number().int().min(1).max(28).default(5),
  gracePeriodDays: z.number().int().min(0).max(30).default(5),
  prorationPolicy: z.enum(['DAILY_PRORATED', 'HALF_MONTH', 'FULL_MONTH']).default('DAILY_PRORATED'),
  refundPolicy: z.string().trim().max(400).optional(),
  effectiveFrom: z.string().optional(),
});

const UpdateRentPlanSchema = CreateRentPlanSchema.partial().extend({
  status: z.enum(['ACTIVE', 'HISTORICAL']).optional(),
});

const UpdatePaymentSettingsSchema = z.object({
  upiId: z.string().trim().max(120).optional(),
  accountHolder: z.string().trim().max(140).optional(),
  bankDetails: z
    .object({
      bankName: z.string().trim().max(120).optional(),
      accountNumber: z.string().trim().max(40).optional(),
      ifsc: z.string().trim().max(20).optional(),
      branch: z.string().trim().max(120).optional(),
    })
    .optional(),
  qrImage: z.string().max(1_500_000).optional(),
  acceptedPaymentMethods: z.array(z.enum(['UPI', 'BANK_TRANSFER', 'CASH', 'CARD'])).min(1).optional(),
  paymentInstructions: z.string().trim().max(800).optional(),
});

const CreatePolicySchema = z.object({
  category: z.enum(POLICY_CATEGORIES),
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(5).max(4000),
  noticePeriodDays: z.number().int().min(0).max(180).default(30),
  effectiveDate: z.string().optional(),
  status: z.enum(['PUBLISHED', 'DRAFT']).default('PUBLISHED'),
});

const UpdatePolicySchema = CreatePolicySchema.partial().extend({
  status: z.enum(['PUBLISHED', 'DRAFT', 'ARCHIVED']).optional(),
});

function canAccessHostelId(req: AuthenticatedRequest, targetHostelId: string): boolean {
  if (req.auth!.roleName === 'SUPER_ADMIN') return true;
  if (req.auth!.roleName === 'HOSTEL_OWNER' && req.auth!.hostelIds.includes(targetHostelId)) {
    return true;
  }
  return req.scopedHostelId === targetHostelId;
}

// --- HOSTEL PROFILE & MULTI-HOSTEL ENDPOINTS ---
router.get('/hostels', async (req: AuthenticatedRequest, res) => {
  try {
    const filter: Record<string, unknown> = {
      organizationId: req.auth!.organizationId,
    };
    if (req.auth!.roleName === 'HOSTEL_OWNER') {
      filter._id = { $in: req.auth!.hostelIds };
    } else if (req.auth!.roleName !== 'SUPER_ADMIN') {
      filter._id = req.scopedHostelId;
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }

    const items = await Hostel.find(filter).sort({ createdAt: 1 }).lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch hostels.' });
  }
});

router.post(
  '/hostels',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER'),
  requirePermissions('hostel:configure'),
  validateBody(CreateHostelSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateHostelSchema>;
      const code = (
        payload.code ||
        `${slugifyHostel(payload.name).slice(0, 8)}-${crypto.randomBytes(2).toString('hex')}`
      ).toUpperCase();

      const created = await Hostel.create({
        organizationId: req.auth!.organizationId,
        code,
        slug: slugifyHostel(payload.name) || code.toLowerCase(),
        name: payload.name,
        type: payload.type,
        location: payload.location,
        capacity: payload.capacity,
        ownerName: payload.ownerName ?? '',
        logo: payload.logo ?? '',
        coverImage: payload.coverImage ?? '',
        contactDetails: payload.contactDetails ?? {},
        contactMobile: payload.contactDetails?.contactNumber ?? '',
        address: payload.address ?? {},
        businessDetails: payload.businessDetails ?? {},
        status: 'ACTIVE',
      });

      if (req.auth!.roleName === 'HOSTEL_OWNER') {
        await User.updateOne(
          { _id: req.auth!.userId },
          { $addToSet: { hostelIds: created._id } }
        );
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: String(created._id),
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_HOSTEL',
        entityType: 'Hostel',
        entityId: String(created._id),
        deviceId: req.auth!.deviceId,
        details: { name: created.name, code: created.code },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ hostel: created });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      res.status(code === 11000 ? 409 : 400).json({
        error: code === 11000 ? 'A hostel with this code already exists in your organization.' : error instanceof Error ? error.message : 'Hostel creation failed.',
      });
    }
  }
);

router.get('/hostels/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid hostel ID.' });
      return;
    }
    if (!canAccessHostelId(req, id)) {
      res.status(403).json({ error: 'Forbidden: Cross-hostel profile access denied.' });
      return;
    }
    const hostel = await Hostel.findOne({ _id: id, organizationId: req.auth!.organizationId }).lean();
    if (!hostel) {
      res.status(404).json({ error: 'Hostel not found.' });
      return;
    }
    res.json({ hostel });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load hostel profile.' });
  }
});

router.patch(
  '/hostels/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdateHostelSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid hostel ID.' });
        return;
      }
      if (!canAccessHostelId(req, id)) {
        res.status(403).json({ error: 'Forbidden: Cross-hostel modification denied.' });
        return;
      }

      const existing = await Hostel.findOne({ _id: id, organizationId: req.auth!.organizationId });
      if (!existing) {
        res.status(404).json({ error: 'Hostel not found.' });
        return;
      }

      const payload = req.body as z.infer<typeof UpdateHostelSchema>;
      if (payload.name !== undefined) {
        existing.name = payload.name;
        existing.slug = slugifyHostel(payload.name);
      }
      if (payload.type !== undefined) existing.type = payload.type;
      if (payload.location !== undefined) existing.location = payload.location;
      if (payload.capacity !== undefined) existing.capacity = payload.capacity;
      if (payload.logo !== undefined) existing.logo = payload.logo;
      if (payload.coverImage !== undefined) existing.coverImage = payload.coverImage;
      if (payload.ownerName !== undefined) existing.ownerName = payload.ownerName;
      if (payload.status !== undefined) {
        existing.status = payload.status;
        existing.isActive = payload.status === 'ACTIVE';
      }
      const plain = existing.toObject();
      if (payload.contactDetails) {
        existing.set('contactDetails', {
          ...(plain.contactDetails || {}),
          ...payload.contactDetails,
        });
        if (payload.contactDetails.contactNumber !== undefined) {
          existing.contactMobile = payload.contactDetails.contactNumber;
        }
      }
      if (payload.address) {
        existing.set('address', {
          ...(plain.address || {}),
          ...payload.address,
        });
        if (!payload.location && (payload.address.area || payload.address.city)) {
          existing.location = [
            payload.address.area || plain.address?.area,
            payload.address.city || plain.address?.city,
          ]
            .filter(Boolean)
            .join(', ');
        }
      }
      if (payload.businessDetails) {
        existing.set('businessDetails', {
          ...(plain.businessDetails || {}),
          ...payload.businessDetails,
        });
      }
      if (payload.operatingSettings) {
        const currentOp = plain.operatingSettings || {};
        existing.set('operatingSettings', {
          ...currentOp,
          ...payload.operatingSettings,
          notificationPreferences: {
            ...(currentOp.notificationPreferences || {}),
            ...(payload.operatingSettings.notificationPreferences || {}),
          },
          rentReminderSettings: {
            ...(currentOp.rentReminderSettings || {}),
            ...(payload.operatingSettings.rentReminderSettings || {}),
          },
        });
      }

      await existing.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: String(existing._id),
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_HOSTEL_PROFILE',
        entityType: 'Hostel',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        details: { updatedSections: Object.keys(payload) },
        ipAddress: req.ip || '',
      });

      res.json({ hostel: existing });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Hostel update failed.' });
    }
  }
);

// --- BUILDING MANAGEMENT ---
router.get('/buildings', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot access building administration.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim();

    const filter: Record<string, unknown> = { hostelId };
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }

    const [buildings, floors, rooms] = await Promise.all([
      Building.find(filter).sort({ createdAt: 1 }).lean(),
      Floor.find({ hostelId }).select('buildingId status').lean(),
      Room.find({ hostelId }).select('_id building buildingId').lean(),
    ]);

    const roomIds = rooms.map((r) => r._id);
    const activeAllocations =
      roomIds.length > 0
        ? await Allocation.find({ hostelId, roomId: { $in: roomIds }, isActive: true })
            .select('roomId')
            .lean()
        : [];

    const activeRoomIds = new Set(activeAllocations.map((a) => String(a.roomId)));

    const enriched = buildings.map((b) => {
      const bFloors = floors.filter((f) => String(f.buildingId) === String(b._id));
      const bRooms = rooms.filter(
        (r) =>
          (r.buildingId && String(r.buildingId) === String(b._id)) ||
          r.building === b.name ||
          r.building === b.code
      );
      const activeAllocationsCount = bRooms.filter((r) => activeRoomIds.has(String(r._id))).length;
      return {
        ...b,
        configuredFloorsCount: bFloors.length,
        roomCount: bRooms.length,
        activeAllocationsCount,
      };
    });

    res.json({ items: enriched });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load buildings.' });
  }
});

router.post(
  '/buildings',
  requirePermissions('hostel:configure'),
  validateBody(CreateBuildingSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateBuildingSchema>;
      const building = await Building.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        ...payload,
        code: payload.code.toUpperCase(),
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_BUILDING',
        entityType: 'Building',
        entityId: String(building._id),
        deviceId: req.auth!.deviceId,
        details: { name: building.name, code: building.code, totalFloors: building.totalFloors },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ building });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      res.status(code === 11000 ? 409 : 400).json({
        error: code === 11000 ? 'Building code already exists in this hostel.' : error instanceof Error ? error.message : 'Building creation failed.',
      });
    }
  }
);

router.patch(
  '/buildings/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdateBuildingSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid building ID.' });
        return;
      }

      const existing = await Building.findOne({ _id: id, hostelId: req.scopedHostelId });
      if (!existing) {
        res.status(404).json({ error: 'Building not found in this hostel.' });
        return;
      }

      const payload = req.body as z.infer<typeof UpdateBuildingSchema>;

      // Prevent archiving/removing a building that currently holds active room allocations
      if (payload.status === 'ARCHIVED' && existing.status !== 'ARCHIVED') {
        const roomsInBuilding = await Room.find({
          hostelId: req.scopedHostelId,
          building: { $in: [existing.name, existing.code] },
        })
          .select('_id')
          .lean();
        if (roomsInBuilding.length > 0) {
          const activeAllocCount = await Allocation.countDocuments({
            hostelId: req.scopedHostelId,
            roomId: { $in: roomsInBuilding.map((r) => r._id) },
            isActive: true,
          });
          if (activeAllocCount > 0) {
            res.status(409).json({
              error: `Cannot archive building "${existing.name}": ${activeAllocCount} active bed allocation(s) exist. Transfer or vacate residents first.`,
            });
            return;
          }
        }
      }

      if (payload.name !== undefined) existing.name = payload.name;
      if (payload.code !== undefined) existing.code = payload.code.toUpperCase();
      if (payload.description !== undefined) existing.description = payload.description;
      if (payload.totalFloors !== undefined) existing.totalFloors = payload.totalFloors;
      if (payload.photographs !== undefined) existing.photographs = payload.photographs;
      if (payload.status !== undefined) existing.status = payload.status;

      await existing.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: payload.status === 'ARCHIVED' ? 'ARCHIVE_BUILDING' : 'UPDATE_BUILDING',
        entityType: 'Building',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        details: { name: existing.name, status: existing.status },
        ipAddress: req.ip || '',
      });

      res.json({ building: existing });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Building update failed.' });
    }
  }
);

router.delete(
  '/buildings/:id',
  requirePermissions('hostel:configure'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid building ID.' });
        return;
      }

      const existing = await Building.findOne({ _id: id, hostelId: req.scopedHostelId });
      if (!existing) {
        res.status(404).json({ error: 'Building not found in this hostel.' });
        return;
      }

      const roomsInBuilding = await Room.find({
        hostelId: req.scopedHostelId,
        building: { $in: [existing.name, existing.code] },
      })
        .select('_id')
        .lean();

      if (roomsInBuilding.length > 0) {
        const activeAllocCount = await Allocation.countDocuments({
          hostelId: req.scopedHostelId,
          roomId: { $in: roomsInBuilding.map((r) => r._id) },
          isActive: true,
        });
        if (activeAllocCount > 0) {
          res.status(409).json({
            error: `Cannot delete or archive building "${existing.name}": ${activeAllocCount} active resident allocation(s) exist.`,
          });
          return;
        }
      }

      existing.status = 'ARCHIVED';
      await existing.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'ARCHIVE_BUILDING',
        entityType: 'Building',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        ipAddress: req.ip || '',
      });

      res.json({ ok: true, building: existing });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to archive building.' });
    }
  }
);

// --- FLOOR MANAGEMENT ---
router.get('/floors', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot access floor administration.' });
      return;
    }
    const hostelId = req.scopedHostelId!;
    const filter: Record<string, unknown> = { hostelId };
    if (typeof req.query.buildingId === 'string' && req.query.buildingId) {
      filter.buildingId = req.query.buildingId;
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }

    const [floors, rooms, beds] = await Promise.all([
      Floor.find(filter)
        .populate('buildingId', 'name code status')
        .sort({ floorNumber: 1 })
        .lean(),
      Room.find({ hostelId }).select('_id building buildingId floor floorId').lean(),
      Bed.find({ hostelId }).select('roomId status').lean(),
    ]);

    const enriched = floors.map((f) => {
      const bObj = f.buildingId as { _id?: unknown; name?: string; code?: string } | null;
      const floorRooms = rooms.filter(
        (r) =>
          (r.floorId && String(r.floorId) === String(f._id)) ||
          (r.floor === f.floorNumber &&
            (!bObj?.name || r.building === bObj.name || r.building === bObj.code || String(r.buildingId) === String(bObj?._id)))
      );
      const roomIdSet = new Set(floorRooms.map((r) => String(r._id)));
      const floorBeds = beds.filter((b) => roomIdSet.has(String(b.roomId)));
      const occupiedBeds = floorBeds.filter((b) => b.status === 'OCCUPIED').length;
      return {
        ...f,
        roomCount: floorRooms.length,
        occupancySummary: {
          totalBeds: floorBeds.length,
          occupiedBeds,
          vacantBeds: floorBeds.filter((b) => b.status === 'AVAILABLE' || b.status === 'VACANT').length,
        },
      };
    });

    res.json({ items: enriched });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load floors.' });
  }
});

router.post(
  '/floors',
  requirePermissions('hostel:configure'),
  validateBody(CreateFloorSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateFloorSchema>;
      if (!mongoose.Types.ObjectId.isValid(payload.buildingId)) {
        res.status(400).json({ error: 'Invalid building selection.' });
        return;
      }

      const building = await Building.findOne({
        _id: payload.buildingId,
        hostelId: req.scopedHostelId,
      });
      if (!building) {
        res.status(404).json({ error: 'Selected building not found in this hostel.' });
        return;
      }

      const floor = await Floor.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        buildingId: building._id,
        floorNumber: payload.floorNumber,
        floorName: payload.floorName,
        description: payload.description ?? '',
        status: payload.status,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_FLOOR',
        entityType: 'Floor',
        entityId: String(floor._id),
        deviceId: req.auth!.deviceId,
        details: { building: building.name, floorNumber: floor.floorNumber, floorName: floor.floorName },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ floor });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      res.status(code === 11000 ? 409 : 400).json({
        error: code === 11000 ? 'This floor number already exists in the selected building.' : error instanceof Error ? error.message : 'Floor creation failed.',
      });
    }
  }
);

router.patch(
  '/floors/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdateFloorSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid floor ID.' });
        return;
      }

      const updated = await Floor.findOneAndUpdate(
        { _id: id, hostelId: req.scopedHostelId },
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Floor not found in this hostel.' });
        return;
      }

      res.json({ floor: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Floor update failed.' });
    }
  }
);

// --- HOSTEL FACILITIES ---
router.get('/facilities', async (req: AuthenticatedRequest, res) => {
  try {
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? '').trim();
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }
    const items = await Facility.find(filter).sort({ isCustom: 1, name: 1 }).lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load facilities.' });
  }
});

router.post(
  '/facilities/seed-defaults',
  requirePermissions('hostel:configure'),
  async (req: AuthenticatedRequest, res) => {
    try {
      let inserted = 0;
      for (const f of DEFAULT_FACILITIES) {
        const result = await Facility.updateOne(
          { hostelId: req.scopedHostelId, name: f.name },
          {
            $setOnInsert: {
              organizationId: req.auth!.organizationId,
              hostelId: req.scopedHostelId!,
              name: f.name,
              category: f.category,
              icon: f.icon,
              description: f.description,
              isCustom: false,
              status: 'AVAILABLE',
            },
          },
          { upsert: true }
        );
        if (result.upsertedCount > 0) inserted += 1;
      }
      res.status(201).json({ ok: true, inserted });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to seed standard facilities.' });
    }
  }
);

router.post(
  '/facilities',
  requirePermissions('hostel:configure'),
  validateBody(CreateFacilitySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateFacilitySchema>;
      const facility = await Facility.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        ...payload,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_FACILITY',
        entityType: 'Facility',
        entityId: String(facility._id),
        deviceId: req.auth!.deviceId,
        details: { name: facility.name, isCustom: facility.isCustom },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ facility });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      res.status(code === 11000 ? 409 : 400).json({
        error: code === 11000 ? 'A facility with this name already exists.' : error instanceof Error ? error.message : 'Facility creation failed.',
      });
    }
  }
);

router.patch(
  '/facilities/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdateFacilitySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid facility ID.' });
        return;
      }
      const updated = await Facility.findOneAndUpdate(
        { _id: id, hostelId: req.scopedHostelId },
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Facility not found in this hostel.' });
        return;
      }
      res.json({ facility: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Facility update failed.' });
    }
  }
);

// --- RENT PLANS & HISTORICAL PRICING ---
router.get('/rent-plans', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot access hostel rent plan configuration.' });
      return;
    }
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.sharingType) {
      const sharing = Number(req.query.sharingType);
      if ([1, 2, 3, 4].includes(sharing)) filter.sharingType = sharing;
    }
    const items = await RentPlan.find(filter)
      .sort({ status: 1, sharingType: 1, version: -1 })
      .lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load rent plans.' });
  }
});

router.post(
  '/rent-plans',
  requirePermissions('hostel:configure'),
  validateBody(CreateRentPlanSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateRentPlanSchema>;
      const now = new Date();
      const effectiveFrom = payload.effectiveFrom ? new Date(payload.effectiveFrom) : now;

      // Preserve any existing active plan for same sharingType & roomTypeLabel as HISTORICAL
      const existingActive = await RentPlan.findOne({
        hostelId: req.scopedHostelId,
        sharingType: payload.sharingType,
        roomTypeLabel: payload.roomTypeLabel,
        status: 'ACTIVE',
      }).sort({ version: -1 });

      let nextVersion = 1;
      if (existingActive) {
        nextVersion = (existingActive.version || 1) + 1;
        existingActive.status = 'HISTORICAL';
        existingActive.effectiveUntil = now;
        await existingActive.save();
      }

      const plan = await RentPlan.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        ...payload,
        effectiveFrom,
        effectiveUntil: null,
        version: nextVersion,
        status: 'ACTIVE',
        createdBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_RENT_PLAN',
        entityType: 'RentPlan',
        entityId: String(plan._id),
        deviceId: req.auth!.deviceId,
        details: {
          sharingType: plan.sharingType,
          roomTypeLabel: plan.roomTypeLabel,
          monthlyRent: plan.monthlyRent,
          version: plan.version,
        },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ plan });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create rent plan.' });
    }
  }
);

router.patch(
  '/rent-plans/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdateRentPlanSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid rent plan ID.' });
        return;
      }

      const existing = await RentPlan.findOne({ _id: id, hostelId: req.scopedHostelId });
      if (!existing) {
        res.status(404).json({ error: 'Rent plan not found in this hostel.' });
        return;
      }

      const payload = req.body as z.infer<typeof UpdateRentPlanSchema>;
      const now = new Date();

      if (payload.status === 'HISTORICAL') {
        existing.status = 'HISTORICAL';
        existing.effectiveUntil = now;
        await existing.save();
        res.json({ plan: existing, archived: true });
        return;
      }

      // Preserve historical pricing: archive current record and create a new active revision without modifying past invoices
      existing.status = 'HISTORICAL';
      existing.effectiveUntil = now;
      await existing.save();

      const nextPlan = await RentPlan.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        roomTypeLabel: payload.roomTypeLabel ?? existing.roomTypeLabel,
        sharingType: payload.sharingType ?? existing.sharingType,
        monthlyRent: payload.monthlyRent ?? existing.monthlyRent,
        securityDeposit: payload.securityDeposit ?? existing.securityDeposit,
        admissionFee: payload.admissionFee ?? existing.admissionFee,
        latePaymentFee: payload.latePaymentFee ?? existing.latePaymentFee,
        rentDueDay: payload.rentDueDay ?? existing.rentDueDay,
        gracePeriodDays: payload.gracePeriodDays ?? existing.gracePeriodDays,
        prorationPolicy: payload.prorationPolicy ?? existing.prorationPolicy,
        refundPolicy: payload.refundPolicy ?? existing.refundPolicy,
        effectiveFrom: payload.effectiveFrom ? new Date(payload.effectiveFrom) : now,
        effectiveUntil: null,
        version: (existing.version || 1) + 1,
        status: 'ACTIVE',
        createdBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'REVISE_RENT_PLAN',
        entityType: 'RentPlan',
        entityId: String(nextPlan._id),
        deviceId: req.auth!.deviceId,
        details: {
          previousPlanId: String(existing._id),
          previousMonthlyRent: existing.monthlyRent,
          newMonthlyRent: nextPlan.monthlyRent,
          version: nextPlan.version,
        },
        ipAddress: req.ip || '',
      });

      res.json({ plan: nextPlan, previousPlanId: String(existing._id) });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to revise rent plan.' });
    }
  }
);

// --- PAYMENT SETTINGS ---
router.get('/payment-settings', async (req: AuthenticatedRequest, res) => {
  try {
    const [settings, hostel] = await Promise.all([
      PaymentSettings.findOne({ hostelId: req.scopedHostelId }).lean(),
      Hostel.findById(req.scopedHostelId).select('upiId upiDisplayName name').lean(),
    ]);

    const canViewFullBank =
      req.auth!.roleName === 'SUPER_ADMIN' ||
      req.auth!.permissions.includes('hostel:configure') ||
      req.auth!.permissions.includes('payments:approve');

    const rawBank = (settings?.bankDetails as {
      bankName?: string;
      accountNumber?: string;
      ifsc?: string;
      branch?: string;
    }) || {
      bankName: '',
      accountNumber: '',
      ifsc: '',
      branch: '',
    };

    const safeBank = {
      bankName: rawBank.bankName || '',
      accountNumber: canViewFullBank
        ? rawBank.accountNumber || ''
        : maskBankAccountNumber(rawBank.accountNumber || ''),
      ifsc: rawBank.ifsc || '',
      branch: rawBank.branch || '',
    };

    res.json({
      isMaskedAccount: !canViewFullBank,
      paymentSettings: {
        hostelId: req.scopedHostelId,
        upiId: settings?.upiId || (hostel && 'upiId' in hostel ? hostel.upiId : '') || '',
        accountHolder:
          settings?.accountHolder ||
          (hostel && 'upiDisplayName' in hostel ? hostel.upiDisplayName : '') ||
          '',
        bankDetails: safeBank,
        qrImage: settings?.qrImage || '',
        acceptedPaymentMethods: settings?.acceptedPaymentMethods || ['UPI', 'BANK_TRANSFER', 'CASH'],
        paymentInstructions:
          settings?.paymentInstructions ||
          'Pay via Hostel UPI or Bank Transfer and upload screenshot/UTR for administration verification.',
        requireVerificationBeforeCompletion: true,
        updatedAt: settings?.updatedAt || null,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load payment settings.' });
  }
});

router.patch(
  '/payment-settings',
  requirePermissions('hostel:configure'),
  validateBody(UpdatePaymentSettingsSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof UpdatePaymentSettingsSchema>;
      const existing = await PaymentSettings.findOne({ hostelId: req.scopedHostelId });

      const nextBank = {
        bankName: payload.bankDetails?.bankName ?? existing?.bankDetails?.bankName ?? '',
        accountNumber: payload.bankDetails?.accountNumber ?? existing?.bankDetails?.accountNumber ?? '',
        ifsc: (payload.bankDetails?.ifsc ?? existing?.bankDetails?.ifsc ?? '').toUpperCase(),
        branch: payload.bankDetails?.branch ?? existing?.bankDetails?.branch ?? '',
      };

      const updated = await PaymentSettings.findOneAndUpdate(
        { hostelId: req.scopedHostelId },
        {
          $set: {
            organizationId: req.auth!.organizationId,
            hostelId: req.scopedHostelId!,
            upiId: payload.upiId ?? existing?.upiId ?? '',
            accountHolder: payload.accountHolder ?? existing?.accountHolder ?? '',
            bankDetails: nextBank,
            qrImage: payload.qrImage ?? existing?.qrImage ?? '',
            acceptedPaymentMethods:
              payload.acceptedPaymentMethods ?? existing?.acceptedPaymentMethods ?? ['UPI', 'BANK_TRANSFER', 'CASH'],
            paymentInstructions:
              payload.paymentInstructions ??
              existing?.paymentInstructions ??
              'Transfer rent and upload UTR/screenshot for verification.',
            requireVerificationBeforeCompletion: true,
            updatedBy: req.auth!.userId,
          },
        },
        { upsert: true, new: true, runValidators: true }
      );

      // Keep Hostel.upiId / upiDisplayName synchronized for Phase 2 screens
      await Hostel.updateOne(
        { _id: req.scopedHostelId },
        {
          $set: {
            upiId: updated.upiId,
            upiDisplayName: updated.accountHolder,
          },
        }
      );

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_PAYMENT_SETTINGS',
        entityType: 'PaymentSettings',
        entityId: String(updated._id),
        deviceId: req.auth!.deviceId,
        details: {
          upiId: updated.upiId,
          acceptedPaymentMethods: updated.acceptedPaymentMethods,
          maskedAccount: maskBankAccountNumber(nextBank.accountNumber),
        },
        ipAddress: req.ip || '',
      });

      res.json({ paymentSettings: updated, isMaskedAccount: false });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update payment settings.' });
    }
  }
);

// --- HOSTEL POLICIES (WITH REVISION HISTORY) ---
router.get('/hostel-policies', async (req: AuthenticatedRequest, res) => {
  try {
    const includeHistory = req.query.includeHistory === 'true';
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.category === 'string' && req.query.category) {
      filter.category = req.query.category;
    }
    if (req.auth!.roleName === 'RESIDENT') {
      filter.status = 'PUBLISHED';
    } else if (!includeHistory) {
      filter.status = { $in: ['PUBLISHED', 'DRAFT'] };
    }

    const items = await HostelPolicy.find(filter)
      .populate('updatedBy', 'name role')
      .sort({ category: 1, version: -1 })
      .lean();

    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load hostel policies.' });
  }
});

router.post(
  '/hostel-policies',
  requirePermissions('hostel:configure'),
  validateBody(CreatePolicySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreatePolicySchema>;
      const policy = await HostelPolicy.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        policyKey: crypto.randomUUID(),
        category: payload.category,
        title: payload.title,
        content: payload.content,
        noticePeriodDays: payload.noticePeriodDays,
        effectiveDate: payload.effectiveDate ? new Date(payload.effectiveDate) : new Date(),
        version: 1,
        status: payload.status,
        updatedBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_HOSTEL_POLICY',
        entityType: 'HostelPolicy',
        entityId: String(policy._id),
        deviceId: req.auth!.deviceId,
        details: { category: policy.category, title: policy.title, version: policy.version },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ policy });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Policy creation failed.' });
    }
  }
);

router.patch(
  '/hostel-policies/:id',
  requirePermissions('hostel:configure'),
  validateBody(UpdatePolicySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid policy ID.' });
        return;
      }

      const existing = await HostelPolicy.findOne({ _id: id, hostelId: req.scopedHostelId });
      if (!existing) {
        res.status(404).json({ error: 'Policy not found in this hostel.' });
        return;
      }

      const payload = req.body as z.infer<typeof UpdatePolicySchema>;

      if (payload.status === 'ARCHIVED') {
        existing.status = 'ARCHIVED';
        await existing.save();
        res.json({ policy: existing });
        return;
      }

      // Preserve revision history: supersede previous version and create v(N+1)
      existing.status = 'SUPERSEDED';
      await existing.save();

      const nextPolicy = await HostelPolicy.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        policyKey: existing.policyKey,
        category: payload.category ?? existing.category,
        title: payload.title ?? existing.title,
        content: payload.content ?? existing.content,
        noticePeriodDays: payload.noticePeriodDays ?? existing.noticePeriodDays,
        effectiveDate: payload.effectiveDate ? new Date(payload.effectiveDate) : new Date(),
        version: (existing.version || 1) + 1,
        status: payload.status ?? 'PUBLISHED',
        updatedBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'REVISE_HOSTEL_POLICY',
        entityType: 'HostelPolicy',
        entityId: String(nextPolicy._id),
        deviceId: req.auth!.deviceId,
        details: {
          policyKey: nextPolicy.policyKey,
          previousVersion: existing.version,
          newVersion: nextPolicy.version,
        },
        ipAddress: req.ip || '',
      });

      res.json({ policy: nextPolicy, supersededPolicyId: String(existing._id) });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Policy revision failed.' });
    }
  }
);

// --- CUSTOMER WEBSITE DESIGN & LAYOUT EDITOR ---
router.get(
  '/website-settings',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN'),
  requirePermissions('hostel:configure'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostel = await Hostel.findById(req.scopedHostelId)
        .select('name location websiteConfig')
        .lean();
      if (!hostel) {
        res.status(404).json({ error: 'Active hostel not found.' });
        return;
      }

      const config = mergeWebsiteConfig(
        (hostel as { websiteConfig?: Partial<WebsiteConfig> }).websiteConfig ?? null
      );
      res.json({
        hostelId: req.scopedHostelId,
        hostelName: hostel.name,
        websiteConfig: config,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load website design settings.',
      });
    }
  }
);

router.put(
  '/website-settings',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN'),
  requirePermissions('hostel:configure'),
  validateBody(UpdateWebsiteConfigSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof UpdateWebsiteConfigSchema>;
      const existing = await Hostel.findById(req.scopedHostelId);
      if (!existing) {
        res.status(404).json({ error: 'Active hostel not found.' });
        return;
      }

      const now = new Date();
      let nextConfig: WebsiteConfig;

      if (payload.resetToDefault) {
        nextConfig = {
          ...DEFAULT_WEBSITE_CONFIG,
          sections: { ...DEFAULT_WEBSITE_CONFIG.sections },
          highlights: DEFAULT_WEBSITE_CONFIG.highlights.map((h) => ({ ...h })),
          updatedAt: now.toISOString(),
        };
      } else {
        const plain = existing.toObject() as { websiteConfig?: Partial<WebsiteConfig> };
        const current = mergeWebsiteConfig(plain.websiteConfig ?? null);
        nextConfig = mergeWebsiteConfig({
          ...current,
          ...payload,
          sections: {
            ...current.sections,
            ...(payload.sections ?? {}),
          },
          highlights: payload.highlights ?? current.highlights,
          updatedAt: now.toISOString(),
        });
      }

      existing.set('websiteConfig', {
        ...nextConfig,
        updatedAt: now,
      });
      existing.markModified('websiteConfig');
      await existing.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: payload.resetToDefault ? 'RESET_WEBSITE_DESIGN' : 'UPDATE_WEBSITE_DESIGN',
        entityType: 'Hostel',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        details: {
          layoutTemplate: nextConfig.layoutTemplate,
          colorTheme: nextConfig.colorTheme,
          resetToDefault: Boolean(payload.resetToDefault),
        },
        ipAddress: req.ip || '',
      });

      res.json({
        hostelId: String(existing._id),
        hostelName: existing.name,
        websiteConfig: nextConfig,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to save website design settings.',
      });
    }
  }
);

export default router;
