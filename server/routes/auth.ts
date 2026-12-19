import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  Device,
  Hostel,
  Organization,
  Resident,
  Role,
  Session,
  User,
  USER_ROLES,
} from '../models/index.ts';
import {
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  type UserRoleType,
} from '../security/permissions.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import { validateBody } from '../middleware/validate.ts';
import {
  clearRefreshCookie,
  getJwtAccessSecret,
  hashOpaqueToken,
  parseCookies,
  REFRESH_COOKIE_NAME,
  requireAuth,
  setRefreshCookie,
  signAccessToken,
  verifyCookieCsrf,
  type AccessTokenPayload,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import { sendEmail } from '../services/emailService.ts';
import { EmailOtp } from '../models/index.ts';
import { isMongoConfigured, isMongoConnected } from '../db/connection.ts';

const router = Router();

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_EXPIRES_SECONDS = 15 * 60;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const DeviceTypeEnum = z.enum(['WINDOWS_DESKTOP', 'ANDROID_PWA', 'WEB']);

const SetupSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email(),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
      .optional(),
    mobile: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
      .optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers'),
    hostelName: z.string().trim().min(2).max(140).optional(),
    location: z.string().trim().min(2).max(200).optional(),
    capacity: z.number().int().min(10).max(5000).optional(),
    deviceId: z.string().trim().min(4).max(120).optional(),
    deviceName: z.string().trim().min(2).max(140).optional(),
    deviceType: DeviceTypeEnum.optional(),
  })
  .refine((v) => Boolean(v.name || v.fullName), {
    message: 'Admin name is required',
    path: ['name'],
  })
  .refine((v) => Boolean(v.phone || v.mobile), {
    message: '10-digit mobile number is required',
    path: ['phone'],
  });

const LoginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(160).optional(),
    email: z.string().trim().min(3).max(160).optional(),
    password: z.string().min(1).max(128),
    deviceId: z.string().trim().min(4).max(120).optional(),
    deviceName: z.string().trim().min(2).max(140).optional(),
    deviceType: DeviceTypeEnum.optional(),
  })
  .refine((v) => Boolean(v.identifier || v.email), {
    message: 'Email or mobile number is required',
    path: ['identifier'],
  });

const SignupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers'),
  emergencyContact: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit emergency contact mobile')
    .optional()
    .or(z.literal('')),
  occupationOrCollege: z.string().trim().max(160).optional(),
  accountType: z.enum(['RESIDENT', 'STAFF']).optional().default('RESIDENT'),
  deviceId: z.string().trim().min(4).max(120).optional(),
  deviceName: z.string().trim().min(2).max(140).optional(),
  deviceType: DeviceTypeEnum.optional(),
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128)
    .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers'),
});

const ForgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3).max(160),
});

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128)
    .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers'),
});

function inferDeviceMetadata(req: {
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}) {
  const rawDeviceId =
    typeof req.body?.deviceId === 'string' && req.body.deviceId.trim().length >= 4
      ? req.body.deviceId.trim()
      : `web-${crypto.randomBytes(12).toString('hex')}`;
  const rawType = req.body?.deviceType;
  const deviceType: 'WINDOWS_DESKTOP' | 'ANDROID_PWA' | 'WEB' =
    rawType === 'WINDOWS_DESKTOP' || rawType === 'ANDROID_PWA' || rawType === 'WEB'
      ? rawType
      : 'WEB';
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const deviceName =
    typeof req.body?.deviceName === 'string' && req.body.deviceName.trim().length >= 2
      ? req.body.deviceName.trim().slice(0, 140)
      : deviceType === 'WINDOWS_DESKTOP'
      ? 'Windows Desktop Terminal'
      : deviceType === 'ANDROID_PWA'
      ? 'Android Mobile PWA'
      : ua.includes('Windows')
      ? 'Windows Web Browser'
      : ua.includes('Android')
      ? 'Android Web Browser'
      : 'Web Console Browser';

  return { deviceId: rawDeviceId, deviceName, deviceType, userAgent: ua.slice(0, 300) };
}

function normalizePhoneCandidate(raw: string): string | null {
  const digits = raw.replace(/[\s\-+()]/g, '');
  const trimmed = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(trimmed) ? trimmed : null;
}

