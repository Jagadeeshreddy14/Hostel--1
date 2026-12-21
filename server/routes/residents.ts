import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Admission,
  Allocation,
  Bed,
  BedTransfer,
  Device,
  Payment,
  ProtectedDocument,
  RentInvoice,
  RentPlan,
  Resident,
  Role,
  Room,
  Session,
  User,
  VacatingRecord,
} from '../models/index.ts';
import { ROLE_DEFAULT_PERMISSIONS, ROLE_LABELS } from '../security/permissions.ts';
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
  decryptDocumentContent,
  encryptDocumentContent,
  maskIdNumber,
} from '../services/documentCrypto.ts';
import {
  AVAILABLE_BED_STATUSES,
  isBedAvailableStatus,
  resolveResidentSelfId,
  syncRoomOccupancyStatus,
} from '../services/roomOccupancy.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const ALLOWED_DOC_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const DOC_TYPES = [
  'PROFILE_PHOTO',
  'AADHAAR_FRONT',
  'AADHAAR_BACK',
  'PAN_CARD',
  'COLLEGE_ID',
  'POLICE_VERIFICATION',
  'AGREEMENT',
  'PAYMENT_SCREENSHOT',
  'ADMISSION_FORM',
] as const;

const PermanentAddressSchema = z
  .object({
    line1: z.string().trim().max(240).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pinCode: z.string().trim().max(12).optional(),
  })
  .optional();

const PortalPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers');

const ProvisionPortalAccountSchema = z.object({
  password: PortalPasswordSchema.optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  isActive: z.boolean().optional(),
  unlockAccount: z.boolean().optional(),
});

const CreateResidentSchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile required'),
  alternateMobile: z.string().trim().max(20).optional(),
  emergencyContact: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit emergency mobile required'),
  emergencyContactName: z.string().trim().max(140).optional(),
  emergencyContactRelation: z.string().trim().max(60).optional(),
  guardianName: z.string().trim().max(140).optional(),
  guardianRelation: z.string().trim().max(60).optional(),
  guardianMobile: z.string().trim().max(20).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).default('MALE'),
  bloodGroup: z.string().trim().max(12).optional(),
  occupationOrCollege: z.string().trim().max(160).optional(),
  organizationOrInstitution: z.string().trim().max(160).optional(),
  permanentAddress: PermanentAddressSchema,
  idProofType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENSE', 'COLLEGE_ID']).default('AADHAAR'),
  idNumber: z.string().trim().max(40).optional(),
  joiningDate: z.string().optional(),
  roomId: z.string().optional(),
  bedId: z.string().optional(),
  rentPlanId: z.string().optional(),
  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0).default(0),
  advancePaid: z.number().min(0).default(0),
  admissionSource: z.enum(['WALK_IN', 'ONLINE', 'REFERRAL']).default('WALK_IN'),
  agreementAccepted: z.boolean().default(true),
  notes: z.string().max(600).optional(),
  portalPassword: PortalPasswordSchema.optional(),
  initialDocuments: z
    .array(
      z.object({
        docType: z.enum(DOC_TYPES),
        fileName: z.string().trim().min(1).max(180),
        mimeType: z.string().trim().min(3).max(100),
        content: z.string().min(10).max(3_600_000),
      })
    )
    .max(5)
    .optional(),
});

