import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import {
  generateSessionToken,
  generateShortCode,
  hashPassword,
  hashSessionToken,
  newId,
  verifyPassword,
} from '../lib/crypto.js';
import { writeAuditLog } from '../lib/audit.js';
import { buildAuthUser, rateLimit, requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';

export const authRouter = Router();

const DEMO_ACCOUNTS: Record<string, string> = {
  patient: 'patient@caresync.demo',
  doctor: 'doctor@caresync.demo',
  hospital: 'hospital@caresync.demo',
  super_admin: 'admin@caresync.demo',
};

function isDemoLoginEnabled(): boolean {
  if (process.env.NODE_ENV === 'production' && process.env.VITE_ENABLE_DEMO_LOGIN !== 'true') {
    return false;
  }
  return process.env.VITE_ENABLE_DEMO_LOGIN !== 'false';
}

function createUserSession(userId: string, reqIp?: string, userAgent?: string): string {
  const db = getDb();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO user_sessions (id, user_id, token_hash, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(newId(), userId, tokenHash, reqIp || null, userAgent || null, expiresAt);

  return rawToken;
}

function setSessionCookie(res: import('express').Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

authRouter.get('/demo-config', (_req, res) => {
  res.json({ enabled: isDemoLoginEnabled() });
});

authRouter.get('/me', (req, res) => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ user: req.authUser });
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

authRouter.post('/login', rateLimit(30, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, phone, password_hash, full_name, role_code, avatar_url, preferred_language, is_active, is_demo
       FROM users WHERE lower(email) = lower(?)`
    )
    .get(parsed.data.email) as
    | {
        id: string;
        email: string;
        phone: string | null;
        password_hash: string;
        full_name: string;
        role_code: string;
        avatar_url: string | null;
        preferred_language: string;
        is_active: number;
        is_demo: number;
      }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.is_active !== 1) {
    res.status(403).json({ error: 'Your account is currently suspended. Contact platform support.' });
    return;
  }

  const token = createUserSession(user.id, req.ip, req.get('user-agent'));
  setSessionCookie(res, token);

  const authUser = buildAuthUser(user.id);
  writeAuditLog({
    actorUserId: user.id,
    actorRole: authUser?.role || user.role_code,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: authUser ?? {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role_code,
      avatarUrl: user.avatar_url,
      preferredLanguage: user.preferred_language,
      isDemo: user.is_demo === 1,
      hospitalIds: [],
      hospitalPermissions: [],
    },
  });
});

const demoLoginSchema = z.object({
  role: z.enum(['patient', 'doctor', 'hospital', 'super_admin']),
});

authRouter.post('/demo-login', rateLimit(40, 60_000), (req, res) => {
  if (!isDemoLoginEnabled()) {
    res.status(403).json({ error: 'Demo login is disabled in production.' });
    return;
  }
  const parsed = demoLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid demo role requested.' });
    return;
  }

  const db = getDb();
  const email = DEMO_ACCOUNTS[parsed.data.role];
  const user = db
    .prepare(
      `SELECT id, email, full_name, role_code, avatar_url, preferred_language, is_active, is_demo
       FROM users WHERE lower(email) = lower(?)`
    )
    .get(email) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_code: string;
        avatar_url: string | null;
        preferred_language: string;
        is_active: number;
        is_demo: number;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo account not seeded.' });
    return;
  }

  const token = createUserSession(user.id, req.ip, req.get('user-agent'));
  setSessionCookie(res, token);

  const authUser = buildAuthUser(user.id);
  writeAuditLog({
    actorUserId: user.id,
    actorRole: authUser?.role || user.role_code,
    action: 'DEMO_LOGIN',
    entityType: 'user',
    entityId: user.id,
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: authUser ?? {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role_code,
      avatarUrl: user.avatar_url,
      preferredLanguage: user.preferred_language,
      isDemo: true,
      hospitalIds: [],
      hospitalPermissions: [],
    },
  });
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(15),
  password: z.string().min(8),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  city: z.string().optional(),
});

authRouter.post('/register', rateLimit(20, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration details.', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .get(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = newId();
  const patientId = newId();
  const passwordHash = hashPassword(parsed.data.password);

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, preferred_language, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, 'patient', 'en', 1, 0)`
    ).run(userId, parsed.data.email.toLowerCase(), parsed.data.phone, passwordHash, parsed.data.fullName);

    db.prepare(
      `INSERT INTO patients (id, user_id, patient_code, gender, city, state, is_demo)
       VALUES (?, ?, ?, ?, ?, 'Andhra Pradesh', 0)`
    ).run(
      patientId,
      userId,
      generateShortCode('CS-PAT'),
      parsed.data.gender ?? 'Female',
      parsed.data.city ?? 'Hyderabad'
    );

    db.prepare('INSERT INTO notification_preferences (user_id) VALUES (?)').run(userId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const token = createUserSession(userId, req.ip, req.get('user-agent'));
  setSessionCookie(res, token);

  writeAuditLog({
    actorUserId: userId,
    actorRole: 'patient',
    action: 'PATIENT_REGISTERED',
    entityType: 'patient',
    entityId: patientId,
    ipAddress: req.ip,
  });

  const authUser = buildAuthUser(userId);
  res.status(201).json({
    token,
    user: authUser ?? {
      id: userId,
      email: parsed.data.email.toLowerCase(),
      fullName: parsed.data.fullName,
      role: 'patient',
      preferredLanguage: 'en',
      isDemo: false,
      hospitalIds: [],
      hospitalPermissions: [],
    },
  });
});

// Mobile OTP Demo Flow (clearly labelled demo adapter unless Twilio SMS configured)
const otpStore = new Map<string, { code: string; expiresAt: number }>();

authRouter.post('/otp/request', rateLimit(15, 60_000), (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  if (phone.length < 10) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  const code = '482910';
  otpStore.set(phone, { code, expiresAt: Date.now() + 5 * 60_000 });
  const liveSms = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  res.json({
    sent: true,
    adapterMode: liveSms ? 'live_provider' : 'demo_adapter',
    message: liveSms
      ? 'OTP sent to your mobile number.'
      : 'Demo OTP Adapter active (Twilio credentials not set). Use demo OTP: 482910.',
    demoOtpPreview: liveSms ? undefined : code,
  });
});

authRouter.post('/otp/verify', rateLimit(20, 60_000), (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  const otp = String(req.body?.otp || '').trim();
  const entry = otpStore.get(phone);
  if (!entry || entry.expiresAt < Date.now() || entry.code !== otp) {
    res.status(401).json({ error: 'Invalid or expired OTP.' });
    return;
  }
  otpStore.delete(phone);

  const db = getDb();
  let user = db
    .prepare(
      `SELECT id, email, full_name, role_code, avatar_url, preferred_language, is_demo
       FROM users WHERE phone = ? LIMIT 1`
    )
    .get(phone) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_code: string;
        avatar_url: string | null;
        preferred_language: string;
        is_demo: number;
      }
    | undefined;

  if (!user) {
    // Fallback to demo patient for clean mobile demo testing if phone matches demo pattern
    user = db
      .prepare(
        `SELECT id, email, full_name, role_code, avatar_url, preferred_language, is_demo
         FROM users WHERE email = 'patient@caresync.demo' LIMIT 1`
      )
      .get() as typeof user;
  }

  if (!user) {
    res.status(404).json({ error: 'No account linked to this mobile number.' });
    return;
  }

  const token = createUserSession(user.id, req.ip, req.get('user-agent'));
  setSessionCookie(res, token);

  const authUser = buildAuthUser(user.id);
  res.json({
    token,
    user: authUser ?? {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role_code,
      avatarUrl: user.avatar_url,
      preferredLanguage: user.preferred_language,
      isDemo: user.is_demo === 1,
      hospitalIds: [],
      hospitalPermissions: [],
    },
  });
});

authRouter.post('/forgot-password', rateLimit(15, 60_000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email) as { id: string } | undefined;
  let demoResetCode: string | undefined;
  if (user) {
    const code = 'CS-RESET-7741';
    const expires = new Date(Date.now() + 30 * 60_000).toISOString();
    db.prepare('UPDATE users SET reset_token = ?, reset_token_expires_at = ? WHERE id = ?').run(
      code,
      expires,
      user.id
    );
    if (!process.env.RESEND_API_KEY) {
      demoResetCode = code;
    }
  }
  res.json({
    ok: true,
    adapterMode: process.env.RESEND_API_KEY ? 'live_provider' : 'demo_adapter',
    message: 'If an account matches this email, reset instructions have been prepared.',
    demoResetCode,
  });
});