function buildUserResponse(
  user: {
    _id: unknown;
    name: string;
    email: string;
    phone: string;
    role: string;
    permissions?: string[];
    organizationId: unknown;
    primaryHostelId: unknown;
    hostelIds?: unknown[];
    approvalStatus?: string;
    emailVerified?: boolean;
    phoneVerified?: boolean;
  },
  hostel: { _id?: unknown; name?: string; location?: string } | null | undefined,
  deviceId: string
) {
  const role = user.role as UserRoleType;
  const primaryHostelId = hostel?._id ? String(hostel._id) : String(user.primaryHostelId);
  const perms = Array.isArray(user.permissions) ? [...user.permissions] : [];
  if (role === 'RESIDENT' && perms.includes('resident:self_service') && !perms.includes('residents:read')) {
    perms.push('residents:read');
  }
  return {
    id: String(user._id),
    name: user.name,
    fullName: user.name,
    email: user.email,
    phone: user.phone,
    role,
    roleName: role,
    roleLabel: ROLE_LABELS[role] ?? role,
    permissions: perms,
    organizationId: String(user.organizationId),
    hostelId: primaryHostelId,
    hostelIds:
      Array.isArray(user.hostelIds) && user.hostelIds.length > 0
        ? user.hostelIds.map((id) => String(id))
        : [String(user.primaryHostelId)],
    hostelName: hostel?.name || 'Sri Srinivasa Boys Hostel',
    hostelLocation: hostel?.location || 'Dilsukhnagar, Hyderabad',
    approvalStatus: user.approvalStatus || 'APPROVED',
    emailVerified: Boolean(user.emailVerified),
    phoneVerified: Boolean(user.phoneVerified),
    deviceId,
  };
}

router.get('/bootstrap-status', async (_req, res) => {
  if (!isMongoConfigured() || !isMongoConnected()) {
    res.json({
      dbConfigured: isMongoConfigured(),
      dbConnected: isMongoConnected(),
      needsInitialSetup: false,
    });
    return;
  }

  try {
    const userCount = await User.countDocuments({});
    res.json({
      dbConfigured: true,
      dbConnected: true,
      needsInitialSetup: userCount === 0,
    });
  } catch {
    res.status(503).json({
      dbConfigured: true,
      dbConnected: false,
      needsInitialSetup: false,
    });
  }
});

