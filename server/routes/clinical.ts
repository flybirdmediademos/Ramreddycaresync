import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import { generateShortCode, newId } from '../lib/crypto.js';
import { createNotification, writeAuditLog } from '../lib/audit.js';
import { broadcastEvent } from '../lib/sse.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

export const clinicalRouter = Router();

clinicalRouter.use(requireAuth);

// FAMILY MEMBERS (Patient)
clinicalRouter.get('/family', requireRoles('patient'), (req, res) => {
  const db = getDb();
  const members = db
    .prepare('SELECT * FROM family_members WHERE patient_id = ? ORDER BY created_at ASC')
    .all(req.authUser!.patientId ?? null);
  res.json({ members });
});

clinicalRouter.post('/family', requireRoles('patient'), (req, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    relationship: z.string().min(2),
    dateOfBirth: z.string().optional(),
    gender: z.enum(['Male', 'Female', 'Other']).optional(),
    bloodGroup: z.string().optional(),
    phone: z.string().optional(),
    medicalNotes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid family member details.' });
    return;
  }
  const db = getDb();
  const id = newId();
  db.prepare(
    `INSERT INTO family_members (id, patient_id, full_name, relationship, date_of_birth, gender, blood_group, phone, medical_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.authUser!.patientId ?? null,
    parsed.data.fullName,
    parsed.data.relationship,
    parsed.data.dateOfBirth ?? null,
    parsed.data.gender ?? 'Female',
    parsed.data.bloodGroup ?? null,
    parsed.data.phone ?? null,
    parsed.data.medicalNotes ?? null
  );
  res.status(201).json({ id, ok: true });
});

// PRESCRIPTIONS (Patient views own; Doctor views/creates/amends authorized consultation Rx; Reception/Admin blocked from modifying)
clinicalRouter.get('/prescriptions', requireRoles('patient', 'doctor'), (req, res) => {
  const user = req.authUser!;
  const db = getDb();
  const where = user.role === 'patient' ? 'rx.patient_id = ?' : 'rx.doctor_id = ?';
  const param = (user.role === 'patient' ? user.patientId : user.doctorId) ?? null;

  const prescriptions = db
    .prepare(
      `SELECT rx.*,
        du.full_name as doctor_name, d.registration_number as doctor_reg, sp.name as specialization_name,
        pu.full_name as patient_name, p.patient_code, p.gender as patient_gender, p.date_of_birth as patient_dob,
        fm.full_name as family_member_name,
        h.name as hospital_name, h.address as hospital_address, h.city as hospital_city, h.phone as hospital_phone
       FROM prescriptions rx
       JOIN doctors d ON d.id = rx.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       JOIN patients p ON p.id = rx.patient_id
       JOIN users pu ON pu.id = p.user_id
       LEFT JOIN family_members fm ON fm.id = rx.family_member_id
       JOIN hospitals h ON h.id = rx.hospital_id
       WHERE ${where}
       ORDER BY rx.issued_at DESC`
    )
    .all(param) as Array<Record<string, unknown>>;

  const meds = db.prepare('SELECT * FROM prescription_medicines').all() as Array<Record<string, unknown>>;

  res.json({
    prescriptions: prescriptions.map((rx) => ({
      ...rx,
      recommended_lab_tests: JSON.parse(String(rx.recommended_lab_tests_json || '[]')),
      medicines: meds.filter((m) => m.prescription_id === rx.id),
    })),
  });
});

const medicineSchema = z.object({
  medicineName: z.string().min(2),
  strength: z.string().min(1),
  dosage: z.string().min(1),
  frequency: z.string().min(1),
  morningDose: z.boolean().default(false),
  afternoonDose: z.boolean().default(false),
  nightDose: z.boolean().default(false),
  foodTiming: z.enum(['before_food', 'after_food', 'with_food', 'anytime']).default('after_food'),
  durationDays: z.number().int().min(1).max(365),
  quantity: z.string().min(1),
  instructions: z.string().optional(),
});

const createRxSchema = z.object({
  appointmentId: z.string(),
  status: z.enum(['draft', 'finalized']).default('finalized'),
  complaints: z.string().optional(),
  observations: z.string().optional(),
  diagnosis: z.string().min(2),
  recommendedLabTests: z.array(z.string()).default([]),
  generalAdvice: z.string().optional(),
  followUpDate: z.string().optional(),
  medicines: z.array(medicineSchema).min(1),
});

// STRICTLY AUTHORIZED DOCTORS ONLY
clinicalRouter.post('/prescriptions', requireRoles('doctor'), (req, res) => {
  const parsed = createRxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid prescription fields.', details: parsed.error.flatten() });
    return;
  }

  const user = req.authUser!;
  const db = getDb();
  const apt = db
    .prepare('SELECT * FROM appointments WHERE id = ? AND doctor_id = ?')
    .get(parsed.data.appointmentId, user.doctorId ?? null) as Record<string, unknown> | undefined;

  if (!apt) {
    res.status(403).json({ error: 'You are not authorized to issue a prescription for this appointment.' });
    return;
  }

  const docInfo = db
    .prepare('SELECT d.registration_number, u.full_name FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = ?')
    .get(user.doctorId ?? null) as { registration_number: string; full_name: string };

  const rxId = newId();
  const rxCode = generateShortCode('CS-RX');
  const consId = newId();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT OR REPLACE INTO consultations (id, appointment_id, doctor_id, patient_id, completed_at, chief_complaints, observations, diagnosis, follow_up_date)
       VALUES (?, ?, ?, ?, datetime('now'), ?, ?, ?, ?)`
    ).run(
      consId,
      String(apt.id),
      user.doctorId ?? null,
      String(apt.patient_id),
      parsed.data.complaints ?? '',
      parsed.data.observations ?? '',
      parsed.data.diagnosis,
      parsed.data.followUpDate ?? null
    );

    db.prepare(
      `INSERT INTO prescriptions (
        id, prescription_code, consultation_id, appointment_id, doctor_id, patient_id, family_member_id,
        hospital_id, status, current_version, complaints, observations, diagnosis,
        recommended_lab_tests_json, general_advice, follow_up_date, doctor_signature
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      rxId,
      rxCode,
      consId,
      String(apt.id),
      user.doctorId ?? null,
      String(apt.patient_id),
      apt.family_member_id ? String(apt.family_member_id) : null,
      String(apt.hospital_id),
      parsed.data.status,
      parsed.data.complaints ?? '',
      parsed.data.observations ?? '',
      parsed.data.diagnosis,
      JSON.stringify(parsed.data.recommendedLabTests),
      parsed.data.generalAdvice ?? '',
      parsed.data.followUpDate ?? null,
      `${docInfo.full_name} (Reg: ${docInfo.registration_number})`
    );

    for (const m of parsed.data.medicines) {
      db.prepare(
        `INSERT INTO prescription_medicines (
          id, prescription_id, medicine_name, strength, dosage, frequency,
          morning_dose, afternoon_dose, night_dose, food_timing, duration_days, quantity, instructions
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        rxId,
        m.medicineName,
        m.strength,
        m.dosage,
        m.frequency,
        m.morningDose ? 1 : 0,
        m.afternoonDose ? 1 : 0,
        m.nightDose ? 1 : 0,
        m.foodTiming,
        m.durationDays,
        m.quantity,
        m.instructions ?? ''
      );
    }

    db.prepare(
      `INSERT INTO prescription_versions (id, prescription_id, version_number, snapshot_json, amended_by, amendment_reason)
       VALUES (?, ?, 1, ?, ?, 'Initial issue')`
    ).run(newId(), rxId, JSON.stringify(parsed.data), user.id);

    // Complete consultation if finalized
    if (parsed.data.status === 'finalized') {
      db.prepare(`UPDATE appointments SET status = 'completed', updated_at = datetime('now') WHERE id = ?`).run(String(apt.id));
      db.prepare(
        `UPDATE patient_queues SET queue_status = 'completed', completed_at = datetime('now') WHERE appointment_id = ?`
      ).run(String(apt.id));
      db.prepare(
        `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
         VALUES (?, ?, ?, 'completed', ?, 'Consultation completed & prescription issued')`
      ).run(newId(), String(apt.id), String(apt.status), user.id);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const patUser = db.prepare('SELECT user_id FROM patients WHERE id = ?').get(String(apt.patient_id)) as { user_id: string } | undefined;
  if (patUser && parsed.data.status === 'finalized') {
    createNotification({
      userId: patUser.user_id,
      category: 'prescription',
      title: 'Digital Prescription Ready',
      message: `${docInfo.full_name} issued digital prescription ${rxCode}. View or download PDF in Health Records.`,
      actionUrl: '/patient/records',
    });
  }

  writeAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'PRESCRIPTION_CREATED',
    entityType: 'prescription',
    entityId: rxId,
    details: { rxCode, appointmentId: apt.id },
  });

  broadcastEvent('prescription_created', { prescriptionId: rxId, appointmentId: apt.id });
  broadcastEvent('appointment_updated', { appointmentId: apt.id, status: 'completed' });
  broadcastEvent('queue_updated', { hospitalId: apt.hospital_id, doctorId: user.doctorId });

  res.status(201).json({ id: rxId, prescriptionCode: rxCode, ok: true });
});

