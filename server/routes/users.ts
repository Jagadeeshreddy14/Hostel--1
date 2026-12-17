import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Device, Hostel, Role, Session, User, USER_ROLES } from '../models/index.ts';
import {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  type UserRoleType,
} from '../security/permissions.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import { requireAuth, requirePermissions, type AuthenticatedRequest } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import { sendEmail } from '../services/emailService.ts';

const router = Router();
const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSIONS.map((p) => p.key));

const CreateUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Password must include both letters and numbers'),
  role: z.enum(USER_ROLES),
  permissions: z.array(z.string()).optional(),
  hostelIds: z.array(z.string()).optional(),
  primaryHostelId: z.string().optional(),
  isActive: z.boolean().optional(),
});

const UpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
    .optional(),
  role: z.enum(USER_ROLES).optional(),
  permissions: z.array(z.string()).optional(),
  hostelIds: z.array(z.string()).optional(),
  primaryHostelId: z.string().optional(),
  isActive: z.boolean().optional(),
  approvalStatus: z.enum(['APPROVED', 'PENDING_APPROVAL', 'REJECTED']).optional(),
  approvalRemarks: z.string().trim().max(300).optional(),
  unlockAccount: z.boolean().optional(),
});

const UpdateRoleSchema = z.object({
  permissions: z.array(z.string()).min(1),
  description: z.string().trim().max(240).optional(),
});

function sanitizePermissions(perms: string[] | undefined, fallbackRole: UserRoleType): string[] {
  if (!perms) return [...ROLE_DEFAULT_PERMISSIONS[fallbackRole]];
  return Array.from(new Set(perms.filter((p) => VALID_PERMISSION_SET.has(p))));
}

function serializeUser(u: Record<string, unknown>) {
  const role = String(u.role) as UserRoleType;
  return {
    id: String(u._id),
    _id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone,
    role,
    roleLabel: ROLE_LABELS[role] ?? role,
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    organizationId: String(u.organizationId),
    primaryHostelId: String(u.primaryHostelId),
    hostelIds: Array.isArray(u.hostelIds) ? u.hostelIds.map(String) : [String(u.primaryHostelId)],
    isActive: Boolean(u.isActive),
    approvalStatus: String(u.approvalStatus || 'APPROVED'),
    approvalRemarks: String(u.approvalRemarks || ''),
    requestedAccountType: String(u.requestedAccountType || ''),
    emailVerified: Boolean(u.emailVerified),
    phoneVerified: Boolean(u.phoneVerified),
    failedLoginAttempts: Number(u.failedLoginAttempts ?? 0),
    lockedUntil: u.lockedUntil ?? null,
    lastLoginAt: u.lastLoginAt ?? null,
    createdAt: u.createdAt ?? null,
  };
}

router.get('/permissions', requireAuth, (_req, res) => {
  res.json({
    permissions: ALL_PERMISSIONS,
    roles: USER_ROLES.map((role) => ({
      role,
      label: ROLE_LABELS[role],
      defaultPermissions: ROLE_DEFAULT_PERMISSIONS[role],
    })),
  });
});

router.get('/roles', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const dbRoles = await Role.find({ organizationId: req.auth!.organizationId }).lean();
    const roleMap = new Map(dbRoles.map((r) => [String(r.name), r]));

    const items = USER_ROLES.map((roleName) => {
      const existing = roleMap.get(roleName);
      return {
        role: roleName,
        label: ROLE_LABELS[roleName],
        permissions:
          existing && Array.isArray(existing.permissions)
            ? existing.permissions
            : ROLE_DEFAULT_PERMISSIONS[roleName],
        description:
          existing && 'description' in existing && existing.description
            ? existing.description
            : `${ROLE_LABELS[roleName]} standard access profile`,
      };
    });

    res.json({ items });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load roles.',
    });
  }
});