router.post('/setup', requireDatabase, validateBody(SetupSchema), async (req, res) => {
  try {
    const existingUsers = await User.countDocuments({});
    if (existingUsers > 0) {
      res.status(409).json({
        error: 'Initial admin setup is already completed. Please sign in with your credentials.',
      });
      return;
    }

    const body = req.body as z.infer<typeof SetupSchema>;
    const adminName = (body.name || body.fullName || '').trim();
    const adminPhone = (body.phone || body.mobile || '').trim();
    const email = body.email.toLowerCase();

    const org = await Organization.create({
      name: process.env.DEFAULT_ORG_NAME?.trim() || 'Sri Srinivasa Hospitality Group',
      code: 'SSHG-HYD',
      ownerEmail: email,
      plan: 'COMMERCIAL',
    });

    const hostel = await Hostel.create({
      organizationId: org._id,
      code: process.env.DEFAULT_HOSTEL_CODE?.trim() || 'SSBH-DILSUKHNAGAR',
      name: body.hostelName || process.env.DEFAULT_HOSTEL_NAME?.trim() || 'Sri Srinivasa Boys Hostel',
      location: body.location || process.env.DEFAULT_HOSTEL_LOCATION?.trim() || 'Dilsukhnagar, Hyderabad',
      capacity: body.capacity || Number(process.env.DEFAULT_HOSTEL_CAPACITY || 150),
    });

    const roleDocs = await Promise.all(
      USER_ROLES.map((roleName) =>
        Role.create({
          organizationId: org._id,
          name: roleName,
          permissions: ROLE_DEFAULT_PERMISSIONS[roleName],
          description: `${ROLE_LABELS[roleName]} role for ${hostel.name}`,
        })
      )
    );

    const superAdminRole = roleDocs.find((r) => r.name === 'SUPER_ADMIN')!;
    const passwordHash = await bcrypt.hash(body.password, 12);

    const user = await User.create({
      organizationId: org._id,
      hostelIds: [hostel._id],
      primaryHostelId: hostel._id,
      roleId: superAdminRole._id,
      role: 'SUPER_ADMIN',
      permissions: ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN,
      name: adminName,
      email,
      phone: adminPhone,
      passwordHash,
      isActive: true,
      emailVerified: true,
      phoneVerified: true,
      lastLoginAt: new Date(),
    });

    const { deviceId, deviceName, deviceType, userAgent } = inferDeviceMetadata(req);
    await Device.create({
      deviceId,
      organizationId: org._id,
      hostelId: hostel._id,
      userId: user._id,
      deviceName,
      deviceType,
      lastSeenAt: new Date(),
      isTrusted: true,
    });

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const sessionDoc = await Session.create({
      userId: user._id,
      organizationId: org._id,
      hostelId: hostel._id,
      deviceId,
      refreshTokenHash: hashOpaqueToken(rawRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      userAgent,
      ipAddress: req.ip || '',
    });

    await recordAuditLog({
      organizationId: String(org._id),
      hostelId: String(hostel._id),
      actorId: String(user._id),
      actorRole: 'SUPER_ADMIN',
      action: 'INITIAL_HOSTEL_SETUP',
      entityType: 'Hostel',
      entityId: String(hostel._id),
      deviceId,
      details: { hostelName: hostel.name, capacity: hostel.capacity },
      ipAddress: req.ip || '',
    });

    setRefreshCookie(req, res, rawRefreshToken, REFRESH_TTL_MS);

    const token = signAccessToken({
      userId: String(user._id),
      sessionId: String(sessionDoc._id),
      deviceId,
      organizationId: String(org._id),
    });

    res.status(201).json({
      token,
      expiresInSeconds: ACCESS_EXPIRES_SECONDS,
      deviceId,
      ...(deviceType === 'WINDOWS_DESKTOP' ? { refreshToken: rawRefreshToken } : {}),
      user: buildUserResponse(user, hostel, deviceId),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to initialize hostel admin.',
    });
  }
});

router.post('/signup', requireDatabase, authLimiter, validateBody(SignupSchema), async (req, res) => {
  try {
    const existingUsers = await User.countDocuments({});
    if (existingUsers === 0) {
      res.status(409).json({
        error: 'Hostel organization is not initialized yet. Complete initial Admin Setup first.',
      });
      return;
    }

    const hostel = await Hostel.findOne({ status: 'ACTIVE' }).sort({ createdAt: 1 });
    if (!hostel) {
      res.status(409).json({ error: 'No active hostel is configured for resident sign-up yet.' });
      return;
    }

    const body = req.body as z.infer<typeof SignupSchema>;
    const normalizedEmail = body.email.trim().toLowerCase();
    const normalizedPhone = body.phone.trim();

    const duplicateUser = await User.findOne({
      organizationId: hostel.organizationId,
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }],
    }).lean();

    if (duplicateUser) {
      res.status(409).json({
        error: 'An account with this email or mobile number already exists. Please sign in instead.',
      });
      return;
    }

    const residentRole = await Role.findOneAndUpdate(
      { organizationId: hostel.organizationId, name: 'RESIDENT' },
      {
        $setOnInsert: {
          permissions: ROLE_DEFAULT_PERMISSIONS.RESIDENT,
          description: `${ROLE_LABELS.RESIDENT} self-service portal role`,
        },
      },
      { upsert: true, new: true }
    );

    const passwordHash = await bcrypt.hash(body.password, 12);

    const requestedAccountType = body.accountType === 'STAFF' ? 'STAFF' : 'RESIDENT';

    const existingResident = await Resident.findOne({
      hostelId: hostel._id,
      mobile: normalizedPhone,
    });

    // Only pre-admitted ACTIVE residents matching their office mobile record activate immediately.
    // New unverified residents and all staff sign-up requests require administrator approval.
    const isPreAdmittedActiveResident =
      requestedAccountType === 'RESIDENT' && existingResident?.status === 'ACTIVE';
    const initialApprovalStatus = isPreAdmittedActiveResident ? 'APPROVED' : 'PENDING_APPROVAL';

    if (requestedAccountType === 'RESIDENT') {
      if (!existingResident) {
        const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        await Resident.create({
          organizationId: hostel.organizationId,
          hostelId: hostel._id,
          residentCode: `SSBH-${codeSuffix}`,
          fullName: body.name.trim(),
          mobile: normalizedPhone,
          emergencyContact:
            body.emergencyContact && /^[6-9]\d{9}$/.test(body.emergencyContact.trim())
              ? body.emergencyContact.trim()
              : normalizedPhone,
          email: normalizedEmail,
          occupationOrCollege: body.occupationOrCollege?.trim() || '',
          kycStatus: 'PENDING',
          status: 'ACTIVE',
          monthlyRent: 0,
          securityDeposit: 0,
        });
      } else if (!existingResident.email) {
        existingResident.email = normalizedEmail;
        await existingResident.save();
      }
    }

    const createdUser = await User.create({
      organizationId: hostel.organizationId,
      hostelIds: [hostel._id],
      primaryHostelId: hostel._id,
      roleId: residentRole._id,
      // Strictly enforce lowest-privilege RESIDENT role on self-registration regardless of request body
      role: 'RESIDENT',
      permissions: [...ROLE_DEFAULT_PERMISSIONS.RESIDENT],
      name: body.name.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      isActive: true,
      approvalStatus: initialApprovalStatus,
      requestedAccountType,
      emailVerified: false,
      phoneVerified: false,
      lastLoginAt: isPreAdmittedActiveResident ? new Date() : null,
    });

    const { deviceId, deviceName, deviceType, userAgent } = inferDeviceMetadata(req);

    await recordAuditLog({
      organizationId: String(hostel.organizationId),
      hostelId: String(hostel._id),
      actorId: String(createdUser._id),
      actorRole: 'RESIDENT',
      action: isPreAdmittedActiveResident
        ? 'RESIDENT_SELF_SIGNUP'
        : 'ACCOUNT_SIGNUP_PENDING_APPROVAL',
      entityType: 'User',
      entityId: String(createdUser._id),
      deviceId,
      details: { deviceType, deviceName, requestedAccountType, approvalStatus: initialApprovalStatus },
      ipAddress: req.ip || '',
    });

    if (!isPreAdmittedActiveResident) {
      res.status(201).json({
        requiresApproval: true,
        approvalStatus: 'PENDING_APPROVAL',
        requestedAccountType,
        message:
          requestedAccountType === 'STAFF'
            ? 'Your staff registration request has been submitted for administrator review and role assignment.'
            : 'Your registration request has been submitted and is pending administrator approval.',
        user: {
          id: String(createdUser._id),
          name: createdUser.name,
          email: createdUser.email,
          phone: createdUser.phone,
          requestedAccountType,
          approvalStatus: 'PENDING_APPROVAL',
        },
      });
      return;
    }

    await Device.findOneAndUpdate(
      { userId: createdUser._id, deviceId },
      {
        $set: {
          organizationId: hostel.organizationId,
          hostelId: hostel._id,
          deviceName,
          deviceType,
          lastSeenAt: new Date(),
          isTrusted: true,
        },
      },
      { upsert: true, new: true }
    );

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const sessionDoc = await Session.create({
      userId: createdUser._id,
      organizationId: hostel.organizationId,
      hostelId: hostel._id,
      deviceId,
      refreshTokenHash: hashOpaqueToken(rawRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      userAgent,
      ipAddress: req.ip || '',
    });

    setRefreshCookie(req, res, rawRefreshToken, REFRESH_TTL_MS);
    const token = signAccessToken({
      userId: String(createdUser._id),
      sessionId: String(sessionDoc._id),
      deviceId,
      organizationId: String(hostel.organizationId),
    });

    res.status(201).json({
      requiresApproval: false,
      approvalStatus: 'APPROVED',
      token,
      expiresInSeconds: ACCESS_EXPIRES_SECONDS,
      deviceId,
      ...(deviceType === 'WINDOWS_DESKTOP' ? { refreshToken: rawRefreshToken } : {}),
      user: buildUserResponse(createdUser, hostel, deviceId),
    });
  } catch (error) {
    const code = (error as { code?: number })?.code;
    res.status(code === 11000 ? 409 : 500).json({
      error:
        code === 11000
          ? 'An account with this email or mobile number already exists.'
          : error instanceof Error
          ? error.message
          : 'Registration failed.',
    });
  }
});