const UpdateResidentSchema = z.object({
  fullName: z.string().trim().min(2).max(140).optional(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  alternateMobile: z.string().trim().max(20).optional(),
  emergencyContact: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  emergencyContactName: z.string().trim().max(140).optional(),
  emergencyContactRelation: z.string().trim().max(60).optional(),
  guardianName: z.string().trim().max(140).optional(),
  guardianRelation: z.string().trim().max(60).optional(),
  guardianMobile: z.string().trim().max(20).optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  bloodGroup: z.string().trim().max(12).optional(),
  occupationOrCollege: z.string().trim().max(160).optional(),
  organizationOrInstitution: z.string().trim().max(160).optional(),
  permanentAddress: PermanentAddressSchema,
  idProofType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENSE', 'COLLEGE_ID']).optional(),
  idNumber: z.string().trim().max(40).optional(),
  monthlyRent: z.number().min(0).optional(),
  notes: z.string().max(600).optional(),
});

const NoticePeriodSchema = z.object({
  noticeDate: z.string().optional(),
  expectedVacatingDate: z.string().min(4),
  notes: z.string().trim().max(400).optional(),
});

const VacateSchema = z.object({
  vacatedAt: z.string().optional(),
  reason: z.string().trim().min(2).max(300).default('Completed Stay'),
  pendingDuesAmount: z.number().min(0).default(0),
  damageDeduction: z.number().min(0).default(0),
  depositRefunded: z.number().min(0).default(0),
  refundMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('UPI'),
  refundReference: z.string().trim().max(120).optional(),
  roomInspectionPassed: z.boolean().default(true),
  duesSettled: z.boolean().default(true),
  remarks: z.string().trim().max(400).optional(),
});

const UploadDocumentSchema = z.object({
  docType: z.enum(DOC_TYPES),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(3).max(100),
  content: z.string().min(8).max(3_800_000),
  remarks: z.string().trim().max(300).optional(),
});

const VerifyKycSchema = z.object({
  kycStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']),
  kycRemarks: z.string().trim().max(400).optional(),
});

const SAFE_RESIDENT_PROJECTION = '-idNumberEncrypted -idNumberIv -idNumberAuthTag';
const SAFE_DOC_PROJECTION = '-encryptedDataB64 -ivHex -authTagHex';

function sanitizeIdEncryptionFields(idNumber?: string) {
  const clean = (idNumber ?? '').trim();
  if (!clean) {
    return null;
  }
  const masked = maskIdNumber(clean);
  const enc = encryptDocumentContent(clean);
  return {
    idNumberMasked: masked,
    idNumberEncrypted: enc.encryptedDataB64,
    idNumberIv: enc.ivHex,
    idNumberAuthTag: enc.authTagHex,
  };
}

function validateAndEncryptDocumentPayload(input: {
  mimeType: string;
  content: string;
}) {
  const mime = input.mimeType.trim().toLowerCase();
  if (!ALLOWED_DOC_MIMES.has(mime)) {
    throw new Error('Unsupported document format. Allowed: JPEG, PNG, WebP, or PDF.');
  }
  if (Buffer.byteLength(input.content, 'utf8') > 3_800_000) {
    throw new Error('Document exceeds maximum allowed size (2.5 MB).');
  }
  return encryptDocumentContent(input.content);
}

function formatPortalAccountSummary(user: Record<string, unknown> | null | undefined) {
  if (!user) return null;
  const lockedUntil = user.lockedUntil ? new Date(String(user.lockedUntil)) : null;
  const isLocked = Boolean(lockedUntil && lockedUntil.getTime() > Date.now());
  return {
    exists: true,
    userId: String(user._id),
    email: String(user.email || ''),
    phone: String(user.phone || ''),
    role: String(user.role || 'RESIDENT'),
    isActive: Boolean(user.isActive),
    isLocked,
    lockedUntil: lockedUntil ? lockedUntil.toISOString() : null,
    failedLoginAttempts: Number(user.failedLoginAttempts ?? 0),
    lastLoginAt: user.lastLoginAt ? new Date(String(user.lastLoginAt)).toISOString() : null,
  };
}

class PortalConflictError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 409) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function provisionResidentPortalUser(params: {
  organizationId: string;
  hostelId: string;
  residentId: string;
  password?: string;
  emailOverride?: string;
  isActive?: boolean;
  unlockAccount?: boolean;
  actorId: string;
  actorRole: string;
  deviceId?: string;
  ipAddress?: string;
}) {
  const resident = await Resident.findOne({ _id: params.residentId, hostelId: params.hostelId });
  if (!resident) {
    throw new PortalConflictError('Resident not found in this hostel.', 404);
  }

  const candidateEmail = (params.emailOverride ?? resident.email ?? '').trim().toLowerCase();
  const matchOr: Array<Record<string, unknown>> = [{ phone: resident.mobile }];
  if (candidateEmail) {
    matchOr.push({ email: candidateEmail });
  }

  const existingUser = await User.findOne({
    organizationId: params.organizationId,
    $or: matchOr,
  });

  if (existingUser && existingUser.role !== 'RESIDENT') {
    throw new PortalConflictError(
      `This mobile/email is already registered to a ${ROLE_LABELS[existingUser.role as keyof typeof ROLE_LABELS] || existingUser.role} account. Staff accounts cannot be linked to Resident Portal.`,
      409
    );
  }

  if (!existingUser) {
    if (resident.status === 'VACATED' && params.isActive !== false) {
      throw new PortalConflictError('Cannot activate a new portal account for a vacated resident.', 409);
    }
    if (!params.password) {
      throw new PortalConflictError(
        'A strong initial password (min 8 characters with letters and numbers) is required to activate Resident Portal login.',
        400
      );
    }

    const portalEmail = candidateEmail || `${resident.residentCode.toLowerCase()}@resident.local`;
    const conflict = await User.findOne({
      organizationId: params.organizationId,
      $or: [{ phone: resident.mobile }, { email: portalEmail }],
    }).lean();
    if (conflict) {
      throw new PortalConflictError('Another portal user already uses this mobile number or email.', 409);
    }

    const roleDoc = await Role.findOneAndUpdate(
      { organizationId: params.organizationId, name: 'RESIDENT' },
      {
        $set: {
          permissions: ROLE_DEFAULT_PERMISSIONS.RESIDENT,
          description: `${ROLE_LABELS.RESIDENT} self-service portal role`,
        },
      },
      { upsert: true, new: true }
    );

    const passwordHash = await bcrypt.hash(params.password, 12);
    const createdUser = await User.create({
      organizationId: params.organizationId,
      hostelIds: [resident.hostelId],
      primaryHostelId: resident.hostelId,
      roleId: roleDoc._id,
      role: 'RESIDENT',
      permissions: [...ROLE_DEFAULT_PERMISSIONS.RESIDENT],
      name: resident.fullName,
      email: portalEmail,
      phone: resident.mobile,
      passwordHash,
      isActive: params.isActive ?? true,
      emailVerified: Boolean(params.emailOverride || resident.email),
      phoneVerified: true,
    });

    if (!resident.email || params.emailOverride) {
      resident.email = portalEmail;
      resident.version += 1;
      await resident.save();
    }

    await recordAuditLog({
      organizationId: params.organizationId,
      hostelId: params.hostelId,
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'RESIDENT_PORTAL_PROVISIONED',
      entityType: 'User',
      entityId: String(createdUser._id),
      deviceId: params.deviceId,
      details: { residentId: String(resident._id), residentCode: resident.residentCode, phone: resident.mobile },
      ipAddress: params.ipAddress || '',
    });

    return {
      portalAccount: formatPortalAccountSummary(createdUser.toObject() as unknown as Record<string, unknown>),
      residentEmail: resident.email,
      action: 'CREATED' as const,
    };
  }

  // Update existing RESIDENT portal user only
  if (candidateEmail && candidateEmail !== existingUser.email) {
    const emailTaken = await User.findOne({
      organizationId: params.organizationId,
      email: candidateEmail,
      _id: { $ne: existingUser._id },
    }).lean();
    if (emailTaken) {
      throw new PortalConflictError('Email address is already assigned to another user.', 409);
    }
    existingUser.email = candidateEmail;
    resident.email = candidateEmail;
    resident.version += 1;
    await resident.save();
  } else if (!resident.email && existingUser.email) {
    resident.email = existingUser.email;
    resident.version += 1;
    await resident.save();
  }

  existingUser.name = resident.fullName;
  existingUser.phone = resident.mobile;
  existingUser.permissions = Array.from(
    new Set([...(existingUser.permissions || []), ...ROLE_DEFAULT_PERMISSIONS.RESIDENT])
  );
  if (!existingUser.hostelIds?.some((h: unknown) => String(h) === String(resident.hostelId))) {
    existingUser.hostelIds = [...(existingUser.hostelIds || []), resident.hostelId];
  }

  let revokedSessions = false;
  if (params.password) {
    existingUser.passwordHash = await bcrypt.hash(params.password, 12);
    existingUser.passwordResetTokenHash = null;
    existingUser.passwordResetExpiresAt = null;
    existingUser.failedLoginAttempts = 0;
    existingUser.lockedUntil = null;
    revokedSessions = true;
  }

  if (params.unlockAccount) {
    existingUser.failedLoginAttempts = 0;
    existingUser.lockedUntil = null;
  }

  if (params.isActive !== undefined) {
    existingUser.isActive = params.isActive;
    if (params.isActive === false) {
      revokedSessions = true;
    }
  }

  await existingUser.save();

  if (revokedSessions) {
    await Session.updateMany(
      { userId: existingUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    if (existingUser.isActive === false) {
      await Device.updateMany({ userId: existingUser._id }, { $set: { isTrusted: false } });
    }
  }

  await recordAuditLog({
    organizationId: params.organizationId,
    hostelId: params.hostelId,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: 'RESIDENT_PORTAL_UPDATED',
    entityType: 'User',
    entityId: String(existingUser._id),
    deviceId: params.deviceId,
    details: {
      residentId: String(resident._id),
      passwordReset: Boolean(params.password),
      isActive: existingUser.isActive,
      unlocked: Boolean(params.unlockAccount),
    },
    ipAddress: params.ipAddress || '',
  });

  return {
    portalAccount: formatPortalAccountSummary(existingUser.toObject() as unknown as Record<string, unknown>),
    residentEmail: resident.email,
    action: 'UPDATED' as const,
  };
}

// ============================================================================
// RESIDENT STATS SUMMARY
// ============================================================================
router.get('/residents/stats/summary', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Resident role cannot access hostel-wide directory stats.' });
      return;
    }
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [
      totalResidents,
      activeResidents,
      noticePeriodResidents,
      vacatedResidents,
      pendingKyc,
      verifiedKyc,
      monthAdmissions,
    ] = await Promise.all([
      Resident.countDocuments({ hostelId }),
      Resident.countDocuments({ hostelId, status: 'ACTIVE' }),
      Resident.countDocuments({ hostelId, status: 'NOTICE_PERIOD' }),
      Resident.countDocuments({ hostelId, status: 'VACATED' }),
      Resident.countDocuments({ hostelId, status: { $ne: 'VACATED' }, kycStatus: 'PENDING' }),
      Resident.countDocuments({ hostelId, status: { $ne: 'VACATED' }, kycStatus: 'VERIFIED' }),
      Admission.countDocuments({ hostelId, admissionDate: { $gte: monthStart, $lt: nextMonth } }),
    ]);

    res.json({
      totalResidents,
      activeResidents,
      noticePeriodResidents,
      vacatedResidents,
      pendingKyc,
      verifiedKyc,
      monthAdmissions,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load resident stats.' });
  }
});

// ============================================================================
// RESIDENTS LIST & PROFILE
// ============================================================================
router.get('/residents', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelId = req.scopedHostelId!;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const kycStatus = typeof req.query.kycStatus === 'string' ? req.query.kycStatus.trim() : '';
    const unallocatedOnly = req.query.unallocatedOnly === 'true';

    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter._id = selfId;
    } else {
      if (status === 'ACTIVE' || status === 'NOTICE_PERIOD' || status === 'VACATED') {
        filter.status = status;
      }
      if (kycStatus === 'PENDING' || kycStatus === 'VERIFIED' || kycStatus === 'REJECTED') {
        filter.kycStatus = kycStatus;
      }
      if (unallocatedOnly) {
        filter.bedId = null;
      }
      if (search) {
        filter.$or = [
          { fullName: { $regex: search, $options: 'i' } },
          { mobile: { $regex: search, $options: 'i' } },
          { residentCode: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ];
      }
    }

    const [items, total] = await Promise.all([
      Resident.find(filter)
        .select(SAFE_RESIDENT_PROJECTION)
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

router.get('/residents/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const residentId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(residentId)) {
      res.status(400).json({ error: 'Invalid resident ID.' });
      return;
    }

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId || selfId !== residentId) {
        res.status(403).json({ error: 'Forbidden: Residents can only access their own profile.' });
        return;
      }
    }

    const resident = await Resident.findOne({ _id: residentId, hostelId })
      .select(SAFE_RESIDENT_PROJECTION)
      .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent securityDeposit')
      .populate('bedId', 'bedCode bedNumber bedType status')
      .lean();

    if (!resident) {
      res.status(404).json({ error: 'Resident not found in this hostel.' });
      return;
    }

    const portalMatchOr: Array<Record<string, unknown>> = [{ phone: resident.mobile }];
    if (resident.email) {
      portalMatchOr.push({ email: String(resident.email).toLowerCase() });
    }

    const [admission, vacatingRecord, documents, allocations, transfers, recentPayments, openInvoices, portalUser] =
      await Promise.all([
        Admission.findOne({ hostelId, residentId }).sort({ createdAt: -1 }).lean(),
        VacatingRecord.findOne({ hostelId, residentId }).sort({ vacatedAt: -1 }).lean(),
        ProtectedDocument.find({ hostelId, ownerType: 'RESIDENT', ownerId: residentId })
          .select(SAFE_DOC_PROJECTION)
          .sort({ createdAt: -1 })
          .lean(),
        Allocation.find({ hostelId, residentId })
          .populate('roomId', 'roomNumber building floor')
          .populate('bedId', 'bedCode')
          .sort({ allocationDate: -1 })
          .limit(20)
          .lean(),
        BedTransfer.find({ hostelId, residentId })
          .populate('fromRoomId', 'roomNumber')
          .populate('toRoomId', 'roomNumber')
          .populate('fromBedId', 'bedCode')
          .populate('toBedId', 'bedCode')
          .sort({ transferDate: -1 })
          .limit(20)
          .lean(),
        Payment.find({ hostelId, residentId }).sort({ paymentDate: -1 }).limit(10).lean(),
        RentInvoice.find({ hostelId, residentId, status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] } })
          .sort({ dueDate: 1 })
          .lean(),
        User.findOne({
          organizationId: req.auth!.organizationId,
          role: 'RESIDENT',
          $or: portalMatchOr,
        })
          .select('-passwordHash -passwordResetTokenHash -passwordResetExpiresAt')
          .lean(),
      ]);

    res.json({
      resident,
      admission,
      vacatingRecord,
      documents,
      allocations,
      transfers,
      recentPayments,
      openInvoices,
      portalAccount: formatPortalAccountSummary(portalUser as unknown as Record<string, unknown> | null),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load resident profile.',
    });
  }
});

