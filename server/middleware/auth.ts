import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/schema.js';
import { hashSessionToken } from '../lib/crypto.js';
import {
  hasHospitalPermission,
  normalizeHospitalStaffPermissions,
  type HospitalPermission,
  type HospitalStaffRole,
} from '../lib/hospitalPermissions.js';

export type UserRole = 'patient' | 'doctor' | 'hospital' | 'super_admin';

export interface AuthUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
  preferredLanguage: 'en' | 'te' | 'hi';
  isDemo: boolean;
  patientId?: string;
  doctorId?: string;
  hospitalIds: string[];
  hospitalStaffRole?: HospitalStaffRole;
  hospitalPermissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'caresync_session';

export function buildAuthUser(userId: string): AuthUser | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, email, phone, full_name, role_code, avatar_url, preferred_language, is_demo, is_active
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        email: string;
        phone: string | null;
        full_name: string;
        role_code: string;
        avatar_url: string | null;
        preferred_language: 'en' | 'te' | 'hi';
        is_demo: number;
        is_active: number;
      }
    | undefined;

  if (!row || row.is_active !== 1) return undefined;

  // Defensive mapping in case an unmigrated caller still passes legacy role codes
  const role: UserRole =
    row.role_code === 'hospital_admin' || row.role_code === 'receptionist'
      ? 'hospital'
      : (row.role_code as UserRole);

  const patientRow =
    role === 'patient'
      ? (db.prepare('SELECT id FROM patients WHERE user_id = ?').get(row.id) as { id: string } | undefined)
      : undefined;

  const doctorRow =
    role === 'doctor'
      ? (db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(row.id) as { id: string } | undefined)
      : undefined;

  const staffRows = db
    .prepare('SELECT hospital_id, staff_role, permissions_json FROM hospital_staff WHERE user_id = ? AND is_active = 1')
    .all(row.id) as Array<{ hospital_id: string; staff_role: string; permissions_json: string }>;

  const adminHospRows = db
    .prepare('SELECT id FROM hospitals WHERE admin_user_id = ?')
    .all(row.id) as Array<{ id: string }>;

  const hospitalIds = Array.from(
    new Set([...staffRows.map((r) => r.hospital_id), ...adminHospRows.map((r) => r.id)])
  );

  let hospitalStaffRole: HospitalStaffRole | undefined;
  let hospitalPermissions: string[] = [];

  if (role === 'hospital') {
    const isOwner = adminHospRows.length > 0 || staffRows.some((s) => s.staff_role === 'hospital_owner');
    const isAdmin = staffRows.some((s) => s.staff_role === 'hospital_admin');

    if (isOwner) {
      hospitalStaffRole = 'hospital_owner';
      hospitalPermissions = ['*'];
    } else if (isAdmin) {
      hospitalStaffRole = 'hospital_admin';
      hospitalPermissions = ['*'];
    } else if (staffRows.length > 0) {
      hospitalStaffRole = (staffRows[0].staff_role as HospitalStaffRole) || 'receptionist';
      const merged = new Set<string>();
      for (const sr of staffRows) {
        for (const p of normalizeHospitalStaffPermissions(sr.staff_role, sr.permissions_json, false)) {
          merged.add(p);
        }
      }
      hospitalPermissions = Array.from(merged);
    } else {
      // Unassigned hospital user with no active staff row gets strictly minimal non-admin scope
      hospitalStaffRole = 'staff';
      hospitalPermissions = [];
    }
  }

  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    fullName: row.full_name,
    role,
    avatarUrl: row.avatar_url,
    preferredLanguage: row.preferred_language,
    isDemo: row.is_demo === 1,
    patientId: patientRow?.id,
    doctorId: doctorRow?.id,
    hospitalIds,
    hospitalStaffRole,
    hospitalPermissions,
  };
}

export function resolveSessionUser(req: Request): AuthUser | undefined {
  const rawToken =
    (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);

  if (!rawToken) return undefined;

  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.user_id
       FROM user_sessions s
       WHERE s.token_hash = ?
         AND s.revoked_at IS NULL
         AND datetime(s.expires_at) > datetime('now')`
    )
    .get(tokenHash) as { user_id: string } | undefined;

  if (!row) return undefined;
  return buildAuthUser(row.user_id);
}

export function attachAuth(req: Request, _res: Response, next: NextFunction): void {
  req.authUser = resolveSessionUser(req);
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'Access forbidden for your role',
        requiredRoles: roles,
        currentRole: req.authUser.role,
      });
      return;
    }
    next();
  };
}

export function requireHospitalPermission(permission: HospitalPermission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.authUser.role !== 'hospital') {
      res.status(403).json({ error: 'Access forbidden: Hospital role required' });
      return;
    }
    if (!hasHospitalPermission(req.authUser.hospitalPermissions, permission)) {
      res.status(403).json({
        error: 'Insufficient hospital staff permissions',
        requiredPermission: permission,
        staffRole: req.authUser.hospitalStaffRole,
      });
      return;
    }
    next();
  };
}

// Simple in-memory sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests, please try again shortly.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}