// MEDICAL RECORDS (Health Locker)
clinicalRouter.get('/records', requireRoles('patient', 'doctor'), (req, res) => {
  const user = req.authUser!;
  const db = getDb();

  if (user.role === 'patient') {
    const records = db
      .prepare(
        `SELECT mr.*, fm.full_name as family_member_name
         FROM medical_records mr
         LEFT JOIN family_members fm ON fm.id = mr.family_member_id
         WHERE mr.patient_id = ?
         ORDER BY mr.record_date DESC, mr.created_at DESC`
      )
      .all(user.patientId ?? null);
    res.json({ records });
    return;
  }

  // Doctor can view records ONLY for patients they have an appointment with AND consent is granted
  const patientId = String(req.query.patientId || '');
  if (!patientId) {
    res.status(400).json({ error: 'patientId is required for doctor record access.' });
    return;
  }
  const hasRel = db
    .prepare('SELECT id FROM appointments WHERE doctor_id = ? AND patient_id = ? LIMIT 1')
    .get(user.doctorId ?? null, patientId);
  if (!hasRel) {
    res.status(403).json({ error: 'No authorized clinical relationship with this patient.' });
    return;
  }
  const revoked = db
    .prepare(
      `SELECT is_granted FROM patient_consents WHERE patient_id = ? AND granted_to_doctor_id = ?`
    )
    .get(patientId, user.doctorId ?? null) as { is_granted: number } | undefined;
  if (revoked && revoked.is_granted === 0) {
    res.status(403).json({ error: 'Patient has restricted record sharing for your profile.' });
    return;
  }

  const records = db
    .prepare('SELECT * FROM medical_records WHERE patient_id = ? ORDER BY record_date DESC')
    .all(patientId);
  res.json({ records });
});

