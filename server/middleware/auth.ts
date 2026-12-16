import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Device, Session, User } from '../models/index.ts';
import type { PermissionKey, UserRoleType } from '../security/permissions.ts';

const EPHEMERAL_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');

export const REFRESH_COOKIE_NAME = 'hms_refresh_token';

export function getJwtAccessSecret(): string {
  return process.env.JWT_ACCESS_SECRET?.trim() || EPHEMERAL_ACCESS_SECRET;
}

export function getJwtRefreshSecret(): string {
  return process.env.JWT_REFRESH_SECRET?.trim() || EPHEMERAL_REFRESH_SECRET;
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface AccessTokenPayload {
  userId: string;
  sessionId: string;
  deviceId: string;
  organizationId: string;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  deviceId: string;
  organizationId: string;
  hostelId: string;
  hostelIds: string[];
  roleName: UserRoleType;
  permissions: string[];
  fullName: string;
  email: string;
  phone: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
  scopedHostelId?: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, getJwtAccessSecret(), {
    expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '15m') as jwt.SignOptions['expiresIn'],
  });
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function setRefreshCookie(req: Request, res: Response, rawToken: string, maxAgeMs: number): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/api/auth',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];

  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'Path=/api/auth',
    'HttpOnly',
    'Max-Age=0',
  ];

  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyCookieCsrf(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest' || req.headers['x-hms-client']) {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (!origin || !host) return true;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, getJwtAccessSecret()) as AccessTokenPayload;

    // Validate against authoritative server-side session, trusted device, and active user record
    const [session, user, device] = await Promise.all([
      Session.findOne({
        _id: decoded.sessionId,
        userId: decoded.userId,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).lean(),
      User.findById(decoded.userId).lean(),
      Device.findOne({
        userId: decoded.userId,
        deviceId: decoded.deviceId,
        isTrusted: true,
      }).lean(),
    ]);

    if (!session) {
      res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
      return;
    }

    if (!user || !('isActive' in user) || !user.isActive) {
      res.status(403).json({ error: 'Account is disabled. Contact your hostel administrator.' });
      return;
    }

    if (user.approvalStatus === 'PENDING_APPROVAL') {
      res.status(403).json({ error: 'Account is pending administrator approval.' });
      return;
    }

    if (user.approvalStatus === 'REJECTED') {
      res.status(403).json({ error: 'Account registration was declined by administrator.' });
      return;
    }

    if (!device) {
      res.status(401).json({ error: 'Device trust revoked. Please re-authenticate.' });
      return;
    }

    const hostelIds = Array.isArray(user.hostelIds)
      ? user.hostelIds.map((h: unknown) => String(h))
      : [String(user.primaryHostelId)];
    const primaryHostelId = String(user.primaryHostelId);

    const rawPerms = Array.isArray(user.permissions) ? [...user.permissions] : [];
    if (user.role === 'RESIDENT' && rawPerms.includes('resident:self_service') && !rawPerms.includes('residents:read')) {
      rawPerms.push('residents:read');
    }

    req.auth = {
      userId: String(user._id),
      sessionId: String(session._id),
      deviceId: decoded.deviceId,
      organizationId: String(user.organizationId),
      hostelId: primaryHostelId,
      hostelIds,
      roleName: user.role as UserRoleType,
      permissions: rawPerms,
      fullName: user.name,
      email: user.email,
      phone: user.phone,
    };

    // Never blindly trust client-supplied hostelId: validate against server-side user record
    const requestedHostelId =
      typeof req.query.hostelId === 'string' && req.query.hostelId.trim()
        ? req.query.hostelId.trim()
        : null;

    if (requestedHostelId && requestedHostelId !== primaryHostelId) {
      const canSwitchHostel =
        req.auth.roleName === 'SUPER_ADMIN' ||
        (req.auth.roleName === 'HOSTEL_OWNER' && hostelIds.includes(requestedHostelId));

      if (!canSwitchHostel) {
        res.status(403).json({
          error: 'Forbidden: Cross-hostel access denied for this account.',
        });
        return;
      }
      req.scopedHostelId = requestedHostelId;
    } else {
      req.scopedHostelId = primaryHostelId;
    }

    // Update lastSeenAt passively when stale > 60s
    const lastSeenMs = device && 'lastSeenAt' in device && device.lastSeenAt
      ? new Date(device.lastSeenAt as Date).getTime()
      : 0;
    if (Date.now() - lastSeenMs > 60_000) {
      void Device.updateOne(
        { _id: device._id },
        { $set: { lastSeenAt: new Date() } }
      ).exec();
    }

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireRoles(...allowedRoles: UserRoleType[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.auth.roleName)) {
      res.status(403).json({
        error: `Forbidden: Role ${req.auth.roleName} is not authorized for this action.`,
      });
      return;
    }
    next();
  };
}

export function requirePermissions(...requiredPerms: PermissionKey[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.auth.roleName === 'SUPER_ADMIN') {
      next();
      return;
    }
    const userPerms = new Set(req.auth.permissions);
    const missing = requiredPerms.filter((p) => !userPerms.has(p));
    if (missing.length > 0) {
      res.status(403).json({
        error: `Forbidden: Missing required permission (${missing.join(', ')}).`,
      });
      return;
    }
    next();
  };
}
