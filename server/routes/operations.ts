import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import {
  generateShortCode,
  hashPassword,
  newId,
  verifyHmacSha256,
} from '../lib/crypto.js';
import { createNotification, writeAuditLog } from '../lib/audit.js';
import { broadcastEvent } from '../lib/sse.js';
import { requireAuth, requireHospitalPermission, requireRoles } from '../middleware/auth.js';
import {
  hasHospitalPermission,
  normalizeHospitalStaffPermissions,
  RECEPTION_DEFAULT_PERMISSIONS,
} from '../lib/hospitalPermissions.js';
import { getLocalTodayDate } from '../services/availability.js';

export const operationsRouter = Router();

operationsRouter.use(requireAuth);

// ========================
// NOTIFICATIONS
// ========================
operationsRouter.get('/notifications', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
    )
    .all(req.authUser!.id);
  const unread = db
    .prepare(`SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0`)
    .get(req.authUser!.id) as { cnt: number };
  const prefs = db
    .prepare('SELECT * FROM notification_preferences WHERE user_id = ?')
    .get(req.authUser!.id);
  res.json({ notifications: rows, unreadCount: unread.cnt, preferences: prefs });
});

operationsRouter.post('/notifications/mark-read', (req, res) => {
  const db = getDb();
  const id = req.body?.id;
  if (id) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      id,
      req.authUser!.id
    );
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
  }
  res.json({ ok: true });
});

operationsRouter.put('/notifications/preferences', (req, res) => {
  const { inApp, webPush, email, sms, whatsapp } = req.body || {};
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO notification_preferences (user_id, in_app_enabled, web_push_enabled, email_enabled, sms_enabled, whatsapp_enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
  ).run(
    req.authUser!.id,
    inApp !== false ? 1 : 0,
    webPush ? 1 : 0,
    email !== false ? 1 : 0,
    sms ? 1 : 0,
    whatsapp ? 1 : 0
  );
  res.json({ ok: true });
});

// ========================
// DOCTOR DASHBOARD & AVAILABILITY
// ========================
operationsRouter.get('/doctor/overview', requireRoles('doctor'), (req, res) => {
  const db = getDb();
  const docId = req.authUser!.doctorId!;
  const today = getLocalTodayDate();

  const stats = db
    .prepare(
      `SELECT
        SUM(CASE WHEN slot_date = ? AND status NOT IN ('cancelled','rescheduled') THEN 1 ELSE 0 END) as today_count,
        SUM(CASE WHEN slot_date > ? AND status IN ('confirmed','pending') THEN 1 ELSE 0 END) as upcoming_count,
        SUM(CASE WHEN slot_date = ? AND status IN ('checked_in','waiting') THEN 1 ELSE 0 END) as waiting_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_count,
        COUNT(DISTINCT patient_id) as total_patients,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN consultation_fee ELSE 0 END), 0) as total_earnings
       FROM appointments WHERE doctor_id = ?`
    )
    .get(today, today, today, docId);

  const followUps = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM prescriptions WHERE doctor_id = ? AND follow_up_date IS NOT NULL AND follow_up_date >= ?`
    )
    .get(docId, today) as { cnt: number };

  const affiliations = db
    .prepare(
      `SELECT dha.*, h.name as hospital_name, h.city, h.area
       FROM doctor_hospital_affiliations dha
       JOIN hospitals h ON h.id = dha.hospital_id
       WHERE dha.doctor_id = ?`
    )
    .all(docId);

  const schedules = db
    .prepare('SELECT * FROM doctor_schedules WHERE doctor_id = ? ORDER BY day_of_week ASC, start_time ASC')
    .all(docId);

  const exceptions = db
    .prepare('SELECT * FROM schedule_exceptions WHERE doctor_id = ? ORDER BY exception_date DESC')
    .all(docId);

  const queue = db
    .prepare(
      `SELECT pq.*, a.appointment_code, a.start_time, a.reason_for_visit, a.status as appointment_status,
        pu.full_name as patient_name, p.patient_code, p.gender, p.blood_group, p.id as patient_id,
        h.name as hospital_name
       FROM patient_queues pq
       JOIN appointments a ON a.id = pq.appointment_id
       JOIN patients p ON p.id = a.patient_id
       JOIN users pu ON pu.id = p.user_id
       JOIN hospitals h ON h.id = pq.hospital_id
       WHERE pq.doctor_id = ? AND pq.queue_date = ?
       ORDER BY pq.token_number ASC`
    )
    .all(docId, today);

  const patients = db
    .prepare(
      `SELECT DISTINCT p.id, p.patient_code, u.full_name, p.gender, p.blood_group, p.city,
        (SELECT MAX(slot_date) FROM appointments a2 WHERE a2.patient_id = p.id AND a2.doctor_id = ?) as last_visit
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN users u ON u.id = p.user_id
       WHERE a.doctor_id = ?
       ORDER BY last_visit DESC`
    )
    .all(docId, docId);

  res.json({
    stats: { ...(stats as Record<string, unknown>), follow_up_count: followUps.cnt },
    affiliations,
    schedules,
    exceptions,
    queue,
    patients,
  });
});

operationsRouter.post('/doctor/schedule', requireRoles('doctor'), (req, res) => {
  const { affiliationId, dayOfWeek, startTime, endTime, breakStart, breakEnd, slotDurationMinutes } = req.body || {};
  const db = getDb();
  const docId = req.authUser!.doctorId!;
  const aff = db
    .prepare('SELECT id, hospital_id FROM doctor_hospital_affiliations WHERE id = ? AND doctor_id = ?')
    .get(affiliationId, docId) as { id: string; hospital_id: string } | undefined;
  if (!aff) {
    res.status(403).json({ error: 'Affiliation not found.' });
    return;
  }

  if (slotDurationMinutes && [10, 15, 20, 30].includes(Number(slotDurationMinutes))) {
    db.prepare('UPDATE doctor_hospital_affiliations SET slot_duration_minutes = ? WHERE id = ?').run(
      Number(slotDurationMinutes),
      aff.id
    );
  }

  const id = newId();
  db.prepare(
    `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(id, aff.id, docId, aff.hospital_id, Number(dayOfWeek), startTime, endTime, breakStart || null, breakEnd || null);

  res.status(201).json({ id, ok: true });
});