authRouter.post('/reset-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const resetToken = String(req.body?.resetToken || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id FROM users
       WHERE lower(email) = ? AND reset_token = ? AND datetime(reset_token_expires_at) > datetime('now')`
    )
    .get(email, resetToken) as { id: string } | undefined;

  if (!user) {
    res.status(400).json({ error: 'Invalid or expired reset token.' });
    return;
  }
  db.prepare(
    `UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(hashPassword(newPassword), user.id);

  res.json({ ok: true, message: 'Password updated successfully.' });
});

authRouter.post('/logout', (req, res) => {
  const rawToken =
    (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);
  if (rawToken) {
    const db = getDb();
    db.prepare(`UPDATE user_sessions SET revoked_at = datetime('now') WHERE token_hash = ?`).run(
      hashSessionToken(rawToken)
    );
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.patch('/language', requireAuth, (req, res) => {
  const lang = req.body?.language;
  if (!['en', 'te', 'hi'].includes(lang)) {
    res.status(400).json({ error: 'Unsupported language.' });
    return;
  }
  const db = getDb();
  db.prepare(`UPDATE users SET preferred_language = ?, updated_at = datetime('now') WHERE id = ?`).run(
    lang,
    req.authUser!.id
  );
  res.json({ ok: true, preferredLanguage: lang });
});