router.patch(
  '/roles/:roleName',
  requireDatabase,
  requireAuth,
  requirePermissions('roles:manage'),
  validateBody(UpdateRoleSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const roleName = String(req.params.roleName || '').toUpperCase() as UserRoleType;
      if (!USER_ROLES.includes(roleName)) {
        res.status(400).json({ error: 'Unknown role identifier.' });
        return;
      }

      if (roleName === 'SUPER_ADMIN' && req.auth!.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Only Super Admin can modify Super Admin permissions.' });
        return;
      }

      const { permissions, description } = req.body as z.infer<typeof UpdateRoleSchema>;
      const validPermissions = sanitizePermissions(permissions, roleName);

      const updated = await Role.findOneAndUpdate(
        { organizationId: req.auth!.organizationId, name: roleName },
        {
          $set: {
            permissions: validPermissions,
            ...(description !== undefined ? { description } : {}),
          },
        },
        { upsert: true, new: true }
      ).lean();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_ROLE_PERMISSIONS',
        entityType: 'Role',
        entityId: roleName,
        deviceId: req.auth!.deviceId,
        details: { permissionsCount: validPermissions.length },
        ipAddress: req.ip || '',
      });

      res.json({ role: updated });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update role template.',
      });
    }
  }
);

router.get(
  '/users',
  requireDatabase,
  requireAuth,
  requirePermissions('users:read'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const search = String(req.query.search ?? '').trim();
      const roleFilter = String(req.query.role ?? '').trim();
      const statusFilter = String(req.query.status ?? '').trim();

      const filter: Record<string, unknown> = {
        organizationId: req.auth!.organizationId,
      };

      if (req.auth!.roleName !== 'SUPER_ADMIN' && req.auth!.roleName !== 'HOSTEL_OWNER') {
        filter.hostelIds = req.scopedHostelId;
      } else if (req.query.hostelId) {
        filter.hostelIds = req.scopedHostelId;
      }

      if (roleFilter) filter.role = roleFilter;
      if (statusFilter === 'ACTIVE') filter.isActive = true;
      if (statusFilter === 'DISABLED') filter.isActive = false;
      if (statusFilter === 'PENDING_APPROVAL') filter.approvalStatus = 'PENDING_APPROVAL';
      if (statusFilter === 'REJECTED') filter.approvalStatus = 'REJECTED';

      if (search) {
        filter.$or = [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
        ];
      }

      const [users, hostels] = await Promise.all([
        User.find(filter)
          .select('-passwordHash -passwordResetTokenHash -passwordResetExpiresAt')
          .sort({ createdAt: -1 })
          .lean(),
        Hostel.find({ organizationId: req.auth!.organizationId }).select('_id name code').lean(),
      ]);

      res.json({
        items: users.map((u) => serializeUser(u as unknown as Record<string, unknown>)),
        hostels: hostels.map((h) => ({ _id: String(h._id), name: h.name, code: h.code })),
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load users.',
      });
    }
  }
);