router.post(
  '/residents/:id/portal-account',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  validateBody(ProvisionPortalAccountSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const canProvision =
        req.auth!.roleName === 'SUPER_ADMIN' ||
        req.auth!.permissions.includes('residents:write') ||
        req.auth!.permissions.includes('admissions:write');
      if (!canProvision) {
        res.status(403).json({
          error: 'Forbidden: Missing permission (residents:write or admissions:write) to manage resident portal access.',
        });
        return;
      }

      const residentId = String(req.params.id);
      if (!mongoose.Types.ObjectId.isValid(residentId)) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

      const payload = req.body as z.infer<typeof ProvisionPortalAccountSchema>;
      const result = await provisionResidentPortalUser({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        residentId,
        password: payload.password,
        emailOverride: payload.email,
        isActive: payload.isActive,
        unlockAccount: payload.unlockAccount,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        deviceId: req.auth!.deviceId,
        ipAddress: req.ip || '',
      });

      res.json(result);
    } catch (error) {
      if (error instanceof PortalConflictError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to configure resident portal login.',
      });
    }
  }
);

// ============================================================================
// CREATE RESIDENT / ONBOARDING
// ============================================================================
router.post(
  '/residents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  requirePermissions('residents:write'),
  validateBody(CreateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateResidentSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const idFields = sanitizeIdEncryptionFields(payload.idNumber);

      const created = await runInTransaction(async (session) => {
        const count = await Resident.countDocuments({ hostelId }).session(session);
        const latestRes = (await Resident.findOne({ hostelId, residentCode: /^SSBH-\d+$/ })
          .sort({ residentCode: -1 })
          .select('residentCode')
          .lean()) as { residentCode?: string } | null;
        const nextNum = latestRes?.residentCode
          ? Number(latestRes.residentCode.replace('SSBH-', '')) + 1
          : count + 1;
        const residentCode = `SSBH-${String(nextNum).padStart(4, '0')}`;

        let roomId: string | null = null;
        let bedId: string | null = null;

        if (payload.bedId) {
          const bed = await Bed.findOne({ _id: payload.bedId, hostelId }).session(session);
          if (!bed) {
            throw new Error('Selected bed was not found in this hostel.');
          }
          if (!isBedAvailableStatus(bed.status)) {
            throw new Error(`Bed ${bed.bedCode} is not available (current status: ${bed.status}).`);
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
          alternateMobile: payload.alternateMobile ?? '',
          emergencyContact: payload.emergencyContact,
          emergencyContactName: payload.emergencyContactName ?? '',
          emergencyContactRelation: payload.emergencyContactRelation ?? '',
          guardianName: payload.guardianName ?? '',
          guardianRelation: payload.guardianRelation ?? 'Father / Parent',
          guardianMobile: payload.guardianMobile ?? '',
          email: payload.email ?? '',
          dateOfBirth: payload.dateOfBirth ? new Date(payload.dateOfBirth) : null,
          gender: payload.gender,
          bloodGroup: payload.bloodGroup ?? '',
          occupationOrCollege: payload.occupationOrCollege ?? '',
          organizationOrInstitution: payload.organizationOrInstitution ?? '',
          permanentAddress: payload.permanentAddress ?? {},
          idProofType: payload.idProofType,
          idNumberMasked: idFields?.idNumberMasked ?? '',
          idNumberEncrypted: idFields?.idNumberEncrypted ?? '',
          idNumberIv: idFields?.idNumberIv ?? '',
          idNumberAuthTag: idFields?.idNumberAuthTag ?? '',
          kycStatus: 'PENDING',
          joiningDate: payload.joiningDate ? new Date(payload.joiningDate) : new Date(),
          status: 'ACTIVE',
          roomId,
          bedId,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
          notes: payload.notes ?? '',
        });
        await resident.save({ session: session ?? undefined });

        if (payload.initialDocuments && payload.initialDocuments.length > 0) {
          for (const docInput of payload.initialDocuments) {
            const encrypted = validateAndEncryptDocumentPayload({
              mimeType: docInput.mimeType,
              content: docInput.content,
            });
            const doc = new ProtectedDocument({
              organizationId,
              hostelId,
              ownerType: 'RESIDENT',
              ownerId: resident._id,
              docType: docInput.docType,
              fileName: docInput.fileName,
              mimeType: docInput.mimeType,
              storageRef: `db-aes256gcm://${crypto.randomUUID()}`,
              encryptedDataB64: encrypted.encryptedDataB64,
              ivHex: encrypted.ivHex,
              authTagHex: encrypted.authTagHex,
              checksumSha256: encrypted.checksumSha256,
              byteSize: encrypted.byteSize,
              isProtected: true,
              verificationStatus: 'PENDING',
              uploadedBy: req.auth!.userId,
            });
            await doc.save({ session: session ?? undefined });
            if (docInput.docType === 'PROFILE_PHOTO') {
              resident.profilePhotoDocId = doc._id;
              await resident.save({ session: session ?? undefined });
            }
          }
        }

        if (bedId && roomId) {
          const updatedBed = await Bed.findOneAndUpdate(
            { _id: bedId, hostelId, status: { $in: [...AVAILABLE_BED_STATUSES] } },
            { $set: { status: 'OCCUPIED', currentResidentId: resident._id, allocationDate: new Date() } },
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
            allocationDate: new Date(),
            monthlyRent: payload.monthlyRent,
            depositAmount: payload.securityDeposit,
            allocationStatus: 'ACTIVE',
            isActive: true,
            allocatedBy: req.auth!.userId,
            createdBy: req.auth!.userId,
          });
          await allocation.save({ session: session ?? undefined });
          await syncRoomOccupancyStatus(roomId, hostelId, session);

          const admCount = await Admission.countDocuments({ hostelId }).session(session);
          const admission = new Admission({
            organizationId,
            hostelId,
            admissionNumber: `ADM-${new Date().getFullYear()}-${String(admCount + 1).padStart(4, '0')}`,
            residentId: resident._id,
            roomId,
            bedId,
            rentPlanId:
              payload.rentPlanId && mongoose.Types.ObjectId.isValid(payload.rentPlanId)
                ? payload.rentPlanId
                : null,
            admissionDate: resident.joiningDate,
            monthlyRent: payload.monthlyRent,
            securityDeposit: payload.securityDeposit,
            advancePaid: payload.advancePaid ?? 0,
            admissionSource: payload.admissionSource ?? 'WALK_IN',
            agreementAccepted: payload.agreementAccepted ?? true,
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

      let portalAccount = null;
      let portalWarning: string | undefined;
      if (payload.portalPassword) {
        try {
          const provisioned = await provisionResidentPortalUser({
            organizationId,
            hostelId,
            residentId: String(created._id),
            password: payload.portalPassword,
            isActive: true,
            actorId: req.auth!.userId,
            actorRole: req.auth!.roleName,
            deviceId: req.auth!.deviceId,
            ipAddress: req.ip || '',
          });
          portalAccount = provisioned.portalAccount;
        } catch (portalErr) {
          portalWarning =
            portalErr instanceof Error ? portalErr.message : 'Portal account could not be activated.';
        }
      }

      const safeResident = await Resident.findById(created._id).select(SAFE_RESIDENT_PROJECTION).lean();
      res.status(201).json({
        resident: safeResident || created,
        ...(portalAccount ? { portalAccount } : {}),
        ...(portalWarning ? { portalWarning } : {}),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to admit resident.';
      const status =
        message.includes('conflict') || message.includes('vacant') || message.includes('available')
          ? 409
          : 400;
      res.status(status).json({ error: message });
    }
  }
);

router.patch(
  '/residents/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  requirePermissions('residents:write'),
  validateBody(UpdateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as z.infer<typeof UpdateResidentSchema>;
      const updateSet: Record<string, unknown> = { ...body };
      delete updateSet.idNumber;

      if (body.idNumber) {
        const enc = sanitizeIdEncryptionFields(body.idNumber);
        if (enc) {
          Object.assign(updateSet, enc);
        }
      }

      const updated = await Resident.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        { $set: updateSet, $inc: { version: 1 } },
        { new: true, runValidators: true }
      ).select(SAFE_RESIDENT_PROJECTION);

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
        details: { updatedFields: Object.keys(updateSet) },
        ipAddress: req.ip || '',
      });
      res.json({ resident: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Update failed.' });
    }
  }
);

// ============================================================================
// NOTICE PERIOD & SOFT-VACATE ARCHIVE WORKFLOW
// ============================================================================
router.post(
  '/residents/:id/notice',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  requirePermissions('residents:write'),
  validateBody(NoticePeriodSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof NoticePeriodSchema>;
      const resident = await Resident.findOne({ _id: req.params.id, hostelId: req.scopedHostelId });
      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }
      if (resident.status === 'VACATED') {
        res.status(409).json({ error: 'Resident has already vacated.' });
        return;
      }

      resident.status = 'NOTICE_PERIOD';
      resident.noticeSubmittedAt = payload.noticeDate ? new Date(payload.noticeDate) : new Date();
      resident.expectedVacatingDate = new Date(payload.expectedVacatingDate);
      if (payload.notes) {
        resident.notes = payload.notes;
      }
      resident.version += 1;
      await resident.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'RESIDENT_NOTICE_SUBMITTED',
        entityType: 'Resident',
        entityId: String(resident._id),
        details: {
          expectedVacatingDate: resident.expectedVacatingDate,
          notes: payload.notes || '',
        },
        ipAddress: req.ip || '',
      });

      const safe = await Resident.findById(resident._id).select(SAFE_RESIDENT_PROJECTION).lean();
      res.json({ resident: safe });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Notice submission failed.' });
    }
  }
);