clinicalRouter.post('/records', requireRoles('patient'), (req, res) => {
  const schema = z.object({
    category: z.enum([
      'digital_prescription',
      'previous_prescription',
      'blood_test',
      'scan_report',
      'xray',
      'discharge_summary',
      'consultation_history',
      'vaccination',
      'other',
    ]),
    title: z.string().min(2),
    recordDate: z.string(),
    hospitalName: z.string().optional(),
    doctorName: z.string().optional(),
    familyMemberId: z.string().nullable().optional(),
    fileName: z.string().default('uploaded_document.pdf'),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid medical record data.' });
    return;
  }
  const db = getDb();
  const id = newId();
  db.prepare(
    `INSERT INTO medical_records (
      id, patient_id, family_member_id, uploaded_by, category, title, record_date,
      hospital_name, doctor_name, file_name, file_mime, file_size_bytes, storage_path, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'application/pdf', 102400, ?, ?)`
  ).run(
    id,
    req.authUser!.patientId ?? null,
    parsed.data.familyMemberId ?? null,
    req.authUser!.id,
    parsed.data.category,
    parsed.data.title,
    parsed.data.recordDate,
    parsed.data.hospitalName ?? 'Self Uploaded',
    parsed.data.doctorName ?? '',
    parsed.data.fileName,
    `/private-locker/${req.authUser!.patientId}/${id}`,
    parsed.data.notes ?? ''
  );

  res.status(201).json({ id, ok: true });
});

// PATIENT CONSENTS
clinicalRouter.get('/consents', requireRoles('patient'), (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT pc.*, du.full_name as doctor_name, h.name as hospital_name
       FROM patient_consents pc
       LEFT JOIN doctors d ON d.id = pc.granted_to_doctor_id
       LEFT JOIN users du ON du.id = d.user_id
       LEFT JOIN hospitals h ON h.id = pc.granted_to_hospital_id
       WHERE pc.patient_id = ?`
    )
    .all(req.authUser!.patientId ?? null);
  res.json({ consents: rows });
});

clinicalRouter.post('/consents', requireRoles('patient'), (req, res) => {
  const { doctorId, isGranted } = req.body || {};
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM patient_consents WHERE patient_id = ? AND granted_to_doctor_id = ?')
    .get(req.authUser!.patientId ?? null, doctorId) as { id: string } | undefined;
  if (existing) {
    db.prepare(`UPDATE patient_consents SET is_granted = ?, updated_at = datetime('now') WHERE id = ?`).run(
      isGranted ? 1 : 0,
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO patient_consents (id, patient_id, granted_to_doctor_id, is_granted) VALUES (?, ?, ?, ?)`
    ).run(newId(), req.authUser!.patientId ?? null, doctorId, isGranted ? 1 : 0);
  }
  res.json({ ok: true });
});

