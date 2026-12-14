import { Router } from 'express';
import { z } from 'zod';
import type { SQLInputValue } from 'node:sqlite';
import { getDb } from '../db/schema.js';
import { newId } from '../lib/crypto.js';
import { createNotification, writeAuditLog } from '../lib/audit.js';
import { broadcastEvent } from '../lib/sse.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { hasHospitalPermission } from '../lib/hospitalPermissions.js';
import {
  bookAppointmentTx,
  isValidStatusTransition,
  reserveSlotTx,
} from '../services/availability.js';

export const appointmentsRouter = Router();

appointmentsRouter.use(requireAuth);

// List appointments scoped strictly to the logged-in user's role & tenant
appointmentsRouter.get('/', (req, res) => {
  const user = req.authUser!;
  const statusFilter = String(req.query.status || '').trim();
  const dateFilter = String(req.query.date || '').trim();
  const db = getDb();

  let where = '1=1';
  const params: SQLInputValue[] = [];

  if (user.role === 'patient') {
    where += ' AND a.patient_id = ?';
    params.push(user.patientId ?? null);
  } else if (user.role === 'doctor') {
    where += ' AND a.doctor_id = ?';
    params.push(user.doctorId ?? null);
  } else if (user.role === 'hospital') {
    if (
      user.hospitalIds.length === 0 ||
      (!hasHospitalPermission(user.hospitalPermissions, 'appointments.manage') &&
        !hasHospitalPermission(user.hospitalPermissions, 'overview.view'))
    ) {
      res.json({ appointments: [] });
      return;
    }
    where += ` AND a.hospital_id IN (${user.hospitalIds.map(() => '?').join(',')})`;
    params.push(...user.hospitalIds);
  }

  if (statusFilter) {
    where += ' AND a.status = ?';
    params.push(statusFilter);
  }
  if (dateFilter) {
    where += ' AND a.slot_date = ?';
    params.push(dateFilter);
  }

  const rows = db
    .prepare(
      `SELECT a.*,
        du.full_name as doctor_name, d.portrait_url as doctor_portrait, d.qualifications_summary as doctor_qualifications,
        sp.name as specialization_name,
        pu.full_name as patient_name, p.patient_code, p.gender as patient_gender, p.blood_group as patient_blood_group,
        fm.full_name as family_member_name, fm.relationship as family_relationship,
        h.name as hospital_name, h.city as hospital_city, h.area as hospital_area, h.address as hospital_address, h.phone as hospital_phone,
        pq.token_number, pq.queue_status, pq.estimated_wait_minutes,
        rx.id as prescription_id, rx.prescription_code
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       JOIN patients p ON p.id = a.patient_id
       JOIN users pu ON pu.id = p.user_id
       LEFT JOIN family_members fm ON fm.id = a.family_member_id
       JOIN hospitals h ON h.id = a.hospital_id
       LEFT JOIN patient_queues pq ON pq.appointment_id = a.id
       LEFT JOIN prescriptions rx ON rx.appointment_id = a.id
       WHERE ${where}
       ORDER BY a.slot_date DESC, a.start_time ASC`
    )
    .all(...params);

  res.json({ appointments: rows });
});