operationsRouter.post('/doctor/exceptions', requireRoles('doctor'), (req, res) => {
  const { exceptionDate, exceptionType, hospitalId, startTime, endTime, reason } = req.body || {};
  const db = getDb();
  const docId = req.authUser!.doctorId!;
  const id = newId();

  db.prepare(
    `INSERT INTO schedule_exceptions (id, doctor_id, hospital_id, exception_date, exception_type, start_time, end_time, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, docId, hospitalId || null, exceptionDate, exceptionType, startTime || null, endTime || null, reason || null);

  // Notify affected patients if full-day leave/holiday
  if (['holiday', 'emergency_leave', 'blocked'].includes(exceptionType) && !startTime) {
    const affected = db
      .prepare(
        `SELECT a.id, a.appointment_code, p.user_id
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         WHERE a.doctor_id = ? AND a.slot_date = ? AND a.status IN ('confirmed','pending')`
      )
      .all(docId, exceptionDate) as Array<{ id: string; appointment_code: string; user_id: string }>;

    for (const apt of affected) {
      createNotification({
        userId: apt.user_id,
        category: 'doctor_unavailable',
        title: 'Doctor Schedule Update — Rescheduling Suggested',
        message: `Your doctor is unavailable on ${exceptionDate} (${reason || exceptionType}). Please reschedule ${apt.appointment_code} to an alternative slot.`,
        actionUrl: '/patient/appointments',
      });
    }
  }

  broadcastEvent('slot_updated', { doctorId: docId, slotDate: exceptionDate });
  res.status(201).json({ id, ok: true });
});

// ========================
// UNIFIED HOSPITAL DESK, QUEUE, WALK-IN & OPERATIONS
// ========================
function handleHospitalWorkspace(req: import('express').Request, res: import('express').Response) {
  const user = req.authUser!;
  const db = getDb();
  const today = getLocalTodayDate();
  const hospitalId = String(req.query.hospitalId || user.hospitalIds[0] || '');

  if (!hospitalId || !user.hospitalIds.includes(hospitalId)) {
    res.status(403).json({ error: 'Unauthorized hospital access.' });
    return;
  }

  const appointments = db
    .prepare(
      `SELECT a.*, du.full_name as doctor_name, sp.name as specialization_name,
        pu.full_name as patient_name, p.patient_code, pu.phone as patient_phone,
        pq.token_number, pq.queue_status, pq.estimated_wait_minutes
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       JOIN patients p ON p.id = a.patient_id
       JOIN users pu ON pu.id = p.user_id
       LEFT JOIN patient_queues pq ON pq.appointment_id = a.id
       WHERE a.hospital_id = ? AND a.slot_date = ?
       ORDER BY a.start_time ASC`
    )
    .all(hospitalId, today);

  const queue = db
    .prepare(
      `SELECT pq.*, a.appointment_code, a.start_time, a.status as appointment_status,
        pu.full_name as patient_name, p.patient_code,
        du.full_name as doctor_name, sp.name as specialization_name
       FROM patient_queues pq
       JOIN appointments a ON a.id = pq.appointment_id
       JOIN patients p ON p.id = a.patient_id
       JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = pq.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       WHERE pq.hospital_id = ? AND pq.queue_date = ?
       ORDER BY pq.token_number ASC`
    )
    .all(hospitalId, today);

  const doctors = db
    .prepare(
      `SELECT d.id, u.full_name, sp.name as specialization_name, dha.consultation_fee, dha.online_fee, dha.slot_duration_minutes
       FROM doctor_hospital_affiliations dha
       JOIN doctors d ON d.id = dha.doctor_id
       JOIN users u ON u.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       WHERE dha.hospital_id = ? AND dha.is_active = 1`
    )
    .all(hospitalId);

  const patients = db
    .prepare(
      `SELECT p.id, p.patient_code, u.full_name, u.phone, u.email, p.gender, p.blood_group, p.city, p.date_of_birth,
        (SELECT COUNT(*) FROM appointments a2 WHERE a2.patient_id = p.id AND a2.hospital_id = ?) as hospital_visits
       FROM patients p JOIN users u ON u.id = p.user_id
       ORDER BY u.full_name ASC LIMIT 200`
    )
    .all(hospitalId);

  res.json({
    hospitalId,
    today,
    appointments,
    queue,
    doctors,
    patients,
    permissions: user.hospitalPermissions,
    staffRole: user.hospitalStaffRole,
  });
}

operationsRouter.get(
  '/hospital/workspace',
  requireRoles('hospital'),
  requireHospitalPermission('overview.view'),
  handleHospitalWorkspace
);
operationsRouter.get(
  '/reception/workspace',
  requireRoles('hospital'),
  requireHospitalPermission('overview.view'),
  handleHospitalWorkspace
);

operationsRouter.get(
  '/hospital/patients',
  requireRoles('hospital'),
  requireHospitalPermission('patients.manage'),
  (req, res) => {
    const user = req.authUser!;
    const hospitalId = String(req.query.hospitalId || user.hospitalIds[0] || '');
    if (!hospitalId || !user.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Unauthorized hospital access.' });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const db = getDb();
    const patients = db
      .prepare(
        `SELECT p.id, p.patient_code, u.full_name, u.phone, u.email, p.gender, p.blood_group, p.city, p.date_of_birth, p.address,
          (SELECT COUNT(*) FROM appointments a2 WHERE a2.patient_id = p.id AND a2.hospital_id = ?) as hospital_visits,
          (SELECT MAX(slot_date) FROM appointments a3 WHERE a3.patient_id = p.id AND a3.hospital_id = ?) as last_visit
         FROM patients p
         JOIN users u ON u.id = p.user_id
         WHERE (? = '' OR lower(u.full_name) LIKE '%' || ? || '%' OR lower(p.patient_code) LIKE '%' || ? || '%' OR lower(COALESCE(u.phone,'')) LIKE '%' || ? || '%' OR lower(COALESCE(u.email,'')) LIKE '%' || ? || '%')
         ORDER BY u.full_name ASC
         LIMIT 200`
      )
      .all(hospitalId, hospitalId, q, q, q, q, q);

    res.json({ patients });
  }
);

function handleRegisterHospitalPatient(req: import('express').Request, res: import('express').Response) {
  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().min(8),
    email: z.string().email().optional().or(z.literal('')),
    gender: z.enum(['Male', 'Female', 'Other']).default('Female'),
    bloodGroup: z.string().optional(),
    city: z.string().default('Hyderabad'),
    dateOfBirth: z.string().optional(),
    address: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid patient registration details.' });
    return;
  }
  const db = getDb();
  const email = (parsed.data.email || `walkin.${Date.now()}@caresync.demo`).toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'A patient with this email address is already registered.' });
    return;
  }

  const uid = newId();
  const pid = newId();
  const pCode = generateShortCode('CS-PAT');

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, 'patient', 1, 1)`
    ).run(uid, email, parsed.data.phone, hashPassword('Patient@123'), parsed.data.fullName);

    db.prepare(
      `INSERT INTO patients (id, user_id, patient_code, date_of_birth, gender, blood_group, address, city, state, emergency_contact_name, emergency_contact_phone, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Telangana', ?, ?, 1)`
    ).run(
      pid,
      uid,
      pCode,
      parsed.data.dateOfBirth || null,
      parsed.data.gender,
      parsed.data.bloodGroup || null,
      parsed.data.address || null,
      parsed.data.city,
      parsed.data.emergencyContactName || null,
      parsed.data.emergencyContactPhone || null
    );
    db.prepare('INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)').run(uid);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeAuditLog({
    actorUserId: req.authUser!.id,
    actorRole: req.authUser!.role,
    action: 'HOSPITAL_PATIENT_REGISTERED',
    entityType: 'patient',
    entityId: pid,
    details: { patientCode: pCode, staffRole: req.authUser!.hospitalStaffRole },
  });

  res.status(201).json({ patientId: pid, patientCode: pCode, fullName: parsed.data.fullName });
}

operationsRouter.post(
  '/hospital/patients',
  requireRoles('hospital'),
  requireHospitalPermission('patients.manage'),
  handleRegisterHospitalPatient
);
operationsRouter.post(
  '/reception/patients',
  requireRoles('hospital'),
  requireHospitalPermission('patients.manage'),
  handleRegisterHospitalPatient
);

// QR or Manual Check-in -> assigns live Token Number
operationsRouter.post(
  '/queue/check-in',
  requireRoles('hospital'),
  requireHospitalPermission('checkin.manage'),
  (req, res) => {
    const { appointmentId, qrToken, appointmentCode } = req.body || {};
    const db = getDb();
    const user = req.authUser!;

    const apt = db
      .prepare(
        `SELECT * FROM appointments
         WHERE id = ? OR qr_token = ? OR upper(appointment_code) = upper(?)`
      )
      .get(appointmentId || '', qrToken || '', appointmentCode || '') as Record<string, unknown> | undefined;

    if (!apt) {
      res.status(404).json({ error: 'No matching appointment found for check-in.' });
      return;
    }
    if (!user.hospitalIds.includes(String(apt.hospital_id))) {
      res.status(403).json({ error: 'Appointment belongs to a different hospital.' });
      return;
    }
    if (['cancelled', 'rescheduled', 'completed', 'no_show'].includes(String(apt.status))) {
      res.status(400).json({ error: `Cannot check in an appointment with status '${apt.status}'.` });
      return;
    }

    const existingQ = db
      .prepare('SELECT * FROM patient_queues WHERE appointment_id = ?')
      .get(String(apt.id)) as { token_number: number } | undefined;
    if (existingQ) {
      res.json({ ok: true, tokenNumber: existingQ.token_number, alreadyCheckedIn: true });
      return;
    }

    const maxRow = db
      .prepare(
        `SELECT COALESCE(MAX(token_number), 0) as max_tok FROM patient_queues
         WHERE hospital_id = ? AND doctor_id = ? AND queue_date = ?`
      )
      .get(String(apt.hospital_id), String(apt.doctor_id), String(apt.slot_date)) as { max_tok: number };

    const tokenNumber = maxRow.max_tok + 1;
    const waitingAhead = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM patient_queues
         WHERE hospital_id = ? AND doctor_id = ? AND queue_date = ? AND queue_status IN ('waiting','called')`
      )
      .get(String(apt.hospital_id), String(apt.doctor_id), String(apt.slot_date)) as { cnt: number };

    const estWait = Math.max(5, waitingAhead.cnt * 12);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO patient_queues (id, appointment_id, hospital_id, doctor_id, queue_date, token_number, queue_status, estimated_wait_minutes)
         VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?)`
      ).run(newId(), String(apt.id), String(apt.hospital_id), String(apt.doctor_id), String(apt.slot_date), tokenNumber, estWait);

      db.prepare(`UPDATE appointments SET status = 'waiting', updated_at = datetime('now') WHERE id = ?`).run(String(apt.id));
      db.prepare(
        `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
         VALUES (?, ?, ?, 'waiting', ?, ?)`
      ).run(newId(), String(apt.id), String(apt.status), user.id, `Checked in with Token #${tokenNumber}`);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const patUser = db.prepare('SELECT user_id FROM patients WHERE id = ?').get(String(apt.patient_id)) as { user_id: string } | undefined;
    if (patUser) {
      createNotification({
        userId: patUser.user_id,
        category: 'queue',
        title: `Checked In — Token #${tokenNumber}`,
        message: `You are checked in for ${apt.appointment_code}. Estimated waiting time: ~${estWait} mins (estimate).`,
        actionUrl: '/patient/appointments',
      });
    }

    broadcastEvent('queue_updated', { hospitalId: apt.hospital_id, doctorId: apt.doctor_id, tokenNumber });
    broadcastEvent('appointment_updated', { appointmentId: apt.id, status: 'waiting' });

    res.json({ ok: true, tokenNumber, estimatedWaitMinutes: estWait });
  }
);