router.post(
  '/residents/:id/vacate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('residents:vacate'),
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

        const vacatedAt = payload.vacatedAt ? new Date(payload.vacatedAt) : new Date();
        const prevRoomId = resident.roomId;
        const prevBedId = resident.bedId;

        if (prevBedId) {
          await Bed.updateOne(
            { _id: prevBedId, hostelId },
            { $set: { status: 'AVAILABLE', currentResidentId: null, allocationDate: null } },
            { session: session ?? undefined }
          );
          await Allocation.updateMany(
            { residentId: resident._id, bedId: prevBedId, isActive: true },
            {
              $set: {
                isActive: false,
                allocationStatus: 'VACATED',
                vacatedAt,
                vacatingDate: vacatedAt,
                vacateReason: payload.reason,
              },
            },
            { session: session ?? undefined }
          );
          if (prevRoomId) {
            await syncRoomOccupancyStatus(prevRoomId, hostelId, session);
          }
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
          noticeDate: resident.noticeSubmittedAt,
          vacatedAt,
          reason: payload.reason,
          pendingDuesAmount: payload.pendingDuesAmount,
          damageDeduction: payload.damageDeduction,
          depositRefunded: payload.depositRefunded,
          refundMode: payload.refundMode,
          refundReference: payload.refundReference ?? '',
          roomInspectionPassed: payload.roomInspectionPassed,
          duesSettled: payload.duesSettled,
          remarks: payload.remarks ?? '',
          processedBy: req.auth!.userId,
        });
        await vacating.save({ session: session ?? undefined });

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'VACATE_RESIDENT_ARCHIVE',
          entityType: 'Resident',
          entityId: String(resident._id),
          details: {
            reason: payload.reason,
            depositRefunded: payload.depositRefunded,
            damageDeduction: payload.damageDeduction,
            pendingDuesAmount: payload.pendingDuesAmount,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { resident, vacatingRecord: vacating };
      });

      const safeResident = await Resident.findById(result.resident._id)
        .select(SAFE_RESIDENT_PROJECTION)
        .lean();
      res.json({ resident: safeResident, vacatingRecord: result.vacatingRecord });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Vacate failed.' });
    }
  }
);