appointmentsRouter.get('/:id', (req, res) => {
  const user = req.authUser!;
  const db = getDb();
  const apt = db
    .prepare(
      `SELECT a.*,
        du.full_name as doctor_name, d.portrait_url as doctor_portrait, d.registration_number as doctor_reg,
        sp.name as specialization_name,
        pu.full_name as patient_name, p.patient_code, pu.phone as patient_phone,
        fm.full_name as family_member_name, fm.relationship as family_relationship,
        h.name as hospital_name, h.address as hospital_address, h.area as hospital_area, h.city as hospital_city, h.phone as hospital_phone,
        pq.token_number, pq.queue_status, pq.estimated_wait_minutes,
        rx.id as prescription_id, rx.prescription_code
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       JOIN patients p ON p.id = a.patient_id
       JOIN users pu ON pu.id = p.user_id
       LEFT JOIN family_members fm ON fm.id = a.family_member_id
       JOIN hospitals h ON h.id = a.hospital_id
       LEFT JOIN patient_queues pq ON pq.appointment_id = a.id
       LEFT JOIN prescriptions rx ON rx.appointment_id = a.id
       WHERE a.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!apt) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }

  // Enforce ownership / tenant access
  if (user.role === 'patient' && apt.patient_id !== user.patientId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (user.role === 'doctor' && apt.doctor_id !== user.doctorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (
    user.role === 'hospital' &&
    (!user.hospitalIds.includes(String(apt.hospital_id)) ||
      (!hasHospitalPermission(user.hospitalPermissions, 'appointments.manage') &&
        !hasHospitalPermission(user.hospitalPermissions, 'overview.view')))
  ) {
    res.status(403).json({ error: 'Hospital tenant access denied' });
    return;
  }

  const history = db
    .prepare('SELECT * FROM appointment_status_history WHERE appointment_id = ? ORDER BY created_at ASC')
    .all(req.params.id);

  // Live queue context for this doctor/hospital/date (without exposing other patients' private info)
  let queueSummary: Record<string, unknown> | null = null;
  if (apt.token_number) {
    const consulting = db
      .prepare(
        `SELECT token_number FROM patient_queues
         WHERE hospital_id = ? AND doctor_id = ? AND queue_date = ? AND queue_status = 'in_consultation'
         ORDER BY token_number ASC LIMIT 1`
      )
      .get(String(apt.hospital_id), String(apt.doctor_id), String(apt.slot_date)) as { token_number: number } | undefined;

    const ahead = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM patient_queues
         WHERE hospital_id = ? AND doctor_id = ? AND queue_date = ?
           AND queue_status IN ('waiting','called') AND token_number < ?`
      )
      .get(String(apt.hospital_id), String(apt.doctor_id), String(apt.slot_date), Number(apt.token_number)) as { cnt: number };

    queueSummary = {
      yourToken: apt.token_number,
      currentlyConsultingToken: consulting?.token_number ?? null,
      patientsAhead: ahead.cnt,
      estimatedWaitMinutes: Number(apt.estimated_wait_minutes || ahead.cnt * 12),
      isEstimate: true,
    };
  }

  res.json({ appointment: apt, history, queueSummary });
});

const reserveSchema = z.object({
  doctorId: z.string(),
  hospitalId: z.string(),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
});

appointmentsRouter.post('/reserve', requireRoles('patient'), (req, res) => {
  const parsed = reserveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid slot reservation payload.' });
    return;
  }
  const result = reserveSlotTx({
    ...parsed.data,
    patientId: req.authUser!.patientId!,
  });
  if (!result.ok) {
    res.status(409).json(result);
    return;
  }
  res.json(result);
});

const bookSchema = z.object({
  doctorId: z.string(),
  hospitalId: z.string(),
  consultationType: z.enum(['in_person', 'online']),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  familyMemberId: z.string().nullable().optional(),
  reasonForVisit: z.string().max(400).optional(),
  paymentMethod: z.enum(['upi', 'card', 'netbanking', 'pay_at_hospital', 'cash']),
  idempotencyKey: z.string().optional(),
  patientId: z.string().optional(), // Receptionist walk-in booking on behalf of patient
});

appointmentsRouter.post('/', requireRoles('patient', 'hospital'), (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid appointment data.', details: parsed.error.flatten() });
    return;
  }
  const user = req.authUser!;
  const targetPatientId =
    user.role === 'patient' ? user.patientId! : parsed.data.patientId || '';

  if (!targetPatientId) {
    res.status(400).json({ error: 'patientId is required when booking on behalf of a patient.' });
    return;
  }

  if (user.role === 'hospital') {
    if (!hasHospitalPermission(user.hospitalPermissions, 'walkin.book')) {
      res.status(403).json({ error: 'Insufficient hospital permissions to book walk-in appointments.' });
      return;
    }
    if (!user.hospitalIds.includes(parsed.data.hospitalId)) {
      res.status(403).json({ error: 'Cannot book for a hospital outside your assigned tenant.' });
      return;
    }
  }

  const db = getDb();
  if (parsed.data.familyMemberId) {
    const fam = db
      .prepare('SELECT id FROM family_members WHERE id = ? AND patient_id = ?')
      .get(parsed.data.familyMemberId, targetPatientId);
    if (!fam) {
      res.status(403).json({ error: 'Unauthorized family member selection.' });
      return;
    }
  }

  const result = bookAppointmentTx({
    actorUserId: user.id,
    actorRole: user.role,
    patientId: targetPatientId,
    familyMemberId: parsed.data.familyMemberId ?? null,
    doctorId: parsed.data.doctorId,
    hospitalId: parsed.data.hospitalId,
    consultationType: parsed.data.consultationType,
    bookingSource: user.role === 'patient' ? 'online' : 'walk_in',
    slotDate: parsed.data.slotDate,
    startTime: parsed.data.startTime,
    reasonForVisit: parsed.data.reasonForVisit,
    paymentMethod: parsed.data.paymentMethod,
    idempotencyKey: parsed.data.idempotencyKey,
  });

  if (!result.ok) {
    res.status(result.statusCode).json(result);
    return;
  }

  res.status(201).json(result);
});