// Queue State Actions (Call Next, Start Consultation, Complete, Skip, Update Wait Time)
operationsRouter.post(
  '/queue/:queueId/action',
  requireRoles('doctor', 'hospital'),
  (req, res) => {
    const { action, estimatedWaitMinutes } = req.body || {};
    const user = req.authUser!;
    const db = getDb();

    const qRow = db
      .prepare('SELECT * FROM patient_queues WHERE id = ?')
      .get(req.params.queueId) as Record<string, unknown> | undefined;
    if (!qRow) {
      res.status(404).json({ error: 'Queue entry not found.' });
      return;
    }

    if (user.role === 'doctor' && qRow.doctor_id !== user.doctorId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (user.role === 'hospital') {
      if (!hasHospitalPermission(user.hospitalPermissions, 'queue.manage')) {
        res.status(403).json({ error: 'Insufficient hospital staff permissions for queue management.' });
        return;
      }
      if (!user.hospitalIds.includes(String(qRow.hospital_id))) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    }

    let newQStatus = String(qRow.queue_status);
    let newAptStatus: string | null = null;

    if (action === 'call_next') {
      newQStatus = 'called';
      newAptStatus = 'waiting';
    } else if (action === 'start_consultation') {
      newQStatus = 'in_consultation';
      newAptStatus = 'in_consultation';
    } else if (action === 'complete') {
      newQStatus = 'completed';
      newAptStatus = 'completed';
    } else if (action === 'skip') {
      newQStatus = 'skipped';
    } else if (action === 'update_wait' && estimatedWaitMinutes !== undefined) {
      db.prepare('UPDATE patient_queues SET estimated_wait_minutes = ? WHERE id = ?').run(
        Number(estimatedWaitMinutes),
        String(qRow.id)
      );
      broadcastEvent('queue_updated', { hospitalId: qRow.hospital_id, doctorId: qRow.doctor_id });
      res.json({ ok: true });
      return;
    }

    db.prepare(
      `UPDATE patient_queues
       SET queue_status = ?,
           called_at = CASE WHEN ? IN ('called','in_consultation') THEN COALESCE(called_at, datetime('now')) ELSE called_at END,
           completed_at = CASE WHEN ? = 'completed' THEN datetime('now') ELSE completed_at END
       WHERE id = ?`
    ).run(newQStatus, newQStatus, newQStatus, String(qRow.id));

    if (newAptStatus) {
      db.prepare(`UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
        newAptStatus,
        String(qRow.appointment_id)
      );
    }

    // Notify patient when called
    if (action === 'call_next' || action === 'start_consultation') {
      const aptPat = db
        .prepare('SELECT p.user_id, a.appointment_code FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = ?')
        .get(String(qRow.appointment_id)) as { user_id: string; appointment_code: string } | undefined;
      if (aptPat) {
        createNotification({
          userId: aptPat.user_id,
          category: 'token_approaching',
          title: `Token #${qRow.token_number} — Your Turn!`,
          message:
            action === 'call_next'
              ? `Token #${qRow.token_number} is now being called. Please proceed to the consultation room.`
              : `Your consultation for ${aptPat.appointment_code} has started.`,
          actionUrl: '/patient/appointments',
        });
      }
    }

    broadcastEvent('queue_updated', { hospitalId: qRow.hospital_id, doctorId: qRow.doctor_id });
    broadcastEvent('appointment_updated', { appointmentId: qRow.appointment_id, status: newAptStatus });

    res.json({ ok: true, queueStatus: newQStatus });
  }
);