router.post(
  '/users',
  requireDatabase,
  requireAuth,
  requirePermissions('users:manage'),
  validateBody(CreateUserSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as z.infer<typeof CreateUserSchema>;

      if (body.role === 'SUPER_ADMIN' && req.auth!.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({
          error: 'Forbidden: Only Super Admin can create another Super Admin account.',
        });
        return;
      }

      const requestedHostelIds =
        body.hostelIds && body.hostelIds.length > 0 ? body.hostelIds : [req.scopedHostelId!];
      if (req.auth!.roleName !== 'SUPER_ADMIN' && req.auth!.roleName !== 'HOSTEL_OWNER') {
        const unauthorizedHostel = requestedHostelIds.find(
          (id) => !req.auth!.hostelIds.includes(id)
        );
        if (unauthorizedHostel) {
          res.status(403).json({ error: 'Forbidden: Cannot assign user to an unassigned hostel.' });
          return;
        }
      }

      const primaryHostelId = body.primaryHostelId || requestedHostelIds[0] || req.scopedHostelId!;
      const validHostelCount = await Hostel.countDocuments({
        _id: { $in: requestedHostelIds },
        organizationId: req.auth!.organizationId,
      });
      if (validHostelCount === 0) {
        res.status(400).json({ error: 'Specified hostel does not belong to this organization.' });
        return;
      }

      const roleDoc = await Role.findOneAndUpdate(
        { organizationId: req.auth!.organizationId, name: body.role },
        {
          $setOnInsert: {
            permissions: ROLE_DEFAULT_PERMISSIONS[body.role],
            description: `${ROLE_LABELS[body.role]} role`,
          },
        },
        { upsert: true, new: true }
      );

      const permissions = sanitizePermissions(body.permissions, body.role);
      const passwordHash = await bcrypt.hash(body.password, 12);

      const created = await User.create({
        organizationId: req.auth!.organizationId,
        hostelIds: requestedHostelIds,
        primaryHostelId,
        roleId: roleDoc._id,
        role: body.role,
        permissions,
        name: body.name,
        email: body.email.toLowerCase(),
        phone: body.phone,
        passwordHash,
        isActive: body.isActive ?? true,
        emailVerified: true,
        phoneVerified: true,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_USER',
        entityType: 'User',
        entityId: String(created._id),
        deviceId: req.auth!.deviceId,
        details: { role: created.role, email: created.email },
        ipAddress: req.ip || '',
      });

      res.status(201).json({
        user: serializeUser(created.toObject() as unknown as Record<string, unknown>),
      });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) {
        res.status(409).json({
          error: 'A user with this email or mobile number already exists in the organization.',
        });
        return;
      }
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to create user.',
      });
    }
  }
);

router.get(
  '/users/:id',
  requireDatabase,
  requireAuth,
  requirePermissions('users:read'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const user = await User.findOne({
        _id: id,
        organizationId: req.auth!.organizationId,
      })
        .select('-passwordHash -passwordResetTokenHash -passwordResetExpiresAt')
        .lean();

      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      res.json({ user: serializeUser(user as unknown as Record<string, unknown>) });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load user.',
      });
    }
  }
);