// ============================================================================
// ENCRYPTED KYC DOCUMENTS & VERIFICATION
// ============================================================================
router.post(
  '/residents/:id/documents',
  requireRoles(
    'SUPER_ADMIN',
    'HOSTEL_OWNER',
    'HOSTEL_ADMIN',
    'HOSTEL_MANAGER',
    'RECEPTIONIST',
    'RESIDENT'
  ),
  validateBody(UploadDocumentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const residentId = String(req.params.id);
      if (!mongoose.Types.ObjectId.isValid(residentId)) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || selfId !== residentId) {
          res.status(403).json({ error: 'Forbidden: Residents may only upload documents to their own profile.' });
          return;
        }
      } else if (
        req.auth!.roleName !== 'SUPER_ADMIN' &&
        !req.auth!.permissions.includes('documents:write') &&
        !req.auth!.permissions.includes('residents:write')
      ) {
        res.status(403).json({ error: 'Forbidden: Missing permission to upload KYC documents.' });
        return;
      }

      const resident = await Resident.findOne({ _id: residentId, hostelId });
      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }

      const payload = req.body as z.infer<typeof UploadDocumentSchema>;
      const encrypted = validateAndEncryptDocumentPayload({
        mimeType: payload.mimeType,
        content: payload.content,
      });

      const doc = await ProtectedDocument.create({
        organizationId: req.auth!.organizationId,
        hostelId,
        ownerType: 'RESIDENT',
        ownerId: resident._id,
        docType: payload.docType,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        storageRef: `db-aes256gcm://${crypto.randomUUID()}`,
        encryptedDataB64: encrypted.encryptedDataB64,
        ivHex: encrypted.ivHex,
        authTagHex: encrypted.authTagHex,
        checksumSha256: encrypted.checksumSha256,
        byteSize: encrypted.byteSize,
        isProtected: true,
        verificationStatus: 'PENDING',
        remarks: payload.remarks ?? '',
        uploadedBy: req.auth!.userId,
      });

      if (payload.docType === 'PROFILE_PHOTO') {
        resident.profilePhotoDocId = doc._id;
        await resident.save();
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPLOAD_PROTECTED_DOCUMENT',
        entityType: 'Document',
        entityId: String(doc._id),
        details: { residentId, docType: payload.docType, fileName: payload.fileName },
        ipAddress: req.ip || '',
      });

      const safeDoc = await ProtectedDocument.findById(doc._id).select(SAFE_DOC_PROJECTION).lean();
      res.status(201).json({ document: safeDoc });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Document upload failed.' });
    }
  }
);