// Offline / Front-Desk Payment Collection
operationsRouter.post(
  '/payments/collect',
  requireRoles('hospital'),
  requireHospitalPermission('billing.manage'),
  (req, res) => {
    const { appointmentId, paymentMethod } = req.body || {};
    const db = getDb();
    const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointmentId) as Record<string, unknown> | undefined;
    if (!apt || !req.authUser!.hospitalIds.includes(String(apt.hospital_id))) {
      res.status(403).json({ error: 'Appointment not accessible.' });
      return;
    }
    const method = ['cash', 'upi', 'card', 'netbanking'].includes(String(paymentMethod)) ? String(paymentMethod) : 'cash';
    db.prepare(`UPDATE appointments SET payment_status = 'paid', updated_at = datetime('now') WHERE id = ?`).run(String(apt.id));
    db.prepare(
      `UPDATE payments SET status = 'paid', payment_method = ?, paid_at = datetime('now') WHERE appointment_id = ?`
    ).run(method, String(apt.id));

    writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'PAYMENT_COLLECTED',
      entityType: 'appointment',
      entityId: String(apt.id),
      details: { paymentMethod: method },
    });

    broadcastEvent('appointment_updated', { appointmentId: apt.id, paymentStatus: 'paid' });
    res.json({ ok: true, paymentStatus: 'paid' });
  }
);

// ========================
// PAYMENTS & RAZORPAY TEST MODE
// ========================
operationsRouter.post('/payments/razorpay/create-order', requireRoles('patient'), (req, res) => {
  const amountInr = Number(req.body?.amountInr || 0);
  if (amountInr <= 0) {
    res.status(400).json({ error: 'Invalid payment amount.' });
    return;
  }
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  res.json({
    orderId: `order_demo_${Date.now()}`,
    amountPaise: Math.round(amountInr * 100),
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_demo_placeholder',
    mode: hasRazorpay ? 'razorpay_test' : 'demo_test',
  });
});

operationsRouter.post('/payments/razorpay/verify', requireRoles('patient'), (req, res) => {
  const { orderId, paymentId, signature } = req.body || {};
  if (process.env.RAZORPAY_KEY_SECRET && signature) {
    const valid = verifyHmacSha256(`${orderId}|${paymentId}`, signature, process.env.RAZORPAY_KEY_SECRET);
    if (!valid) {
      res.status(400).json({ error: 'Invalid payment signature.' });
      return;
    }
  }
  res.json({ verified: true, mode: process.env.RAZORPAY_KEY_SECRET ? 'razorpay_test' : 'demo_test' });
});