router.patch(
  '/users/:id',
  requireDatabase,
  requireAuth,
  requirePermissions('users:manage'),
  validateBody(UpdateUserSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const existing = await User.findOne({
        _id: id,
        organizationId: req.auth!.organizationId,
      });
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const body = req.body as z.infer<typeof UpdateUserSchema>;

      if (body.role === 'SUPER_ADMIN' && req.auth!.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Forbidden: Cannot elevate user to Super Admin.' });
        return;
      }
      if (existing.role === 'SUPER_ADMIN' && req.auth!.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Forbidden: Only Super Admin can edit Super Admin accounts.' });
        return;
      }
      if (body.isActive === false && String(existing._id) === req.auth!.userId) {
        res.status(400).json({ error: 'You cannot deactivate your own currently signed-in account.' });
        return;
      }

      if (body.name !== undefined) existing.name = body.name;
      if (body.email !== undefined) existing.email = body.email.toLowerCase();
      if (body.phone !== undefined) existing.phone = body.phone;

      if (body.role !== undefined && body.role !== existing.role) {
        const roleDoc = await Role.findOneAndUpdate(
          { organizationId: req.auth!.organizationId, name: body.role },
          {
            $setOnInsert: {
              permissions: ROLE_DEFAULT_PERMISSIONS[body.role],
              description: `${ROLE_LABELS[body.role]} role`,
            },
          },
          { upsert: true, new: true }
        );
        existing.role = body.role;
        existing.roleId = roleDoc._id;
        if (!body.permissions) {
          existing.permissions = [...ROLE_DEFAULT_PERMISSIONS[body.role]];
        }
      }

      if (body.permissions !== undefined) {
        existing.permissions = sanitizePermissions(body.permissions, existing.role as UserRoleType);
      }

      if (body.hostelIds && body.hostelIds.length > 0) {
        existing.hostelIds = body.hostelIds.map((hid) => new mongoose.Types.ObjectId(hid));
        if (!body.primaryHostelId && !body.hostelIds.includes(String(existing.primaryHostelId))) {
          existing.primaryHostelId = new mongoose.Types.ObjectId(body.hostelIds[0]);
        }
      }

      if (body.primaryHostelId) {
        existing.primaryHostelId = new mongoose.Types.ObjectId(body.primaryHostelId);
      }

      if (body.unlockAccount) {
        existing.failedLoginAttempts = 0;
        existing.lockedUntil = null;
      }

      if (body.isActive !== undefined) {
        existing.isActive = body.isActive;
      }

      if (body.approvalStatus !== undefined) {
        existing.approvalStatus = body.approvalStatus;
        if (body.approvalStatus === 'APPROVED') {
          existing.isActive = true;
        }
      }

      if (body.approvalRemarks !== undefined) {
        existing.approvalRemarks = body.approvalRemarks;
      }

      await existing.save();

      if (body.approvalStatus === 'APPROVED' && existing.email) {
        const portalUrl = `${process.env.APP_URL || 'http://localhost:3000'}/login`;
        await sendEmail({
          to: existing.email,
          subject: 'Account Approved — Your Portal Login Details',
          html: `<p>Hello <strong>${existing.name}</strong>,</p>
            <p>Your hostel portal account has been approved and is now <strong>Active</strong>.</p>
            <p><strong>Registered Email:</strong> ${existing.email}<br/>
            <strong>Sign-In Method:</strong> Passwordless Email OTP (6-digit code)<br/>
            <strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
            <p>Visit the login page, enter your registered email, and click <strong>Send OTP</strong> to sign in.</p>`,
        }).catch(() => undefined);
      } else if (body.approvalStatus === 'REJECTED' && existing.email) {
        await sendEmail({
          to: existing.email,
          subject: 'Registration Status Update',
          html: `<p>Hello <strong>${existing.name}</strong>,</p>
            <p>Your hostel portal registration request could not be approved at this time.</p>
            ${body.approvalRemarks ? `<p><strong>Reason:</strong> ${body.approvalRemarks}</p>` : ''}
            <p>Please contact the hostel office for further assistance.</p>`,
        }).catch(() => undefined);
      }

      if (existing.isActive === false || existing.approvalStatus === 'REJECTED') {
        await Session.updateMany(
          { userId: existing._id, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_USER',
        entityType: 'User',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        details: {
          role: existing.role,
          isActive: existing.isActive,
          unlocked: Boolean(body.unlockAccount),
        },
        ipAddress: req.ip || '',
      });

      res.json({
        user: serializeUser(existing.toObject() as unknown as Record<string, unknown>),
      });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) {
        res.status(409).json({ error: 'Email or mobile number already assigned to another user.' });
        return;
      }
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update user.',
      });
    }
  }
);

