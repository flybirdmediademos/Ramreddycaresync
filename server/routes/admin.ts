import { Router } from 'express';
import { getDb } from '../db/schema.js';
import { newId } from '../lib/crypto.js';
import { writeAuditLog } from '../lib/audit.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRoles('super_admin'));

adminRouter.get('/overview', (_req, res) => {
  const db = getDb();

  const kpis = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM hospitals) as total_hospitals,
        (SELECT COUNT(*) FROM hospitals WHERE verification_status = 'approved') as active_hospitals,
        (SELECT COUNT(*) FROM hospitals WHERE verification_status = 'pending') as pending_approvals,
        (SELECT COUNT(*) FROM doctors) as total_doctors,
        (SELECT COUNT(*) FROM patients) as total_patients,
        (SELECT COUNT(*) FROM appointments) as total_appointments,
        (SELECT COUNT(*) FROM appointments WHERE status = 'completed') as completed_consultations,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'paid') as gross_payment_volume,
        (SELECT COALESCE(SUM(platform_commission), 0) FROM payments WHERE status = 'paid') as platform_revenue`
    )
    .get();

  const hospitals = db
    .prepare(
      `SELECT h.*, hs.status as subscription_status, sp.name as plan_name,
        (SELECT COUNT(*) FROM doctor_hospital_affiliations dha WHERE dha.hospital_id = h.id) as doctor_count,
        (SELECT COUNT(*) FROM appointments a WHERE a.hospital_id = h.id) as appointment_count
       FROM hospitals h
       LEFT JOIN hospital_subscriptions hs ON hs.hospital_id = h.id
       LEFT JOIN subscription_plans sp ON sp.id = hs.plan_id
       ORDER BY h.created_at DESC`
    )
    .all();

  const doctors = db
    .prepare(
      `SELECT d.id, d.registration_number, d.is_verified, d.experience_years, d.rating,
        u.id as user_id, u.full_name, u.email, u.is_active, sp.name as specialization_name
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       ORDER BY u.full_name ASC`
    )
    .all();

  const specializations = db
    .prepare('SELECT * FROM specializations ORDER BY display_order ASC, name ASC')
    .all();

  const symptoms = db.prepare('SELECT * FROM symptoms ORDER BY is_urgent DESC, name ASC').all();

  const plans = db.prepare('SELECT * FROM subscription_plans ORDER BY price_inr ASC').all();

  const reviews = db
    .prepare(
      `SELECT r.*, du.full_name as doctor_name, h.name as hospital_name
       FROM reviews r
       JOIN doctors d ON d.id = r.doctor_id JOIN users du ON du.id = d.user_id
       JOIN hospitals h ON h.id = r.hospital_id
       ORDER BY r.created_at DESC LIMIT 30`
    )
    .all();

  const tickets = db
    .prepare(
      `SELECT st.*, u.full_name as user_name, u.role_code
       FROM support_tickets st JOIN users u ON u.id = st.user_id
       ORDER BY st.created_at DESC`
    )
    .all();

  const auditLogs = db
    .prepare(
      `SELECT al.*, u.full_name as actor_name
       FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC LIMIT 40`
    )
    .all();

  const monthlyGrowth = db
    .prepare(
      `SELECT slot_date as date, COUNT(*) as bookings, COALESCE(SUM(total_amount), 0) as revenue
       FROM appointments
       GROUP BY slot_date
       ORDER BY slot_date ASC LIMIT 14`
    )
    .all();

  const settingsRow = db.prepare(`SELECT value_json FROM platform_settings WHERE key = 'general'`).get() as
    | { value_json: string }
    | undefined;

  res.json({
    kpis,
    hospitals,
    doctors,
    specializations,
    symptoms,
    plans,
    reviews,
    tickets,
    auditLogs,
    monthlyGrowth,
    settings: settingsRow ? JSON.parse(settingsRow.value_json) : {},
  });
});

adminRouter.patch('/hospitals/:id/status', (req, res) => {
  const status = String(req.body?.status || 'approved');
  if (!['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
    res.status(400).json({ error: 'Invalid hospital status.' });
    return;
  }
  const db = getDb();
  db.prepare(`UPDATE hospitals SET verification_status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status,
    req.params.id
  );
  writeAuditLog({
    actorUserId: req.authUser!.id,
    actorRole: 'super_admin',
    action: 'HOSPITAL_STATUS_CHANGED',
    entityType: 'hospital',
    entityId: req.params.id,
    details: { status },
  });
  res.json({ ok: true });
});

adminRouter.patch('/doctors/:id/verify', (req, res) => {
  const isVerified = Boolean(req.body?.isVerified);
  const db = getDb();
  db.prepare(`UPDATE doctors SET is_verified = ?, updated_at = datetime('now') WHERE id = ?`).run(
    isVerified ? 1 : 0,
    req.params.id
  );
  res.json({ ok: true });
});

adminRouter.patch('/users/:id/active', (req, res) => {
  const isActive = Boolean(req.body?.isActive);
  const db = getDb();
  db.prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
    isActive ? 1 : 0,
    req.params.id
  );
  res.json({ ok: true });
});

adminRouter.post('/specializations', (req, res) => {
  const { name, description, pastelBg, accentColor } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Specialization name is required.' });
    return;
  }
  const db = getDb();
  const id = newId();
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  db.prepare(
    `INSERT INTO specializations (id, name, slug, description, icon_key, pastel_bg, accent_color, is_active, display_order)
     VALUES (?, ?, ?, ?, 'stethoscope', ?, ?, 1, 99)`
  ).run(id, name, slug, description || '', pastelBg || '#EFF6FF', accentColor || '#2563EB');
  res.status(201).json({ id, ok: true });
});

adminRouter.patch('/specializations/:id', (req, res) => {
  const { isActive, name, description } = req.body || {};
  const db = getDb();
  db.prepare(
    `UPDATE specializations
     SET is_active = COALESCE(?, is_active),
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(isActive === undefined ? null : isActive ? 1 : 0, name ?? null, description ?? null, req.params.id);
  res.json({ ok: true });
});

adminRouter.patch('/plans/:id', (req, res) => {
  const { priceInr, commissionPercent } = req.body || {};
  const db = getDb();
  db.prepare(`UPDATE subscription_plans SET price_inr = ?, commission_percent = ? WHERE id = ?`).run(
    Number(priceInr),
    Number(commissionPercent),
    req.params.id
  );
  res.json({ ok: true });
});

adminRouter.patch('/reviews/:id/moderate', (req, res) => {
  const status = String(req.body?.status || 'published');
  const db = getDb();
  db.prepare('UPDATE reviews SET moderation_status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

adminRouter.patch('/tickets/:id', (req, res) => {
  const status = String(req.body?.status || 'resolved');
  const db = getDb();
  db.prepare(`UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status,
    req.params.id
  );
  res.json({ ok: true });
});

adminRouter.put('/settings', (req, res) => {
  const db = getDb();
  db.prepare(`INSERT OR REPLACE INTO platform_settings (key, value_json, updated_at) VALUES ('general', ?, datetime('now'))`).run(
    JSON.stringify(req.body || {})
  );
  res.json({ ok: true });
});