router.post('/login', requireDatabase, authLimiter, validateBody(LoginSchema), async (req, res) => {
  try {
    const body = req.body as z.infer<typeof LoginSchema>;
    const rawIdentifier = (body.identifier || body.email || '').trim();
    const phoneCandidate = normalizePhoneCandidate(rawIdentifier);

    const user = phoneCandidate
      ? await User.findOne({ phone: phoneCandidate })
      : await User.findOne({ email: rawIdentifier.toLowerCase() });

    if (!user) {
      res.status(401).json({ error: 'Invalid email/mobile or password.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'This account has been deactivated. Contact your hostel administrator.',
      });
      return;
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const remainingMins = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000));
      res.status(423).json({
        error: `Account temporarily locked due to repeated failed attempts. Try again in ${remainingMins} minute(s) or use Forgot Password.`,
      });
      return;
    }

    const matches = await bcrypt.compare(body.password, user.passwordHash);
    if (!matches) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        user.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        await user.save();
        await recordAuditLog({
          organizationId: String(user.organizationId),
          hostelId: String(user.primaryHostelId),
          actorId: String(user._id),
          actorRole: user.role,
          action: 'LOGIN_LOCKED',
          entityType: 'User',
          entityId: String(user._id),
          details: { failedLoginAttempts: user.failedLoginAttempts },
          ipAddress: req.ip || '',
        });
        res.status(423).json({
          error: 'Account locked for 15 minutes after 5 failed sign-in attempts.',
        });
        return;
      }

      await user.save();
      res.status(401).json({ error: 'Invalid email/mobile or password.' });
      return;
    }

    if (user.approvalStatus === 'PENDING_APPROVAL') {
      res.status(403).json({
        error: 'Your account is pending administrator approval. Please check back once approved.',
        code: 'ACCOUNT_PENDING_APPROVAL',
        approvalStatus: 'PENDING_APPROVAL',
        requestedAccountType: user.requestedAccountType || 'RESIDENT',
        userName: user.name,
      });
      return;
    }

    if (user.approvalStatus === 'REJECTED') {
      res.status(403).json({
        error:
          user.approvalRemarks ||
          'Your registration request was declined by the hostel administrator.',
        code: 'ACCOUNT_REJECTED',
        approvalStatus: 'REJECTED',
        approvalRemarks: user.approvalRemarks || '',
        userName: user.name,
      });
      return;
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await user.save();

    const { deviceId, deviceName, deviceType, userAgent } = inferDeviceMetadata(req);

    await Device.findOneAndUpdate(
      { userId: user._id, deviceId },
      {
        $set: {
          organizationId: user.organizationId,
          hostelId: user.primaryHostelId,
          deviceName,
          deviceType,
          lastSeenAt: new Date(),
          isTrusted: true,
        },
      },
      { upsert: true, new: true }
    );

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const sessionDoc = await Session.create({
      userId: user._id,
      organizationId: user.organizationId,
      hostelId: user.primaryHostelId,
      deviceId,
      refreshTokenHash: hashOpaqueToken(rawRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      userAgent,
      ipAddress: req.ip || '',
    });

    await recordAuditLog({
      organizationId: String(user.organizationId),
      hostelId: String(user.primaryHostelId),
      actorId: String(user._id),
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'Session',
      entityId: String(sessionDoc._id),
      deviceId,
      details: { deviceType, deviceName },
      ipAddress: req.ip || '',
    });

    const hostel = await Hostel.findById(user.primaryHostelId).lean();
    setRefreshCookie(req, res, rawRefreshToken, REFRESH_TTL_MS);

    const token = signAccessToken({
      userId: String(user._id),
      sessionId: String(sessionDoc._id),
      deviceId,
      organizationId: String(user.organizationId),
    });

    res.json({
      token,
      expiresInSeconds: ACCESS_EXPIRES_SECONDS,
      deviceId,
      ...(deviceType === 'WINDOWS_DESKTOP' ? { refreshToken: rawRefreshToken } : {}),
      user: buildUserResponse(
        user,
        hostel as { _id?: unknown; name?: string; location?: string } | null,
        deviceId
      ),
    });
  } catch {
    res.status(500).json({ error: 'Authentication failed due to server error.' });
  }
});