router.get('/residents/:id/documents', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const residentId = String(req.params.id);

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId || selfId !== residentId) {
        res.status(403).json({ error: 'Forbidden: Residents can only view their own KYC documents.' });
        return;
      }
    } else if (
      req.auth!.roleName !== 'SUPER_ADMIN' &&
      !req.auth!.permissions.includes('documents:read')
    ) {
      res.status(403).json({ error: 'Forbidden: Missing permission documents:read.' });
      return;
    }

    const items = await ProtectedDocument.find({
      hostelId,
      ownerType: 'RESIDENT',
      ownerId: residentId,
    })
      .select(SAFE_DOC_PROJECTION)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ items });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to list documents.' });
  }
});

router.get(
  '/documents/:id/download',
  requireRoles(
    'SUPER_ADMIN',
    'HOSTEL_OWNER',
    'HOSTEL_ADMIN',
    'HOSTEL_MANAGER',
    'RECEPTIONIST',
    'RESIDENT'
  ),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const doc = await ProtectedDocument.findOne({
        _id: req.params.id,
        hostelId,
      }).lean();

      if (!doc) {
        res.status(404).json({ error: 'Protected document not found.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(doc.ownerId) !== selfId) {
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

      if (!doc.encryptedDataB64 || !doc.ivHex || !doc.authTagHex) {
        res.status(404).json({ error: 'Document encrypted payload unavailable.' });
        return;
      }

      const content = decryptDocumentContent({
        encryptedDataB64: doc.encryptedDataB64,
        ivHex: doc.ivHex,
        authTagHex: doc.authTagHex,
      });

      if (doc.checksumSha256) {
        const actualSha = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
        if (actualSha !== doc.checksumSha256) {
          res.status(500).json({ error: 'Document integrity check failed.' });
          return;
        }
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'VIEW_PROTECTED_DOCUMENT',
        entityType: 'Document',
        entityId: String(doc._id),
        details: { docType: doc.docType, ownerId: String(doc.ownerId) },
        ipAddress: req.ip || '',
      });

      res.json({
        document: {
          _id: doc._id,
          docType: doc.docType,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          verificationStatus: doc.verificationStatus,
          content,
        },
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Document decryption failed.' });
    }
  }
);

router.patch(
  '/residents/:id/kyc',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('documents:write'),
  validateBody(VerifyKycSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof VerifyKycSchema>;
      const hostelId = req.scopedHostelId!;

      const resident = await Resident.findOneAndUpdate(
        { _id: req.params.id, hostelId },
        {
          $set: {
            kycStatus: payload.kycStatus,
            kycRemarks: payload.kycRemarks ?? '',
            kycVerifiedBy: req.auth!.userId,
            kycVerifiedAt: new Date(),
          },
          $inc: { version: 1 },
        },
        { new: true }
      ).select(SAFE_RESIDENT_PROJECTION);

      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }

      await ProtectedDocument.updateMany(
        { hostelId, ownerType: 'RESIDENT', ownerId: resident._id },
        {
          $set: {
            verificationStatus: payload.kycStatus,
            verifiedBy: req.auth!.userId,
            verifiedAt: new Date(),
            remarks: payload.kycRemarks ?? '',
          },
        }
      );

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'VERIFY_RESIDENT_KYC',
        entityType: 'Resident',
        entityId: String(resident._id),
        details: { kycStatus: payload.kycStatus, kycRemarks: payload.kycRemarks ?? '' },
        ipAddress: req.ip || '',
      });

      res.json({ resident });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'KYC update failed.' });
    }
  }
);

