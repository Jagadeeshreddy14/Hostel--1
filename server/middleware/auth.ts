import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRoleType } from '../models/tenancy.ts';

const EPHEMERAL_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtAccessSecret(): string {
  return process.env.JWT_ACCESS_SECRET?.trim() || EPHEMERAL_ACCESS_SECRET;
}

export interface AuthContext {
  userId: string;
  organizationId: string;
  hostelId: string;
  roleName: UserRoleType;
  fullName: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
  scopedHostelId?: string;
}

export function signAccessToken(payload: AuthContext): string {
  return jwt.sign(payload, getJwtAccessSecret(), {
    expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '15m') as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, getJwtAccessSecret()) as AuthContext;
    req.auth = decoded;

    // Enforce hostel-specific isolation: only SUPER_ADMIN can switch hostel within organization
    const requestedHostelId =
      typeof req.query.hostelId === 'string' && req.query.hostelId.trim()
        ? req.query.hostelId.trim()
        : null;

    if (requestedHostelId && requestedHostelId !== decoded.hostelId) {
      if (decoded.roleName !== 'SUPER_ADMIN') {
        res.status(403).json({
          error: 'Forbidden: Cross-hostel access is restricted to Super Admin.',
        });
        return;
      }
      req.scopedHostelId = requestedHostelId;
    } else {
      req.scopedHostelId = decoded.hostelId;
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