// ========================
// UNIFIED HOSPITAL OPERATIONS & ADMIN
// ========================
operationsRouter.get(
  '/hospital/overview',
  requireRoles('hospital'),
  requireHospitalPermission('overview.view'),
  (req, res) => {
    const user = req.authUser!;
    const hospitalId = String(req.query.hospitalId || user.hospitalIds[0] || '');
    if (!hospitalId || !user.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Unauthorized hospital access.' });
      return;
    }
    const db = getDb();
    const today = getLocalTodayDate();

    const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospitalId);
    const branches = db.prepare('SELECT * FROM hospital_branches WHERE hospital_id = ?').all(hospitalId);
    const departments = db
      .prepare(
        `SELECT dep.*, sp.name as specialization_name,
          (SELECT COUNT(*) FROM doctor_hospital_affiliations dha WHERE dha.department_id = dep.id AND dha.is_active = 1) as doctor_count
         FROM departments dep
         LEFT JOIN specializations sp ON sp.id = dep.specialization_id
         WHERE dep.hospital_id = ?`
      )
      .all(hospitalId);

    const doctors = db
      .prepare(
        `SELECT d.id, dha.id as affiliation_id, u.full_name, u.email, d.qualifications_summary, d.rating, d.is_verified,
          sp.name as specialization_name, dha.department_id, dep.name as department_name,
          dha.consultation_fee, dha.online_fee, dha.slot_duration_minutes, dha.travel_buffer_minutes, dha.is_active as affiliation_active
         FROM doctor_hospital_affiliations dha
         JOIN doctors d ON d.id = dha.doctor_id
         JOIN users u ON u.id = d.user_id
         JOIN specializations sp ON sp.id = d.specialization_id
         LEFT JOIN departments dep ON dep.id = dha.department_id
         WHERE dha.hospital_id = ?
         ORDER BY u.full_name ASC`
      )
      .all(hospitalId);

    const canManageDoctors = hasHospitalPermission(user.hospitalPermissions, 'doctors.manage');
    const availableDoctors = canManageDoctors
      ? db
          .prepare(
            `SELECT d.id, u.full_name, sp.name as specialization_name, d.qualifications_summary
             FROM doctors d
             JOIN users u ON u.id = d.user_id
             JOIN specializations sp ON sp.id = d.specialization_id
             WHERE d.is_verified = 1
               AND d.id NOT IN (SELECT doctor_id FROM doctor_hospital_affiliations WHERE hospital_id = ?)
             ORDER BY u.full_name ASC`
          )
          .all(hospitalId)
      : [];

    const schedules = db
      .prepare(
        `SELECT ds.*, du.full_name as doctor_name, sp.name as specialization_name
         FROM doctor_schedules ds
         JOIN doctors d ON d.id = ds.doctor_id
         JOIN users du ON du.id = d.user_id
         JOIN specializations sp ON sp.id = d.specialization_id
         WHERE ds.hospital_id = ?
         ORDER BY du.full_name ASC, ds.day_of_week ASC, ds.start_time ASC`
      )
      .all(hospitalId);

    const exceptions = db
      .prepare(
        `SELECT se.*, du.full_name as doctor_name
         FROM schedule_exceptions se
         JOIN doctors d ON d.id = se.doctor_id
         JOIN users du ON du.id = d.user_id
         WHERE se.hospital_id = ?
            OR (se.hospital_id IS NULL AND se.doctor_id IN (SELECT doctor_id FROM doctor_hospital_affiliations WHERE hospital_id = ?))
         ORDER BY se.exception_date DESC LIMIT 50`
      )
      .all(hospitalId, hospitalId);

    const canManageStaff = hasHospitalPermission(user.hospitalPermissions, 'staff.manage');
    const staff = canManageStaff
      ? (
          db
            .prepare(
              `SELECT hs.*, u.full_name, u.email, u.phone, hb.name as branch_name
               FROM hospital_staff hs
               JOIN users u ON u.id = hs.user_id
               LEFT JOIN hospital_branches hb ON hb.id = hs.branch_id
               WHERE hs.hospital_id = ?
               ORDER BY CASE hs.staff_role WHEN 'hospital_owner' THEN 0 WHEN 'hospital_admin' THEN 1 WHEN 'receptionist' THEN 2 ELSE 3 END, u.full_name ASC`
            )
            .all(hospitalId) as Array<Record<string, unknown>>
        ).map((s) => ({
          ...s,
          permissions: normalizeHospitalStaffPermissions(
            String(s.staff_role),
            String(s.permissions_json || '[]'),
            s.staff_role === 'hospital_owner'
          ),
        }))
      : [];

    const metrics = db
      .prepare(
        `SELECT
          SUM(CASE WHEN slot_date = ? AND status NOT IN ('cancelled','rescheduled') THEN 1 ELSE 0 END) as today_appointments,
          SUM(CASE WHEN slot_date = ? AND booking_source = 'walk_in' THEN 1 ELSE 0 END) as walk_in_today,
          SUM(CASE WHEN slot_date = ? AND booking_source = 'online' THEN 1 ELSE 0 END) as online_today,
          SUM(CASE WHEN slot_date = ? AND status IN ('checked_in','waiting') THEN 1 ELSE 0 END) as waiting_now,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_total,
          SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_total,
          SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END) as no_show_total,
          COALESCE(SUM(CASE WHEN slot_date = ? AND payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as daily_revenue,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as monthly_revenue
         FROM appointments WHERE hospital_id = ?`
      )
      .get(today, today, today, today, today, hospitalId);

    const deptStats = db
      .prepare(
        `SELECT sp.name as department, COUNT(a.id) as appointments, COALESCE(SUM(a.total_amount), 0) as revenue
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id
         JOIN specializations sp ON sp.id = d.specialization_id
         WHERE a.hospital_id = ? AND a.status != 'cancelled'
         GROUP BY sp.id
         ORDER BY appointments DESC`
      )
      .all(hospitalId);

    const dailyTrend = db
      .prepare(
        `SELECT slot_date as date, COUNT(*) as appointments,
          SUM(CASE WHEN booking_source = 'walk_in' THEN 1 ELSE 0 END) as walk_ins,
          SUM(CASE WHEN booking_source = 'online' THEN 1 ELSE 0 END) as online,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as revenue
         FROM appointments
         WHERE hospital_id = ?
         GROUP BY slot_date
         ORDER BY slot_date DESC
         LIMIT 14`
      )
      .all(hospitalId)
      .reverse();

    const statusBreakdown = db
      .prepare(
        `SELECT status, COUNT(*) as count
         FROM appointments
         WHERE hospital_id = ?
         GROUP BY status`
      )
      .all(hospitalId);

    const canViewBilling =
      hasHospitalPermission(user.hospitalPermissions, 'billing.manage') ||
      hasHospitalPermission(user.hospitalPermissions, 'reports.view');

    const payments = canViewBilling
      ? db
          .prepare(
            `SELECT pay.*, a.appointment_code, a.slot_date, a.start_time, pu.full_name as patient_name
             FROM payments pay
             LEFT JOIN appointments a ON a.id = pay.appointment_id
             JOIN patients p ON p.id = pay.patient_id
             JOIN users pu ON pu.id = p.user_id
             WHERE pay.hospital_id = ?
             ORDER BY pay.created_at DESC LIMIT 80`
          )
          .all(hospitalId)
      : [];

    const invoices = canViewBilling
      ? db
          .prepare(
            `SELECT inv.*, pay.transaction_ref, pay.payment_method, pay.status as payment_status, pay.paid_at,
              a.appointment_code, a.slot_date, a.start_time, a.consultation_type,
              pu.full_name as patient_name, p.patient_code,
              du.full_name as doctor_name, h.name as hospital_name, h.address as hospital_address, h.city as hospital_city, h.phone as hospital_phone
             FROM invoices inv
             JOIN payments pay ON pay.id = inv.payment_id
             LEFT JOIN appointments a ON a.id = inv.appointment_id
             LEFT JOIN doctors d ON d.id = a.doctor_id
             LEFT JOIN users du ON du.id = d.user_id
             JOIN patients p ON p.id = inv.patient_id
             JOIN users pu ON pu.id = p.user_id
             JOIN hospitals h ON h.id = inv.hospital_id
             WHERE inv.hospital_id = ?
             ORDER BY inv.issued_at DESC LIMIT 80`
          )
          .all(hospitalId)
      : [];

    const settingsRow = db
      .prepare('SELECT settings_json FROM hospital_settings WHERE hospital_id = ?')
      .get(hospitalId) as { settings_json: string } | undefined;

    res.json({
      hospital,
      branches,
      departments,
      doctors,
      availableDoctors,
      schedules,
      exceptions,
      staff,
      metrics,
      deptStats,
      analytics: { dailyTrend, statusBreakdown },
      payments,
      invoices,
      settings: settingsRow ? JSON.parse(settingsRow.settings_json) : {},
      permissions: user.hospitalPermissions,
      staffRole: user.hospitalStaffRole,
    });
  }
);