// ============================================================================
// ADMISSIONS WORKFLOW
// ============================================================================
router.get('/admissions', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelId = req.scopedHostelId!;
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter.residentId = selfId;
    }

    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }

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
        .populate('residentId', 'fullName residentCode mobile status kycStatus idNumberMasked')
        .populate('roomId', 'roomNumber building floor sharingType')
        .populate('bedId', 'bedCode')
        .populate('rentPlanId', 'roomTypeLabel sharingType monthlyRent')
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
            (r.mobile ?? '').toLowerCase().includes(q) ||
            String(item.admissionNumber || '').toLowerCase().includes(q)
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
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'),
  requirePermissions('admissions:write'),
  validateBody(CreateResidentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateResidentSchema>;
      if (!payload.bedId) {
        res.status(400).json({ error: 'A vacant bedId is required for a formal admission.' });
        return;
      }
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const idFields = sanitizeIdEncryptionFields(payload.idNumber);

      const created = await runInTransaction(async (session) => {
        const bed = await Bed.findOne({ _id: payload.bedId, hostelId }).session(session);
        if (!bed) throw new Error('Bed not found in this hostel.');
        if (!isBedAvailableStatus(bed.status)) {
          throw new Error(`Bed ${bed.bedCode} is currently ${bed.status}.`);
        }

        const count = await Resident.countDocuments({ hostelId }).session(session);
        const latestRes = (await Resident.findOne({ hostelId, residentCode: /^SSBH-\d+$/ })
          .sort({ residentCode: -1 })
          .select('residentCode')
          .lean()) as { residentCode?: string } | null;
        const nextNum = latestRes?.residentCode
          ? Number(latestRes.residentCode.replace('SSBH-', '')) + 1
          : count + 1;
        const residentCode = `SSBH-${String(nextNum).padStart(4, '0')}`;

        const resident = new Resident({
          organizationId,
          hostelId,
          residentCode,
          fullName: payload.fullName,
          mobile: payload.mobile,
          alternateMobile: payload.alternateMobile ?? '',
          emergencyContact: payload.emergencyContact,
          emergencyContactName: payload.emergencyContactName ?? '',
          emergencyContactRelation: payload.emergencyContactRelation ?? '',
          guardianName: payload.guardianName ?? '',
          guardianRelation: payload.guardianRelation ?? 'Father / Parent',
          guardianMobile: payload.guardianMobile ?? '',
          email: payload.email ?? '',
          dateOfBirth: payload.dateOfBirth ? new Date(payload.dateOfBirth) : null,
          gender: payload.gender,
          bloodGroup: payload.bloodGroup ?? '',
          occupationOrCollege: payload.occupationOrCollege ?? '',
          organizationOrInstitution: payload.organizationOrInstitution ?? '',
          permanentAddress: payload.permanentAddress ?? {},
          idProofType: payload.idProofType,
          idNumberMasked: idFields?.idNumberMasked ?? '',
          idNumberEncrypted: idFields?.idNumberEncrypted ?? '',
          idNumberIv: idFields?.idNumberIv ?? '',
          idNumberAuthTag: idFields?.idNumberAuthTag ?? '',
          kycStatus: 'PENDING',
          joiningDate: payload.joiningDate ? new Date(payload.joiningDate) : new Date(),
          status: 'ACTIVE',
          roomId: bed.roomId,
          bedId: bed._id,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
          notes: payload.notes ?? '',
        });
        await resident.save({ session: session ?? undefined });

        if (payload.initialDocuments && payload.initialDocuments.length > 0) {
          for (const docInput of payload.initialDocuments) {
            const encrypted = validateAndEncryptDocumentPayload({
              mimeType: docInput.mimeType,
              content: docInput.content,
            });
            const doc = new ProtectedDocument({
              organizationId,
              hostelId,
              ownerType: 'RESIDENT',
              ownerId: resident._id,
              docType: docInput.docType,
              fileName: docInput.fileName,
              mimeType: docInput.mimeType,
              storageRef: `db-aes256gcm://${crypto.randomUUID()}`,
              encryptedDataB64: encrypted.encryptedDataB64,
              ivHex: encrypted.ivHex,
              authTagHex: encrypted.authTagHex,
              checksumSha256: encrypted.checksumSha256,
              byteSize: encrypted.byteSize,
              isProtected: true,
              verificationStatus: 'PENDING',
              uploadedBy: req.auth!.userId,
            });
            await doc.save({ session: session ?? undefined });
            if (docInput.docType === 'PROFILE_PHOTO') {
              resident.profilePhotoDocId = doc._id;
              await resident.save({ session: session ?? undefined });
            }
          }
        }

        const lockedBed = await Bed.findOneAndUpdate(
          { _id: bed._id, hostelId, status: { $in: [...AVAILABLE_BED_STATUSES] } },
          { $set: { status: 'OCCUPIED', currentResidentId: resident._id, allocationDate: new Date() } },
          { new: true, session: session ?? undefined }
        );
        if (!lockedBed) {
          throw new Error('Concurrent bed allocation detected. Please choose another available bed.');
        }

        const allocation = new Allocation({
          organizationId,
          hostelId,
          residentId: resident._id,
          roomId: bed.roomId,
          bedId: bed._id,
          allocatedAt: new Date(),
          allocationDate: new Date(),
          monthlyRent: payload.monthlyRent,
          depositAmount: payload.securityDeposit,
          allocationStatus: 'ACTIVE',
          isActive: true,
          allocatedBy: req.auth!.userId,
          createdBy: req.auth!.userId,
        });
        await allocation.save({ session: session ?? undefined });
        await syncRoomOccupancyStatus(bed.roomId, hostelId, session);

        const admCount = await Admission.countDocuments({ hostelId }).session(session);
        const admission = new Admission({
          organizationId,
          hostelId,
          admissionNumber: `ADM-${new Date().getFullYear()}-${String(admCount + 1).padStart(4, '0')}`,
          residentId: resident._id,
          roomId: bed.roomId,
          bedId: bed._id,
          rentPlanId:
            payload.rentPlanId && mongoose.Types.ObjectId.isValid(payload.rentPlanId)
              ? payload.rentPlanId
              : null,
          admissionDate: resident.joiningDate,
          monthlyRent: payload.monthlyRent,
          securityDeposit: payload.securityDeposit,
          advancePaid: payload.advancePaid ?? 0,
          admissionSource: payload.admissionSource ?? 'WALK_IN',
          agreementAccepted: payload.agreementAccepted ?? true,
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
          details: {
            admissionNumber: admission.admissionNumber,
            residentCode,
            bedCode: bed.bedCode,
          },
          ipAddress: req.ip || '',
          session,
        });

        return { admission, residentId: resident._id };
      });

      let portalAccount = null;
      let portalWarning: string | undefined;
      if (payload.portalPassword) {
        try {
          const provisioned = await provisionResidentPortalUser({
            organizationId,
            hostelId,
            residentId: String(created.residentId),
            password: payload.portalPassword,
            isActive: true,
            actorId: req.auth!.userId,
            actorRole: req.auth!.roleName,
            deviceId: req.auth!.deviceId,
            ipAddress: req.ip || '',
          });
          portalAccount = provisioned.portalAccount;
        } catch (portalErr) {
          portalWarning =
            portalErr instanceof Error ? portalErr.message : 'Portal account could not be activated.';
        }
      }

      const safeResident = await Resident.findById(created.residentId)
        .select(SAFE_RESIDENT_PROJECTION)
        .lean();
      res.status(201).json({
        admission: created.admission,
        resident: safeResident,
        ...(portalAccount ? { portalAccount } : {}),
        ...(portalWarning ? { portalWarning } : {}),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Admission failed.';
      res.status(msg.includes('Concurrent') || msg.includes('currently') ? 409 : 400).json({ error: msg });
    }
  }
);