router.post('/refresh', requireDatabase, async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    res.status(403).json({ error: 'Forbidden: Cross-site refresh request blocked.' });
    return;
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[REFRESH_COOKIE_NAME];
  const bodyToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : '';
  const rawToken = cookieToken || bodyToken;

  if (!rawToken) {
    res.status(401).json({ error: 'No refresh token provided.' });
    return;
  }

  try {
    const tokenHash = hashOpaqueToken(rawToken);
    const session = await Session.findOne({ refreshTokenHash: tokenHash });

    if (!session) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Invalid refresh session.' });
      return;
    }

    // Refresh token replay detection: if a rotated/revoked token is replayed, revoke the entire device session family
    if (session.revokedAt) {
      await Session.updateMany(
        { userId: session.userId, deviceId: session.deviceId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      clearRefreshCookie(req, res);
      res.status(401).json({
        error: 'Session security alert: refresh token reuse detected. Please sign in again.',
      });
      return;
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    const [user, device] = await Promise.all([
      User.findById(session.userId),
      Device.findOne({ userId: session.userId, deviceId: session.deviceId }),
    ]);

    if (!user || !user.isActive || user.approvalStatus === 'PENDING_APPROVAL' || user.approvalStatus === 'REJECTED') {
      session.revokedAt = new Date();
      await session.save();
      clearRefreshCookie(req, res);
      res.status(403).json({
        error:
          user?.approvalStatus === 'PENDING_APPROVAL'
            ? 'Account is pending administrator approval.'
            : user?.approvalStatus === 'REJECTED'
            ? 'Account registration was declined.'
            : 'Account is disabled.',
      });
      return;
    }

    if (!device || !device.isTrusted) {
      session.revokedAt = new Date();
      await session.save();
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Device trust has been revoked.' });
      return;
    }

    // Rotate refresh token atomically on the active session
    const nextRawRefreshToken = crypto.randomBytes(48).toString('hex');
    session.refreshTokenHash = hashOpaqueToken(nextRawRefreshToken);
    session.expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    await session.save();

    device.lastSeenAt = new Date();
    await device.save();

    const hostel = await Hostel.findById(user.primaryHostelId).lean();
    setRefreshCookie(req, res, nextRawRefreshToken, REFRESH_TTL_MS);

    const token = signAccessToken({
      userId: String(user._id),
      sessionId: String(session._id),
      deviceId: session.deviceId,
      organizationId: String(user.organizationId),
    });

    res.json({
      token,
      expiresInSeconds: ACCESS_EXPIRES_SECONDS,
      deviceId: session.deviceId,
      ...(device.deviceType === 'WINDOWS_DESKTOP' ? { refreshToken: nextRawRefreshToken } : {}),
      user: buildUserResponse(
        user,
        hostel as { _id?: unknown; name?: string; location?: string } | null,
        session.deviceId
      ),
    });
  } catch {
    res.status(500).json({ error: 'Unable to refresh session.' });
  }
});

router.post('/logout', async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    res.status(403).json({ error: 'Forbidden: Cross-site logout request blocked.' });
    return;
  }

  try {
    if (isMongoConnected()) {
      const cookies = parseCookies(req);
      const rawRefresh =
        cookies[REFRESH_COOKIE_NAME] ||
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : '');

      let revokedSession = null;

      if (rawRefresh) {
        revokedSession = await Session.findOneAndUpdate(
          { refreshTokenHash: hashOpaqueToken(rawRefresh), revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { new: true }
        );
      } else if (req.headers.authorization?.startsWith('Bearer ')) {
        try {
          const decoded = jwt.verify(
            req.headers.authorization.slice(7).trim(),
            getJwtAccessSecret()
          ) as AccessTokenPayload;
          revokedSession = await Session.findOneAndUpdate(
            { _id: decoded.sessionId, userId: decoded.userId, revokedAt: null },
            { $set: { revokedAt: new Date() } },
            { new: true }
          );
        } catch {
          // Ignore expired token during logout
        }
      }

      if (revokedSession) {
        const user = await User.findById(revokedSession.userId).lean();
        if (user && 'role' in user) {
          await recordAuditLog({
            organizationId: String(revokedSession.organizationId),
            hostelId: String(revokedSession.hostelId),
            actorId: String(revokedSession.userId),
            actorRole: String(user.role),
            action: 'LOGOUT',
            entityType: 'Session',
            entityId: String(revokedSession._id),
            deviceId: revokedSession.deviceId,
            ipAddress: req.ip || '',
          });
        }
      }
    }
  } finally {
    clearRefreshCookie(req, res);
  }

  res.json({ ok: true });
});