appointmentsRouter.post('/:id/cancel', (req, res) => {
  const user = req.authUser!;
  const db = getDb();
  const apt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }
  if (user.role === 'patient' && apt.patient_id !== user.patientId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (user.role === 'doctor' && apt.doctor_id !== user.doctorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (user.role === 'hospital') {
    if (!hasHospitalPermission(user.hospitalPermissions, 'appointments.manage')) {
      res.status(403).json({ error: 'Insufficient hospital permissions to cancel appointments.' });
      return;
    }
    if (!user.hospitalIds.includes(String(apt.hospital_id))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
  }

  if (!isValidStatusTransition(String(apt.status), 'cancelled')) {
    res.status(400).json({ error: `Cannot cancel an appointment in status '${apt.status}'.` });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE appointments SET status = 'cancelled', payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END, updated_at = datetime('now') WHERE id = ?`
    ).run(String(apt.id));
    db.prepare(
      `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
       VALUES (?, ?, ?, 'cancelled', ?, ?)`
    ).run(newId(), String(apt.id), String(apt.status), user.id, String(req.body?.reason || 'Cancelled by user'));
    db.prepare(`DELETE FROM patient_queues WHERE appointment_id = ?`).run(String(apt.id));
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const patUser = db.prepare('SELECT user_id FROM patients WHERE id = ?').get(String(apt.patient_id)) as { user_id: string } | undefined;
  const docUser = db.prepare('SELECT user_id FROM doctors WHERE id = ?').get(String(apt.doctor_id)) as { user_id: string } | undefined;
  if (patUser) {
    createNotification({
      userId: patUser.user_id,
      category: 'appointment',
      title: 'Appointment Cancelled',
      message: `Appointment ${apt.appointment_code} on ${apt.slot_date} has been cancelled and the slot released.`,
      actionUrl: '/patient/appointments',
    });
  }
  if (docUser) {
    createNotification({
      userId: docUser.user_id,
      category: 'appointment',
      title: 'Appointment Cancelled',
      message: `Appointment ${apt.appointment_code} (${apt.slot_date} ${apt.start_time}) was cancelled.`,
      actionUrl: '/doctor/dashboard',
    });
  }

  writeAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'APPOINTMENT_CANCELLED',
    entityType: 'appointment',
    entityId: String(apt.id),
  });

  broadcastEvent('slot_updated', {
    doctorId: apt.doctor_id,
    hospitalId: apt.hospital_id,
    slotDate: apt.slot_date,
  });
  broadcastEvent('appointment_updated', { appointmentId: apt.id, status: 'cancelled' });

  res.json({ ok: true, status: 'cancelled' });
});

appointmentsRouter.post('/:id/reschedule', (req, res) => {
  const user = req.authUser!;
  const slotDate = String(req.body?.slotDate || '');
  const startTime = String(req.body?.startTime || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate) || !/^\d{2}:\d{2}$/.test(startTime)) {
    res.status(400).json({ error: 'Valid slotDate and startTime are required.' });
    return;
  }

  const db = getDb();
  const oldApt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!oldApt) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }
  if (user.role === 'patient' && oldApt.patient_id !== user.patientId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (user.role === 'doctor' && oldApt.doctor_id !== user.doctorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  if (user.role === 'hospital') {
    if (!hasHospitalPermission(user.hospitalPermissions, 'appointments.manage')) {
      res.status(403).json({ error: 'Insufficient hospital permissions to reschedule appointments.' });
      return;
    }
    if (!user.hospitalIds.includes(String(oldApt.hospital_id))) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
  }
  if (!isValidStatusTransition(String(oldApt.status), 'rescheduled')) {
    res.status(400).json({ error: `Cannot reschedule appointment in status '${oldApt.status}'.` });
    return;
  }

  // Book the new slot first atomically; if it succeeds, mark old one rescheduled
  const booked = bookAppointmentTx({
    actorUserId: user.id,
    actorRole: user.role,
    patientId: String(oldApt.patient_id),
    familyMemberId: oldApt.family_member_id ? String(oldApt.family_member_id) : null,
    doctorId: String(oldApt.doctor_id),
    hospitalId: String(oldApt.hospital_id),
    consultationType: oldApt.consultation_type as 'in_person' | 'online',
    bookingSource: user.role === 'hospital' ? 'walk_in' : 'online',
    slotDate,
    startTime,
    reasonForVisit: String(oldApt.reason_for_visit || 'Rescheduled Consultation'),
    paymentMethod: 'pay_at_hospital',
    rescheduledFromId: String(oldApt.id),
  });

  if (!booked.ok) {
    res.status(booked.statusCode).json(booked);
    return;
  }

  db.prepare(`UPDATE appointments SET status = 'rescheduled', updated_at = datetime('now') WHERE id = ?`).run(
    String(oldApt.id)
  );
  db.prepare(`DELETE FROM patient_queues WHERE appointment_id = ?`).run(String(oldApt.id));
  db.prepare(
    `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
     VALUES (?, ?, ?, 'rescheduled', ?, ?)`
  ).run(newId(), String(oldApt.id), String(oldApt.status), user.id, `Rescheduled to ${booked.appointmentCode}`);

  broadcastEvent('slot_updated', {
    doctorId: oldApt.doctor_id,
    hospitalId: oldApt.hospital_id,
    slotDate: oldApt.slot_date,
  });
  broadcastEvent('queue_updated', {
    hospitalId: oldApt.hospital_id,
    doctorId: oldApt.doctor_id,
  });

  res.json({ ok: true, newAppointment: booked });
});

appointmentsRouter.patch(
  '/:id/status',
  requireRoles('doctor', 'hospital'),
  (req, res) => {
    const user = req.authUser!;
    const nextStatus = String(req.body?.status || '');
    const db = getDb();
    const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!apt) {
      res.status(404).json({ error: 'Appointment not found' });
      return;
    }
    if (user.role === 'doctor' && apt.doctor_id !== user.doctorId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (user.role === 'hospital') {
      if (!hasHospitalPermission(user.hospitalPermissions, 'appointments.manage')) {
        res.status(403).json({ error: 'Insufficient hospital permissions to update appointment status.' });
        return;
      }
      if (!user.hospitalIds.includes(String(apt.hospital_id))) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    }
    if (!isValidStatusTransition(String(apt.status), nextStatus)) {
      res.status(400).json({ error: `Invalid status transition from ${apt.status} to ${nextStatus}.` });
      return;
    }

    db.prepare(`UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextStatus,
      String(apt.id)
    );
    db.prepare(
      `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(newId(), String(apt.id), String(apt.status), nextStatus, user.id, String(req.body?.note || 'Status updated'));

    if (nextStatus === 'completed') {
      db.prepare(
        `UPDATE patient_queues SET queue_status = 'completed', completed_at = datetime('now') WHERE appointment_id = ?`
      ).run(String(apt.id));
    } else if (nextStatus === 'in_consultation') {
      db.prepare(
        `UPDATE patient_queues SET queue_status = 'in_consultation', called_at = COALESCE(called_at, datetime('now')) WHERE appointment_id = ?`
      ).run(String(apt.id));
    } else if (nextStatus === 'no_show') {
      db.prepare(`UPDATE patient_queues SET queue_status = 'absent' WHERE appointment_id = ?`).run(String(apt.id));
      broadcastEvent('slot_updated', {
        doctorId: apt.doctor_id,
        hospitalId: apt.hospital_id,
        slotDate: apt.slot_date,
      });
    }

    writeAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'APPOINTMENT_STATUS_UPDATED',
      entityType: 'appointment',
      entityId: String(apt.id),
      details: { fromStatus: apt.status, toStatus: nextStatus },
    });

    broadcastEvent('appointment_updated', { appointmentId: apt.id, status: nextStatus });
    broadcastEvent('queue_updated', { hospitalId: apt.hospital_id, doctorId: apt.doctor_id });

    res.json({ ok: true, status: nextStatus });
  }
);

appointmentsRouter.post('/waiting-list', requireRoles('patient'), (req, res) => {
  const { doctorId, hospitalId, preferredDate } = req.body || {};
  if (!doctorId || !hospitalId || !preferredDate) {
    res.status(400).json({ error: 'doctorId, hospitalId and preferredDate are required.' });
    return;
  }
  const db = getDb();
  const id = newId();
  db.prepare(
    `INSERT INTO waiting_list (id, patient_id, doctor_id, hospital_id, preferred_date, status)
     VALUES (?, ?, ?, ?, ?, 'waiting')`
  ).run(id, req.authUser!.patientId ?? null, doctorId, hospitalId, preferredDate);
  res.status(201).json({ ok: true, id });
});