router.post(
  '/admissions/:id/cancel',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'),
  requirePermissions('admissions:write'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const cancelReason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim()
          : 'Admission cancelled by admin';

      const updated = await runInTransaction(async (session) => {
        const admission = await Admission.findOne({ _id: req.params.id, hostelId }).session(session);
        if (!admission) {
          throw new Error('Admission record not found.');
        }
        if (admission.status === 'CANCELLED') {
          throw new Error('Admission is already cancelled.');
        }

        admission.status = 'CANCELLED';
        admission.cancelReason = cancelReason;
        admission.cancelledAt = new Date();
        await admission.save({ session: session ?? undefined });

        const resident = await Resident.findOne({ _id: admission.residentId, hostelId }).session(
          session
        );
        if (resident && resident.status !== 'VACATED') {
          if (resident.bedId) {
            await Bed.updateOne(
              { _id: resident.bedId, hostelId },
              { $set: { status: 'AVAILABLE', currentResidentId: null, allocationDate: null } },
              { session: session ?? undefined }
            );
            await Allocation.updateMany(
              { residentId: resident._id, bedId: resident.bedId, isActive: true },
              {
                $set: {
                  isActive: false,
                  allocationStatus: 'CANCELLED',
                  vacatedAt: new Date(),
                  vacatingDate: new Date(),
                  vacateReason: cancelReason,
                },
              },
              { session: session ?? undefined }
            );
            if (resident.roomId) {
              await syncRoomOccupancyStatus(resident.roomId, hostelId, session);
            }
          }
          resident.status = 'VACATED';
          resident.vacatedAt = new Date();
          resident.roomId = null;
          resident.bedId = null;
          await resident.save({ session: session ?? undefined });
        }

        await recordAuditLog({
          organizationId: req.auth!.organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'CANCEL_ADMISSION',
          entityType: 'Admission',
          entityId: String(admission._id),
          details: { cancelReason },
          ipAddress: req.ip || '',
          session,
        });

        return admission;
      });

      res.json({ admission: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Cancel admission failed.' });
    }
  }
);

export default router;
