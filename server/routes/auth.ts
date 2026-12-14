import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Hostel, Organization, Role, User, USER_ROLES } from '../models/index.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import { validateBody } from '../middleware/validate.ts';
import {
  requireAuth,
  signAccessToken,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import { isMongoConfigured, isMongoConnected } from '../db/connection.ts';

const router = Router();

const SetupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(8).max(128),
  hostelName: z.string().trim().min(2).max(140).optional(),
  location: z.string().trim().min(2).max(200).optional(),
  capacity: z.number().int().min(10).max(5000).optional(),
});

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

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

    const { fullName, email, mobile, password, hostelName, location, capacity } = req.body as z.infer<
      typeof SetupSchema
    >;

    const org = await Organization.create({
      name: process.env.DEFAULT_ORG_NAME?.trim() || 'Sri Srinivasa Hospitality Group',
      code: 'SSHG-HYD',
      ownerEmail: email.toLowerCase(),
      plan: 'COMMERCIAL',
    });

    const hostel = await Hostel.create({
      organizationId: org._id,
      code: process.env.DEFAULT_HOSTEL_CODE?.trim() || 'SSBH-DILSUKHNAGAR',
      name: hostelName || process.env.DEFAULT_HOSTEL_NAME?.trim() || 'Sri Srinivasa Boys Hostel',
      location: location || process.env.DEFAULT_HOSTEL_LOCATION?.trim() || 'Dilsukhnagar, Hyderabad',
      capacity: capacity || Number(process.env.DEFAULT_HOSTEL_CAPACITY || 150),
    });

    const roleDocs = await Promise.all(
      USER_ROLES.map((roleName) =>
        Role.create({
          organizationId: org._id,
          name: roleName,
          permissions: roleName === 'SUPER_ADMIN' || roleName === 'HOSTEL_ADMIN' ? ['*'] : [roleName],
          description: `${roleName} role for ${hostel.name}`,
        })
      )
    );

    const superAdminRole = roleDocs.find((r) => r.name === 'SUPER_ADMIN')!;
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      organizationId: org._id,
      hostelId: hostel._id,
      roleId: superAdminRole._id,
      roleName: 'SUPER_ADMIN',
      fullName,
      email: email.toLowerCase(),
      mobile,
      passwordHash,
      lastLoginAt: new Date(),
    });

    await recordAuditLog({
      organizationId: String(org._id),
      hostelId: String(hostel._id),
      actorId: String(user._id),
      actorRole: 'SUPER_ADMIN',
      action: 'INITIAL_HOSTEL_SETUP',
      entityType: 'Hostel',
      entityId: String(hostel._id),
      details: { hostelName: hostel.name, capacity: hostel.capacity },
      ipAddress: req.ip || '',
    });

    const token = signAccessToken({
      userId: String(user._id),
      organizationId: String(org._id),
      hostelId: String(hostel._id),
      roleName: 'SUPER_ADMIN',
      fullName: user.fullName,
      email: user.email,
    });

    res.status(201).json({
      token,
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        roleName: user.roleName,
        organizationId: String(org._id),
        hostelId: String(hostel._id),
        hostelName: hostel.name,
        hostelLocation: hostel.location,
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to initialize hostel admin.',
    });
  }
});

router.post('/login', requireDatabase, validateBody(LoginSchema), async (req, res) => {
  try {
    const { email, password } = req.body as z.infer<typeof LoginSchema>;
    const user = await User.findOne({ email: email.toLowerCase(), isActive: true });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const hostel = await Hostel.findById(user.hostelId).lean();
    const token = signAccessToken({
      userId: String(user._id),
      organizationId: String(user.organizationId),
      hostelId: String(user.hostelId),
      roleName: user.roleName,
      fullName: user.fullName,
      email: user.email,
    });

    res.json({
      token,
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        roleName: user.roleName,
        organizationId: String(user.organizationId),
        hostelId: String(user.hostelId),
        hostelName: hostel && 'name' in hostel ? hostel.name : 'Sri Srinivasa Boys Hostel',
        hostelLocation: hostel && 'location' in hostel ? hostel.location : 'Dilsukhnagar, Hyderabad',
      },
    });
  } catch {
    res.status(500).json({ error: 'Authentication failed due to server error.' });
  }
});

router.get('/me', requireDatabase, requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await User.findById(req.auth!.userId).select('-passwordHash').lean();
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const hostel = await Hostel.findById(req.scopedHostelId).lean();
    res.json({
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        roleName: user.roleName,
        organizationId: String(user.organizationId),
        hostelId: String(req.scopedHostelId),
        hostelName: hostel && 'name' in hostel ? hostel.name : 'Sri Srinivasa Boys Hostel',
        hostelLocation: hostel && 'location' in hostel ? hostel.location : 'Dilsukhnagar, Hyderabad',
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

export default router;