router.post('/logout-all', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await Session.updateMany(
      { userId: req.auth!.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordAuditLog({
      organizationId: req.auth!.organizationId,
      hostelId: req.scopedHostelId!,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'LOGOUT_ALL_DEVICES',
      entityType: 'User',
      entityId: req.auth!.userId,
      deviceId: req.auth!.deviceId,
      details: { revokedCount: result.modifiedCount },
      ipAddress: req.ip || '',
    });

    clearRefreshCookie(req, res);
    res.json({ ok: true, revokedSessions: result.modifiedCount });
  } catch {
    res.status(500).json({ error: 'Failed to revoke all sessions.' });
  }
});

router.post(
  '/change-password',
  requireDatabase,
  requireAuth,
  validateBody(ChangePasswordSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body as z.infer<typeof ChangePasswordSchema>;
      const user = await User.findById(req.auth!.userId);
      if (!user || !user.isActive) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }

      const validCurrent = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!validCurrent) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }

      if (currentPassword === newPassword) {
        res.status(400).json({ error: 'New password must be different from your current password.' });
        return;
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      user.passwordResetTokenHash = null;
      user.passwordResetExpiresAt = null;
      await user.save();

      // Revoke all other active sessions so compromised devices lose access immediately
      await Session.updateMany(
        {
          userId: user._id,
          _id: { $ne: req.auth!.sessionId },
          revokedAt: null,
        },
        { $set: { revokedAt: new Date() } }
      );

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: String(user._id),
        deviceId: req.auth!.deviceId,
        ipAddress: req.ip || '',
      });

      res.json({
        ok: true,
        message: 'Password updated successfully. All other active device sessions were signed out.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to update password.' });
    }
  }
);

router.post(
  '/forgot-password',
  requireDatabase,
  authLimiter,
  validateBody(ForgotPasswordSchema),
  async (req, res) => {
    try {
      const { identifier } = req.body as z.infer<typeof ForgotPasswordSchema>;
      const phoneCandidate = normalizePhoneCandidate(identifier);
      const user = phoneCandidate
        ? await User.findOne({ phone: phoneCandidate, isActive: true })
        : await User.findOne({ email: identifier.toLowerCase(), isActive: true });

      let devResetToken: string | undefined;

      if (user) {
        const rawResetToken = crypto.randomBytes(24).toString('hex');
        user.passwordResetTokenHash = hashOpaqueToken(rawResetToken);
        user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
        await user.save();

        await recordAuditLog({
          organizationId: String(user.organizationId),
          hostelId: String(user.primaryHostelId),
          actorId: String(user._id),
          actorRole: user.role,
          action: 'PASSWORD_RESET_REQUESTED',
          entityType: 'User',
          entityId: String(user._id),
          ipAddress: req.ip || '',
        });

        if (process.env.NODE_ENV !== 'production' && !process.env.SMTP_HOST) {
          devResetToken = rawResetToken;
        }
      }

      res.json({
        ok: true,
        message:
          'If an active account matches that email or mobile number, password reset instructions have been issued (valid for 15 minutes).',
        ...(devResetToken ? { devResetToken } : {}),
      });
    } catch {
      res.status(500).json({ error: 'Failed to process password reset request.' });
    }
  }
);