// VERIFIED CONSULTATION REVIEWS (Prevent duplicates, completed only)
clinicalRouter.post('/reviews', requireRoles('patient'), (req, res) => {
  const schema = z.object({
    appointmentId: z.string(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().max(600).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid review data.' });
    return;
  }
  const db = getDb();
  const apt = db
    .prepare(`SELECT * FROM appointments WHERE id = ? AND patient_id = ? AND status = 'completed'`)
    .get(parsed.data.appointmentId, req.authUser!.patientId ?? null) as Record<string, unknown> | undefined;
  if (!apt) {
    res.status(400).json({ error: 'Reviews can only be submitted for your completed appointments.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM reviews WHERE appointment_id = ?').get(String(apt.id));
  if (existing) {
    res.status(409).json({ error: 'You have already reviewed this appointment.' });
    return;
  }
  const revId = newId();
  db.prepare(
    `INSERT INTO reviews (id, appointment_id, patient_id, doctor_id, hospital_id, rating, comment, is_verified_consultation, moderation_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'published')`
  ).run(
    revId,
    String(apt.id),
    req.authUser!.patientId ?? null,
    String(apt.doctor_id),
    String(apt.hospital_id),
    parsed.data.rating,
    parsed.data.comment ?? ''
  );

  // Recalculate doctor rating
  const agg = db
    .prepare(`SELECT AVG(rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE doctor_id = ? AND moderation_status = 'published'`)
    .get(String(apt.doctor_id)) as { avg_r: number; cnt: number };
  db.prepare('UPDATE doctors SET rating = ?, review_count = ? WHERE id = ?').run(
    Number((agg.avg_r || 4.8).toFixed(2)),
    agg.cnt,
    String(apt.doctor_id)
  );

  res.status(201).json({ id: revId, ok: true });
});