operationsRouter.patch(
  '/hospital/profile',
  requireRoles('hospital'),
  requireHospitalPermission('profile.manage'),
  (req, res) => {
    const {
      hospitalId,
      name,
      tagline,
      phone,
      emergencyPhone,
      email,
      address,
      area,
      city,
      state,
      pincode,
      isEmergencyAvailable,
      workingHoursJson,
    } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    db.prepare(
      `UPDATE hospitals
       SET name = COALESCE(?, name),
           tagline = COALESCE(?, tagline),
           phone = COALESCE(?, phone),
           emergency_phone = COALESCE(?, emergency_phone),
           email = COALESCE(?, email),
           address = COALESCE(?, address),
           area = COALESCE(?, area),
           city = COALESCE(?, city),
           state = COALESCE(?, state),
           pincode = COALESCE(?, pincode),
           is_emergency_available = COALESCE(?, is_emergency_available),
           working_hours_json = COALESCE(?, working_hours_json),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      name ?? null,
      tagline ?? null,
      phone ?? null,
      emergencyPhone ?? null,
      email ?? null,
      address ?? null,
      area ?? null,
      city ?? null,
      state ?? null,
      pincode ?? null,
      isEmergencyAvailable === undefined ? null : isEmergencyAvailable ? 1 : 0,
      workingHoursJson ?? null,
      hospitalId
    );
    writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'HOSPITAL_PROFILE_UPDATED',
      entityType: 'hospital',
      entityId: hospitalId,
    });
    res.json({ ok: true });
  }
);

operationsRouter.post(
  '/hospital/departments',
  requireRoles('hospital'),
  requireHospitalPermission('departments.manage'),
  (req, res) => {
    const { hospitalId, name, floor, specializationId } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!name || String(name).trim().length < 2) {
      res.status(400).json({ error: 'Department name is required.' });
      return;
    }
    const db = getDb();
    const id = newId();
    db.prepare(
      `INSERT INTO departments (id, hospital_id, specialization_id, name, floor, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    ).run(id, hospitalId, specializationId || null, String(name).trim(), floor || 'Floor 1');
    res.status(201).json({ id, ok: true });
  }
);

operationsRouter.patch(
  '/hospital/departments/:id',
  requireRoles('hospital'),
  requireHospitalPermission('departments.manage'),
  (req, res) => {
    const db = getDb();
    const dep = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id) as
      | { id: string; hospital_id: string }
      | undefined;
    if (!dep || !req.authUser!.hospitalIds.includes(dep.hospital_id)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const { name, floor, isActive } = req.body || {};
    db.prepare(
      `UPDATE departments
       SET name = COALESCE(?, name),
           floor = COALESCE(?, floor),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).run(name ?? null, floor ?? null, isActive === undefined ? null : isActive ? 1 : 0, dep.id);
    res.json({ ok: true });
  }
);

operationsRouter.post(
  '/hospital/branches',
  requireRoles('hospital'),
  requireHospitalPermission('branches.manage'),
  (req, res) => {
    const { hospitalId, name, address, area, city, state, pincode, phone } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    const id = newId();
    db.prepare(
      `INSERT INTO hospital_branches (id, hospital_id, name, address, area, city, state, pincode, phone, is_main_branch, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
    ).run(id, hospitalId, name, address, area, city, state || 'Telangana', pincode, phone);
    res.status(201).json({ id, ok: true });
  }
);

operationsRouter.patch(
  '/hospital/branches/:id',
  requireRoles('hospital'),
  requireHospitalPermission('branches.manage'),
  (req, res) => {
    const db = getDb();
    const branch = db.prepare('SELECT * FROM hospital_branches WHERE id = ?').get(req.params.id) as
      | { id: string; hospital_id: string }
      | undefined;
    if (!branch || !req.authUser!.hospitalIds.includes(branch.hospital_id)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const { isActive, phone, address } = req.body || {};
    db.prepare(
      `UPDATE hospital_branches
       SET is_active = COALESCE(?, is_active),
           phone = COALESCE(?, phone),
           address = COALESCE(?, address),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(isActive === undefined ? null : isActive ? 1 : 0, phone ?? null, address ?? null, branch.id);
    res.json({ ok: true });
  }
);

operationsRouter.post(
  '/hospital/affiliations',
  requireRoles('hospital'),
  requireHospitalPermission('doctors.manage'),
  (req, res) => {
    const { hospitalId, doctorId, departmentId, branchId, consultationFee, onlineFee, slotDurationMinutes } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    const doc = db.prepare('SELECT id FROM doctors WHERE id = ?').get(doctorId);
    if (!doc) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    const id = newId();
    db.prepare(
      `INSERT INTO doctor_hospital_affiliations (id, doctor_id, hospital_id, branch_id, department_id, consultation_fee, online_fee, slot_duration_minutes, is_primary, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
    ).run(
      id,
      doctorId,
      hospitalId,
      branchId || null,
      departmentId || null,
      Number(consultationFee || 600),
      Number(onlineFee || 500),
      [10, 15, 20, 30].includes(Number(slotDurationMinutes)) ? Number(slotDurationMinutes) : 15
    );
    res.status(201).json({ id, ok: true });
  }
);

operationsRouter.patch(
  '/hospital/affiliation-fee',
  requireRoles('hospital'),
  requireHospitalPermission('doctors.manage'),
  (req, res) => {
    const { hospitalId, doctorId, consultationFee, onlineFee, slotDurationMinutes, isActive } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    db.prepare(
      `UPDATE doctor_hospital_affiliations
       SET consultation_fee = COALESCE(?, consultation_fee),
           online_fee = COALESCE(?, online_fee),
           slot_duration_minutes = COALESCE(?, slot_duration_minutes),
           is_active = COALESCE(?, is_active),
           updated_at = datetime('now')
       WHERE hospital_id = ? AND doctor_id = ?`
    ).run(
      consultationFee !== undefined ? Number(consultationFee) : null,
      onlineFee !== undefined ? Number(onlineFee) : null,
      slotDurationMinutes !== undefined && [10, 15, 20, 30].includes(Number(slotDurationMinutes))
        ? Number(slotDurationMinutes)
        : null,
      isActive === undefined ? null : isActive ? 1 : 0,
      hospitalId,
      doctorId
    );
    broadcastEvent('slot_updated', { hospitalId, doctorId });
    res.json({ ok: true });
  }
);

// Hospital-level Doctor Schedules & Exceptions Management
operationsRouter.post(
  '/hospital/schedules',
  requireRoles('hospital'),
  requireHospitalPermission('schedules.manage'),
  (req, res) => {
    const { hospitalId, affiliationId, dayOfWeek, startTime, endTime, breakStart, breakEnd, consultationMode, slotDurationMinutes } =
      req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    const aff = db
      .prepare('SELECT id, doctor_id FROM doctor_hospital_affiliations WHERE id = ? AND hospital_id = ?')
      .get(affiliationId, hospitalId) as { id: string; doctor_id: string } | undefined;
    if (!aff) {
      res.status(404).json({ error: 'Doctor affiliation not found for this hospital.' });
      return;
    }

    if (slotDurationMinutes && [10, 15, 20, 30].includes(Number(slotDurationMinutes))) {
      db.prepare('UPDATE doctor_hospital_affiliations SET slot_duration_minutes = ? WHERE id = ?').run(
        Number(slotDurationMinutes),
        aff.id
      );
    }

    const id = newId();
    db.prepare(
      `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, consultation_mode, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      aff.id,
      aff.doctor_id,
      hospitalId,
      Number(dayOfWeek),
      startTime,
      endTime,
      breakStart || null,
      breakEnd || null,
      ['in_person', 'online', 'both'].includes(String(consultationMode)) ? String(consultationMode) : 'both'
    );
    broadcastEvent('slot_updated', { hospitalId, doctorId: aff.doctor_id });
    res.status(201).json({ id, ok: true });
  }
);

operationsRouter.delete(
  '/hospital/schedules/:id',
  requireRoles('hospital'),
  requireHospitalPermission('schedules.manage'),
  (req, res) => {
    const db = getDb();
    const row = db.prepare('SELECT id, hospital_id, doctor_id FROM doctor_schedules WHERE id = ?').get(req.params.id) as
      | { id: string; hospital_id: string; doctor_id: string }
      | undefined;
    if (!row || !req.authUser!.hospitalIds.includes(row.hospital_id)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    db.prepare('DELETE FROM doctor_schedules WHERE id = ?').run(row.id);
    broadcastEvent('slot_updated', { hospitalId: row.hospital_id, doctorId: row.doctor_id });
    res.json({ ok: true });
  }
);

operationsRouter.post(
  '/hospital/schedules/exceptions',
  requireRoles('hospital'),
  requireHospitalPermission('schedules.manage'),
  (req, res) => {
    const { hospitalId, doctorId, exceptionDate, exceptionType, startTime, endTime, reason } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    const aff = db
      .prepare('SELECT id FROM doctor_hospital_affiliations WHERE hospital_id = ? AND doctor_id = ?')
      .get(hospitalId, doctorId);
    if (!aff) {
      res.status(404).json({ error: 'Doctor is not affiliated with this hospital.' });
      return;
    }

    const id = newId();
    db.prepare(
      `INSERT INTO schedule_exceptions (id, doctor_id, hospital_id, exception_date, exception_type, start_time, end_time, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, doctorId, hospitalId, exceptionDate, exceptionType || 'blocked', startTime || null, endTime || null, reason || null);

    broadcastEvent('slot_updated', { hospitalId, doctorId, slotDate: exceptionDate });
    res.status(201).json({ id, ok: true });
  }
);

// Hospital Staff & Permissions Management
operationsRouter.post(
  '/hospital/staff',
  requireRoles('hospital'),
  requireHospitalPermission('staff.manage'),
  (req, res) => {
    const schema = z.object({
      hospitalId: z.string(),
      fullName: z.string().min(2),
      email: z.string().email(),
      phone: z.string().min(8),
      password: z.string().min(8).default('Staff@123'),
      staffRole: z.enum(['hospital_admin', 'receptionist', 'staff']).default('receptionist'),
      permissions: z.array(z.string()).optional(),
      branchId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff account details.' });
      return;
    }
    if (!req.authUser!.hospitalIds.includes(parsed.data.hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const effectivePerms =
      parsed.data.staffRole === 'hospital_admin'
        ? ['*']
        : normalizeHospitalStaffPermissions(
            parsed.data.staffRole,
            JSON.stringify(
              parsed.data.permissions && parsed.data.permissions.length > 0
                ? parsed.data.permissions
                : RECEPTION_DEFAULT_PERMISSIONS
            ),
            false
          );

    const uid = newId();
    const staffId = newId();
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, is_active, is_demo)
         VALUES (?, ?, ?, ?, ?, 'hospital', 1, 0)`
      ).run(uid, parsed.data.email.toLowerCase(), parsed.data.phone, hashPassword(parsed.data.password), parsed.data.fullName);

      db.prepare(
        `INSERT INTO hospital_staff (id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(staffId, parsed.data.hospitalId, parsed.data.branchId || null, uid, parsed.data.staffRole, JSON.stringify(effectivePerms));

      db.prepare('INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)').run(uid);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'HOSPITAL_STAFF_CREATED',
      entityType: 'hospital_staff',
      entityId: staffId,
      details: { staffRole: parsed.data.staffRole, permissions: effectivePerms },
    });

    res.status(201).json({ id: staffId, userId: uid, permissions: effectivePerms, ok: true });
  }
);

operationsRouter.patch(
  '/hospital/staff/:staffId',
  requireRoles('hospital'),
  requireHospitalPermission('staff.manage'),
  (req, res) => {
    const db = getDb();
    const staff = db.prepare('SELECT * FROM hospital_staff WHERE id = ?').get(req.params.staffId) as
      | { id: string; hospital_id: string; user_id: string; staff_role: string; permissions_json: string; is_active: number }
      | undefined;
    if (!staff || !req.authUser!.hospitalIds.includes(staff.hospital_id)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (staff.staff_role === 'hospital_owner') {
      res.status(400).json({ error: 'Hospital owner privileges cannot be modified here.' });
      return;
    }
    if (staff.user_id === req.authUser!.id && req.body?.isActive === false) {
      res.status(400).json({ error: 'You cannot deactivate your own active session account.' });
      return;
    }

    const nextRole = ['hospital_admin', 'receptionist', 'staff'].includes(String(req.body?.staffRole))
      ? String(req.body.staffRole)
      : staff.staff_role;
    const rawPerms = Array.isArray(req.body?.permissions)
      ? JSON.stringify(req.body.permissions)
      : staff.permissions_json;
    const nextPerms =
      nextRole === 'hospital_admin'
        ? ['*']
        : normalizeHospitalStaffPermissions(nextRole, rawPerms, false);
    const nextActive = req.body?.isActive === undefined ? staff.is_active : req.body.isActive ? 1 : 0;

    db.prepare(
      `UPDATE hospital_staff
       SET staff_role = ?, permissions_json = ?, is_active = ?
       WHERE id = ?`
    ).run(nextRole, JSON.stringify(nextPerms), nextActive, staff.id);

    writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'HOSPITAL_STAFF_UPDATED',
      entityType: 'hospital_staff',
      entityId: staff.id,
      details: { nextRole, nextPerms, nextActive },
    });

    res.json({ ok: true, staffRole: nextRole, permissions: nextPerms, isActive: nextActive });
  }
);

operationsRouter.get(
  '/hospital/export-csv',
  requireRoles('hospital'),
  requireHospitalPermission('reports.view'),
  (req, res) => {
    const hospitalId = String(req.query.hospitalId || req.authUser!.hospitalIds[0] || '');
    if (!req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT a.appointment_code, a.slot_date, a.start_time, a.consultation_type, a.booking_source, a.status, a.total_amount, a.payment_status,
          du.full_name as doctor_name, pu.full_name as patient_name
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
         JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
         WHERE a.hospital_id = ? ORDER BY a.slot_date DESC`
      )
      .all(hospitalId) as Array<Record<string, unknown>>;

    const headers = ['AppointmentCode', 'Date', 'Time', 'Type', 'Source', 'Status', 'AmountINR', 'PaymentStatus', 'Doctor', 'Patient'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.appointment_code,
          r.slot_date,
          r.start_time,
          r.consultation_type,
          r.booking_source,
          r.status,
          r.total_amount,
          r.payment_status,
          `"${String(r.doctor_name).replace(/"/g, '""')}"`,
          `"${String(r.patient_name).replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="caresync-hospital-report-${hospitalId}.csv"`);
    res.send(csvLines.join('\n'));
  }
);

operationsRouter.put(
  '/hospital/settings',
  requireRoles('hospital'),
  requireHospitalPermission('settings.manage'),
  (req, res) => {
    const { hospitalId, settings } = req.body || {};
    if (!hospitalId || !req.authUser!.hospitalIds.includes(hospitalId)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const db = getDb();
    db.prepare(
      `INSERT OR REPLACE INTO hospital_settings (hospital_id, settings_json, updated_at)
       VALUES (?, ?, datetime('now'))`
    ).run(hospitalId, JSON.stringify(settings || {}));
    writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'HOSPITAL_SETTINGS_UPDATED',
      entityType: 'hospital',
      entityId: hospitalId,
    });
    res.json({ ok: true });
  }
);

// ========================
// PHASE 3 SERVICES: LABS & PHARMACY
// ========================
operationsRouter.get('/services/labs', (req, res) => {
  const city = String(req.query.city || '').trim().toLowerCase();
  const q = String(req.query.q || '').trim().toLowerCase();
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const db = getDb();
  const tests = db
    .prepare(
      `SELECT * FROM lab_tests
       WHERE is_active = 1
         AND (? = '' OR lower(city) = ?)
         AND (? = '' OR lower(test_name) LIKE '%' || ? || '%' OR lower(diagnostic_centre_name) LIKE '%' || ? || '%')
         AND (? IS NULL OR price <= ?)`
    )
    .all(city, city, q, q, q, maxPrice, maxPrice);

  const bookings =
    req.authUser?.role === 'patient'
      ? db
          .prepare(
            `SELECT lb.*, lt.test_name, lt.diagnostic_centre_name
             FROM lab_bookings lb JOIN lab_tests lt ON lt.id = lb.lab_test_id
             WHERE lb.patient_id = ? ORDER BY lb.created_at DESC`
          )
          .all(req.authUser.patientId ?? null)
      : [];

  res.json({ tests, bookings });
});

operationsRouter.post('/services/labs/book', requireRoles('patient'), (req, res) => {
  const { labTestId, collectionType, bookingDate, bookingTime, address } = req.body || {};
  const db = getDb();
  const test = db.prepare('SELECT * FROM lab_tests WHERE id = ?').get(labTestId) as
    | { id: string; price: number; test_name: string }
    | undefined;
  if (!test) {
    res.status(404).json({ error: 'Lab test not found.' });
    return;
  }
  const id = newId();
  const code = generateShortCode('CS-LAB');
  db.prepare(
    `INSERT INTO lab_bookings (id, booking_code, patient_id, lab_test_id, collection_type, booking_date, booking_time, address, amount, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`
  ).run(id, code, req.authUser!.patientId ?? null, test.id, collectionType || 'home_collection', bookingDate, bookingTime, address || '', test.price);

  createNotification({
    userId: req.authUser!.id,
    category: 'lab',
    title: 'Lab Test Booked',
    message: `Diagnostic booking ${code} (${test.test_name}) scheduled for ${bookingDate} at ${bookingTime}.`,
    actionUrl: '/patient/services',
  });

  res.status(201).json({ id, bookingCode: code, ok: true });
});

operationsRouter.get('/services/pharmacy', (req, res) => {
  const db = getDb();
  const pharmacies = db.prepare('SELECT * FROM pharmacies WHERE is_active = 1').all();
  const orders =
    req.authUser?.role === 'patient'
      ? db
          .prepare(
            `SELECT mo.*, ph.name as pharmacy_name, rx.prescription_code
             FROM medicine_orders mo
             JOIN pharmacies ph ON ph.id = mo.pharmacy_id
             LEFT JOIN prescriptions rx ON rx.id = mo.prescription_id
             WHERE mo.patient_id = ? ORDER BY mo.created_at DESC`
          )
          .all(req.authUser.patientId ?? null)
      : [];
  res.json({ pharmacies, orders });
});

operationsRouter.post('/services/pharmacy/order', requireRoles('patient'), (req, res) => {
  const { pharmacyId, prescriptionId, items, deliveryAddress } = req.body || {};
  if (!prescriptionId) {
    res.status(400).json({
      error: 'A valid doctor-issued digital prescription is required to order prescription medicines.',
    });
    return;
  }
  const db = getDb();
  const rx = db
    .prepare('SELECT id FROM prescriptions WHERE id = ? AND patient_id = ?')
    .get(prescriptionId, req.authUser!.patientId ?? null);
  if (!rx) {
    res.status(403).json({ error: 'Authorized prescription not found for this patient.' });
    return;
  }

  const id = newId();
  const orderCode = generateShortCode('CS-MED');
  const totalAmount = Array.isArray(items) ? items.length * 185 : 370;
  db.prepare(
    `INSERT INTO medicine_orders (id, order_code, patient_id, pharmacy_id, prescription_id, items_json, delivery_address, total_amount, verification_status, order_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', 'requested')`
  ).run(id, orderCode, req.authUser!.patientId ?? null, pharmacyId, prescriptionId, JSON.stringify(items || []), deliveryAddress || 'Home Address', totalAmount);

  res.status(201).json({ id, orderCode, ok: true });
});