router.post(
  '/reset-password',
  requireDatabase,
  authLimiter,
  validateBody(ResetPasswordSchema),
  async (req, res) => {
    try {
      const { token, newPassword } = req.body as z.infer<typeof ResetPasswordSchema>;
      const tokenHash = hashOpaqueToken(token);

      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
        isActive: true,
      });

      if (!user) {
        res.status(400).json({ error: 'Invalid or expired password reset token.' });
        return;
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      user.passwordResetTokenHash = null;
      user.passwordResetExpiresAt = null;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      await user.save();

      await Session.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );

      await recordAuditLog({
        organizationId: String(user.organizationId),
        hostelId: String(user.primaryHostelId),
        actorId: String(user._id),
        actorRole: user.role,
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'User',
        entityId: String(user._id),
        ipAddress: req.ip || '',
      });

      clearRefreshCookie(req, res);
      res.json({
        ok: true,
        message: 'Password reset complete. Please sign in with your new password.',
      });
    } catch {
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  }
);

router.get('/me', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await User.findById(req.auth!.userId).select('-passwordHash').lean();
    if (!user || !('name' in user)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const hostel = await Hostel.findById(req.scopedHostelId).lean();
    res.json({
      user: buildUserResponse(
        user as unknown as Parameters<typeof buildUserResponse>[0],
        hostel as { _id?: unknown; name?: string; location?: string } | null,
        req.auth!.deviceId
      ),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

const RequestLoginOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

const VerifyLoginOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  deviceId: z.string().trim().min(4).max(120).optional(),
  deviceName: z.string().trim().min(2).max(140).optional(),
  deviceType: DeviceTypeEnum.optional(),
});

router.post(
  '/otp/request-login',
  authLimiter,
  requireDatabase,
  validateBody(RequestLoginOtpSchema),
  async (req, res) => {
    try {
      const email = req.body.email.trim().toLowerCase();
      const user = (await User.findOne({ email }).lean()) as
        | { name?: string; approvalStatus?: string; isActive?: boolean }
        | null;

      if (!user) {
        res.status(404).json({ error: 'No account found with this email address.' });
        return;
      }
      if (user.approvalStatus === 'REJECTED') {
        res.status(403).json({ error: 'Your account application was rejected.' });
        return;
      }
      if (user.approvalStatus === 'PENDING') {
        res.status(403).json({ error: 'Your account is pending admin approval.' });
        return;
      }
      if (!user.isActive) {
        res.status(403).json({ error: 'Your account is currently suspended.' });
        return;
      }

      const now = new Date();
      const otp = String(crypto.randomInt(100000, 1000000));
      const secret = process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET || 'hms-email-otp-secret';
      const otpHash = crypto
        .createHmac('sha256', secret)
        .update(`${email}:LOGIN:${otp}`)
        .digest('hex');

      await EmailOtp.updateMany(
        { email, purpose: 'LOGIN', consumedAt: null },
        { $set: { consumedAt: now } }
      );
      await EmailOtp.create({
        email,
        purpose: 'LOGIN',
        otpHash,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
        consumedAt: null,
        lastSentAt: now,
        ipAddress: req.ip || '',
      });

      await sendEmail({
        to: email,
        subject: 'Your Sign-In OTP — Sri Srinivasa Boys Hostel',
        html: `<p>Hello <strong>${user.name || 'Resident'}</strong>,</p>
          <p>Use the 6-digit verification code below to sign in:</p>
          <div style="margin:18px 0;padding:16px;background:#F8F9F7;border:1px solid #E9ECE8;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#172B3A;">
            ${otp}
          </div>
          <p style="font-size:12px;color:#64748b;">This code expires in 5 minutes.</p>`,
      });

      res.json({
        ok: true,
        message: 'A 6-digit login OTP has been sent to your email.',
        cooldownSeconds: 45,
        expiresInSeconds: 300,
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      res.status(500).json({ error: e.message || 'Failed to send login OTP.' });
    }
  }
);

router.post(
  '/otp/verify-login',
  authLimiter,
  requireDatabase,
  validateBody(VerifyLoginOtpSchema),
  async (req, res) => {
    try {
      const email = req.body.email.trim().toLowerCase();
      const record = await EmailOtp.findOne({
        email,
        purpose: 'LOGIN',
        consumedAt: null,
      }).sort({ createdAt: -1 });

      if (!record) {
        res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
        return;
      }
      if (new Date() > new Date(record.expiresAt)) {
        record.consumedAt = new Date();
        await record.save();
        res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
        return;
      }

      const secret = process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET || 'hms-email-otp-secret';
      const candidateHash = crypto
        .createHmac('sha256', secret)
        .update(`${email}:LOGIN:${req.body.otp.trim()}`)
        .digest('hex');

      const a = Buffer.from(record.otpHash, 'hex');
      const b = Buffer.from(candidateHash, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        record.attempts += 1;
        if (record.attempts >= 5) record.consumedAt = new Date();
        await record.save();
        res.status(400).json({ error: 'Invalid OTP.' });
        return;
      }

      record.consumedAt = new Date();
      await record.save();

      const user = await User.findOne({ email });
      if (!user || !user.isActive || user.approvalStatus !== 'APPROVED') {
        res.status(403).json({ error: 'Account is not active or approved.' });
        return;
      }

      user.emailVerified = true;
      user.lastLoginAt = new Date();
      await user.save();

      const hostel = await Hostel.findById(user.primaryHostelId).lean();
      const deviceId = req.body.deviceId || `web-${crypto.randomUUID()}`;
      const deviceName = req.body.deviceName || 'Web Browser';
      const deviceType = req.body.deviceType || 'WEB';

      await Device.findOneAndUpdate(
        { userId: user._id, deviceId },
        {
          $set: {
            organizationId: user.organizationId,
            hostelId: user.primaryHostelId,
            deviceName,
            deviceType,
            lastSeenAt: new Date(),
            isRevoked: false,
          },
        },
        { upsert: true, new: true }
      );

      const refreshToken = crypto.randomBytes(48).toString('hex');
      const refreshTokenHash = hashOpaqueToken(refreshToken);
      const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

      const session = await Session.create({
        userId: user._id,
        organizationId: user.organizationId,
        hostelId: user.primaryHostelId,
        deviceId,
        refreshTokenHash,
        expiresAt,
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      });

      const accessToken = signAccessToken({
        userId: String(user._id),
        sessionId: String(session._id),
        organizationId: String(user.organizationId),
        role: user.role as UserRoleType,
        deviceId,
      });

      setRefreshCookie(req, res, refreshToken, REFRESH_TTL_MS);

      res.json({
        accessToken,
        expiresIn: ACCESS_EXPIRES_SECONDS,
        user: buildUserResponse(
          user as unknown as Parameters<typeof buildUserResponse>[0],
          hostel as { _id?: unknown; name?: string; location?: string } | null,
          deviceId
        ),
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      res.status(500).json({ error: e.message || 'Failed to verify login OTP.' });
    }
  }
);

router.post(
  '/otp/request-register',
  authLimiter,
  requireDatabase,
  async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const name = String(req.body?.name || 'Resident').trim();
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }

      const now = new Date();
      const otp = String(crypto.randomInt(100000, 1000000));
      const secret = process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET || 'hms-email-otp-secret';
      const otpHash = crypto
        .createHmac('sha256', secret)
        .update(`${email}:REGISTER:${otp}`)
        .digest('hex');

      await EmailOtp.updateMany(
        { email, purpose: 'REGISTER', consumedAt: null },
        { $set: { consumedAt: now } }
      );
      await EmailOtp.create({
        email,
        purpose: 'REGISTER',
        otpHash,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
        consumedAt: null,
        lastSentAt: now,
        ipAddress: req.ip || '',
      });

      await sendEmail({
        to: email,
        subject: 'Verify your email — Sri Srinivasa Boys Hostel',
        html: `<p>Hello <strong>${name}</strong>,</p>
          <p>Use the 6-digit verification code below to verify your email address:</p>
          <div style="margin:18px 0;padding:16px;background:#F8F9F7;border:1px solid #E9ECE8;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#172B3A;">
            ${otp}
          </div>
          <p style="font-size:12px;color:#64748b;">This code expires in 5 minutes.</p>`,
      });

      res.json({
        ok: true,
        message: 'A 6-digit verification OTP has been sent to your email.',
        cooldownSeconds: 45,
        expiresInSeconds: 300,
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      res.status(500).json({ error: e.message || 'Failed to send verification OTP.' });
    }
  }
);

router.post(
  '/otp/verify-register-code',
  authLimiter,
  requireDatabase,
  async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const otp = String(req.body?.otp || '').trim();
      if (!email || !/^\d{6}$/.test(otp)) {
        res.status(400).json({ error: 'Valid email and 6-digit OTP are required.' });
        return;
      }

      const record = await EmailOtp.findOne({
        email,
        purpose: 'REGISTER',
        consumedAt: null,
      }).sort({ createdAt: -1 });

      if (!record) {
        res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
        return;
      }
      if (new Date() > new Date(record.expiresAt)) {
        record.consumedAt = new Date();
        await record.save();
        res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
        return;
      }
      if (record.attempts >= 5) {
        record.consumedAt = new Date();
        await record.save();
        res.status(429).json({ error: 'Maximum OTP attempts reached. Request a new OTP.' });
        return;
      }

      const secret = process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET || 'hms-email-otp-secret';
      const candidateHash = crypto
        .createHmac('sha256', secret)
        .update(`${email}:REGISTER:${otp}`)
        .digest('hex');

      const a = Buffer.from(record.otpHash, 'hex');
      const b = Buffer.from(candidateHash, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        record.attempts += 1;
        if (record.attempts >= 5) record.consumedAt = new Date();
        await record.save();
        res.status(400).json({ error: 'Invalid OTP.' });
        return;
      }

      record.consumedAt = new Date();
      await record.save();
      res.json({ ok: true, verified: true });
    } catch (err: unknown) {
      const e = err as { message?: string };
      res.status(500).json({ error: e.message || 'Failed to verify OTP.' });
    }
  }
);

export default router;