router.delete(
  '/users/:id',
  requireDatabase,
  requireAuth,
  requirePermissions('users:manage'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      if (id === req.auth!.userId) {
        res.status(400).json({ error: 'You cannot deactivate your own currently active account.' });
        return;
      }

      const existing = await User.findOne({
        _id: id,
        organizationId: req.auth!.organizationId,
      });
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      if (existing.role === 'SUPER_ADMIN' && req.auth!.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Forbidden: Only Super Admin can deactivate Super Admin.' });
        return;
      }

      existing.isActive = false;
      await existing.save();

      if (body.approvalStatus === 'APPROVED' && existing.email) {
        const portalUrl = `${process.env.APP_URL || 'http://localhost:3000'}/login`;
        await sendEmail({
          to: existing.email,
          subject: 'Account Approved — Your Portal Login Details',
          html: `<p>Hello <strong>${existing.name}</strong>,</p>
            <p>Your hostel portal account has been approved and is now <strong>Active</strong>.</p>
            <p><strong>Registered Email:</strong> ${existing.email}<br/>
            <strong>Sign-In Method:</strong> Passwordless Email OTP (6-digit code)<br/>
            <strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
            <p>Visit the login page, enter your registered email, and click <strong>Send OTP</strong> to sign in.</p>`,
        }).catch(() => undefined);
      } else if (body.approvalStatus === 'REJECTED' && existing.email) {
        await sendEmail({
          to: existing.email,
          subject: 'Registration Status Update',
          html: `<p>Hello <strong>${existing.name}</strong>,</p>
            <p>Your hostel portal registration request could not be approved at this time.</p>
            ${body.approvalRemarks ? `<p><strong>Reason:</strong> ${body.approvalRemarks}</p>` : ''}
            <p>Please contact the hostel office for further assistance.</p>`,
        }).catch(() => undefined);
      }

      await Promise.all([
        Session.updateMany(
          { userId: existing._id, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        ),
        Device.updateMany({ userId: existing._id }, { $set: { isTrusted: false } }),
      ]);

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'DEACTIVATE_USER',
        entityType: 'User',
        entityId: String(existing._id),
        deviceId: req.auth!.deviceId,
        details: { email: existing.email },
        ipAddress: req.ip || '',
      });

      res.json({ ok: true, id: String(existing._id), isActive: false });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to deactivate user.',
      });
    }
  }
);

router.get('/devices', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const canManageAll =
      req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('devices:manage');

    const deviceFilter = canManageAll
      ? { organizationId: req.auth!.organizationId, hostelId: req.scopedHostelId }
      : { userId: req.auth!.userId };

    const sessionFilter = canManageAll
      ? { organizationId: req.auth!.organizationId, hostelId: req.scopedHostelId }
      : { userId: req.auth!.userId };

    const [devices, sessions] = await Promise.all([
      Device.find(deviceFilter)
        .populate('userId', 'name email phone role')
        .sort({ lastSeenAt: -1 })
        .lean(),
      Session.find(sessionFilter)
        .populate('userId', 'name email role')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    res.json({
      currentDeviceId: req.auth!.deviceId,
      currentSessionId: req.auth!.sessionId,
      devices,
      sessions: sessions.map((s) => ({
        _id: String(s._id),
        userId: s.userId,
        deviceId: s.deviceId,
        expiresAt: s.expiresAt,
        revokedAt: s.revokedAt,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt,
        isActive: !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now(),
      })),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load devices and sessions.',
    });
  }
});

router.delete('/devices/:id', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ error: 'Invalid device record ID.' });
      return;
    }

    const device = await Device.findOne({
      _id: id,
      organizationId: req.auth!.organizationId,
    });
    if (!device) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }

    const canManageAll =
      req.auth!.roleName === 'SUPER_ADMIN' || req.auth!.permissions.includes('devices:manage');

    if (String(device.userId) !== req.auth!.userId && !canManageAll) {
      res.status(403).json({ error: 'Forbidden: Cannot revoke another user’s device.' });
      return;
    }

    device.isTrusted = false;
    await device.save();

    const sessionRes = await Session.updateMany(
      { userId: device.userId, deviceId: device.deviceId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordAuditLog({
      organizationId: req.auth!.organizationId,
      hostelId: req.scopedHostelId!,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'REVOKE_DEVICE_TRUST',
      entityType: 'Device',
      entityId: device.deviceId,
      deviceId: req.auth!.deviceId,
      details: {
        targetUserId: String(device.userId),
        deviceName: device.deviceName,
        revokedSessions: sessionRes.modifiedCount,
      },
      ipAddress: req.ip || '',
    });

    res.json({
      ok: true,
      deviceId: device.deviceId,
      revokedSessions: sessionRes.modifiedCount,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to revoke device.',
    });
  }
});

export default router;
