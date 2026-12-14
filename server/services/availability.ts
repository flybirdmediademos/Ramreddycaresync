import type { DatabaseSync } from 'node:sqlite';
import { getDb } from '../db/schema.js';
import { generateShortCode, newId } from '../lib/crypto.js';
import { broadcastEvent } from '../lib/sse.js';
import { createNotification, writeAuditLog } from '../lib/audit.js';

export type SlotState = 'available' | 'occupied' | 'reserved' | 'unavailable' | 'completed';

export interface ComputedSlot {
  slotDate: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  startsAt: string; // ISO
  endsAt: string; // ISO
  period: 'morning' | 'afternoon' | 'evening';
  state: SlotState;
  reservedByMe?: boolean;
  reason?: string;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const m = (totalMinutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

export function toIsoLocal(dateStr: string, hhmm: string): string {
  // Store consistent ISO timestamps with +05:30 IST offset for Indian hospital operations
  return `${dateStr}T${hhmm}:00+05:30`;
}

export function getPeriod(hhmm: string): 'morning' | 'afternoon' | 'evening' {
  const mins = timeToMinutes(hhmm);
  if (mins < 12 * 60) return 'morning';
  if (mins < 17 * 60) return 'afternoon';
  return 'evening';
}

export function purgeExpiredReservations(db: DatabaseSync): void {
  db.prepare(`DELETE FROM slot_reservations WHERE datetime(expires_at) <= datetime('now')`).run();
}

export function getLocalTodayDate(): string {
  const now = new Date();
  // Format in Asia/Kolkata
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts;
}

export function getLocalNowMinutes(): number {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return timeToMinutes(formatted);
}

export function computeDoctorSlots(params: {
  doctorId: string;
  hospitalId: string;
  date: string; // YYYY-MM-DD
  patientId?: string;
}): {
  slots: ComputedSlot[];
  durationMinutes: number;
  travelBufferMinutes: number;
  exceptionNote?: string;
} {
  const db = getDb();
  purgeExpiredReservations(db);

  const affiliation = db
    .prepare(
      `SELECT id, slot_duration_minutes, travel_buffer_minutes
       FROM doctor_hospital_affiliations
       WHERE doctor_id = ? AND hospital_id = ? AND is_active = 1`
    )
    .get(params.doctorId, params.hospitalId) as
    | { id: string; slot_duration_minutes: number; travel_buffer_minutes: number }
    | undefined;

  if (!affiliation) {
    return { slots: [], durationMinutes: 15, travelBufferMinutes: 30, exceptionNote: 'Doctor not affiliated with this hospital.' };
  }

  const duration = affiliation.slot_duration_minutes;
  const travelBuffer = affiliation.travel_buffer_minutes;

  // Check hospital holiday
  const hospitalRow = db
    .prepare('SELECT holidays_json FROM hospitals WHERE id = ?')
    .get(params.hospitalId) as { holidays_json: string } | undefined;
  const holidays: string[] = hospitalRow ? JSON.parse(hospitalRow.holidays_json || '[]') : [];
  if (holidays.includes(params.date)) {
    return {
      slots: [],
      durationMinutes: duration,
      travelBufferMinutes: travelBuffer,
      exceptionNote: 'Hospital holiday on this date.',
    };
  }

  // Check doctor schedule exception on this date
  const exceptions = db
    .prepare(
      `SELECT exception_type, start_time, end_time, reason, hospital_id
       FROM schedule_exceptions
       WHERE doctor_id = ? AND exception_date = ? AND (hospital_id IS NULL OR hospital_id = ?)`
    )
    .all(params.doctorId, params.date, params.hospitalId) as Array<{
    exception_type: string;
    start_time: string | null;
    end_time: string | null;
    reason: string | null;
    hospital_id: string | null;
  }>;

  const fullDayOff = exceptions.find(
    (e) =>
      ['holiday', 'emergency_leave', 'blocked'].includes(e.exception_type) &&
      (!e.start_time || !e.end_time)
  );
  if (fullDayOff) {
    return {
      slots: [],
      durationMinutes: duration,
      travelBufferMinutes: travelBuffer,
      exceptionNote: fullDayOff.reason || `Doctor unavailable (${fullDayOff.exception_type.replace('_', ' ')})`,
    };
  }

  // Day of week in Asia/Kolkata
  const dateObj = new Date(`${params.date}T12:00:00+05:30`);
  const dayOfWeek = dateObj.getDay(); // 0 (Sun) - 6 (Sat)

  const customHours = exceptions.filter((e) => e.exception_type === 'custom_hours' && e.start_time && e.end_time);

  const schedules =
    customHours.length > 0
      ? customHours.map((c) => ({
          start_time: c.start_time as string,
          end_time: c.end_time as string,
          break_start: null as string | null,
          break_end: null as string | null,
        }))
      : (db
          .prepare(
            `SELECT start_time, end_time, break_start, break_end
             FROM doctor_schedules
             WHERE doctor_id = ? AND hospital_id = ? AND day_of_week = ? AND is_active = 1
             ORDER BY start_time ASC`
          )
          .all(params.doctorId, params.hospitalId, dayOfWeek) as Array<{
          start_time: string;
          end_time: string;
          break_start: string | null;
          break_end: string | null;
        }>);

  if (schedules.length === 0) {
    return {
      slots: [],
      durationMinutes: duration,
      travelBufferMinutes: travelBuffer,
      exceptionNote: 'No consulting hours scheduled on this day.',
    };
  }

  // Fetch all active appointments for this doctor on this date across ALL hospitals
  const doctorAppointments = db
    .prepare(
      `SELECT hospital_id, start_time, end_time, status
       FROM appointments
       WHERE doctor_id = ? AND slot_date = ? AND status NOT IN ('cancelled','rescheduled','no_show')`
    )
    .all(params.doctorId, params.date) as Array<{
    hospital_id: string;
    start_time: string;
    end_time: string;
    status: string;
  }>;

  // Fetch active reservations across ALL hospitals
  const activeReservations = db
    .prepare(
      `SELECT hospital_id, patient_id, start_time, starts_at, ends_at
       FROM slot_reservations
       WHERE doctor_id = ? AND slot_date = ? AND datetime(expires_at) > datetime('now')`
    )
    .all(params.doctorId, params.date) as Array<{
    hospital_id: string;
    patient_id: string;
    start_time: string;
    starts_at: string;
    ends_at: string;
  }>;

  const partialBlocks = exceptions.filter(
    (e) => e.exception_type === 'blocked' && e.start_time && e.end_time
  );

  const today = getLocalTodayDate();
  const nowMinutes = getLocalNowMinutes();
  const isPastDate = params.date < today;
  const isToday = params.date === today;

  const computed: ComputedSlot[] = [];
  const seenTimes = new Set<string>();

  for (const sched of schedules) {
    const startMins = timeToMinutes(sched.start_time);
    const endMins = timeToMinutes(sched.end_time);
    const breakStart = sched.break_start ? timeToMinutes(sched.break_start) : null;
    const breakEnd = sched.break_end ? timeToMinutes(sched.break_end) : null;

    for (let cursor = startMins; cursor + duration <= endMins; cursor += duration) {
      const slotEnd = cursor + duration;
      const startTime = minutesToTime(cursor);
      const endTime = minutesToTime(slotEnd);
      if (seenTimes.has(startTime)) continue;
      seenTimes.add(startTime);

      // Skip lunch break
      if (breakStart !== null && breakEnd !== null && cursor < breakEnd && slotEnd > breakStart) {
        continue;
      }

      let state: SlotState = 'available';
      let reservedByMe = false;
      let reason: string | undefined;

      // Check partial blocks
      const isBlocked = partialBlocks.some((b) => {
        const bStart = timeToMinutes(b.start_time!);
        const bEnd = timeToMinutes(b.end_time!);
        return cursor < bEnd && slotEnd > bStart;
      });
      if (isBlocked) {
        state = 'unavailable';
        reason = 'Doctor unavailable during this window';
      }

      // Check past time
      if (isPastDate || (isToday && cursor <= nowMinutes + 5)) {
        state = 'unavailable';
        reason = 'Past slot';
      }

      // Check overlapping appointments across ALL hospitals (with travel buffer if different hospital)
      for (const appt of doctorAppointments) {
        const aStart = timeToMinutes(appt.start_time);
        const aEnd = timeToMinutes(appt.end_time);
        const buffer = appt.hospital_id === params.hospitalId ? 0 : travelBuffer;
        if (cursor < aEnd + buffer && slotEnd + buffer > aStart) {
          if (appt.hospital_id === params.hospitalId && appt.start_time === startTime && appt.status === 'completed') {
            state = 'completed';
          } else {
            state = 'occupied';
            reason = appt.hospital_id === params.hospitalId ? 'Slot already booked' : 'Doctor at another hospital (travel buffer)';
          }
          break;
        }
      }

      // Check temporary checkout reservations
      if (state === 'available') {
        for (const resv of activeReservations) {
          const rStart = timeToMinutes(resv.start_time);
          const rEnd = rStart + duration;
          const buffer = resv.hospital_id === params.hospitalId ? 0 : travelBuffer;
          if (cursor < rEnd + buffer && slotEnd + buffer > rStart) {
            if (params.patientId && resv.patient_id === params.patientId && resv.hospital_id === params.hospitalId) {
              reservedByMe = true;
            } else {
              state = 'reserved';
              reason = 'Temporarily held during checkout';
            }
            break;
          }
        }
      }

      computed.push({
        slotDate: params.date,
        startTime,
        endTime,
        startsAt: toIsoLocal(params.date, startTime),
        endsAt: toIsoLocal(params.date, endTime),
        period: getPeriod(startTime),
        state,
        reservedByMe,
        reason,
      });
    }
  }

  computed.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  return { slots: computed, durationMinutes: duration, travelBufferMinutes: travelBuffer };
}

export function findNextAvailableSlots(
  doctorId: string,
  hospitalId: string,
  fromDate: string,
  limit = 4
): ComputedSlot[] {
  const results: ComputedSlot[] = [];
  const start = new Date(`${fromDate}T12:00:00+05:30`);
  for (let i = 0; i < 7 && results.length < limit; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
    const { slots } = computeDoctorSlots({ doctorId, hospitalId, date: dateStr });
    for (const s of slots) {
      if (s.state === 'available') {
        results.push(s);
        if (results.length >= limit) break;
      }
    }
  }
  return results;
}

export function reserveSlotTx(params: {
  doctorId: string;
  hospitalId: string;
  patientId: string;
  slotDate: string;
  startTime: string;
}): { ok: true; reservationId: string; expiresAt: string } | { ok: false; error: string; alternatives: ComputedSlot[] } {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    purgeExpiredReservations(db);
    // Clear any prior reservation by this same patient for this doctor/date
    db.prepare('DELETE FROM slot_reservations WHERE patient_id = ?').run(params.patientId);

    const { slots, durationMinutes } = computeDoctorSlots({
      doctorId: params.doctorId,
      hospitalId: params.hospitalId,
      date: params.slotDate,
      patientId: params.patientId,
    });

    const target = slots.find((s) => s.startTime === params.startTime);
    if (!target || target.state !== 'available') {
      db.exec('ROLLBACK;');
      return {
        ok: false,
        error: target?.reason || 'Selected slot is no longer available.',
        alternatives: findNextAvailableSlots(params.doctorId, params.hospitalId, params.slotDate, 4),
      };
    }

    const endTime = minutesToTime(timeToMinutes(params.startTime) + durationMinutes);
    const reservationId = newId();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    db.prepare(
      `INSERT INTO slot_reservations (id, doctor_id, hospital_id, patient_id, slot_date, start_time, starts_at, ends_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      reservationId,
      params.doctorId,
      params.hospitalId,
      params.patientId,
      params.slotDate,
      params.startTime,
      toIsoLocal(params.slotDate, params.startTime),
      toIsoLocal(params.slotDate, endTime),
      expiresAt
    );

    db.exec('COMMIT;');
    broadcastEvent('slot_updated', {
      doctorId: params.doctorId,
      hospitalId: params.hospitalId,
      slotDate: params.slotDate,
    });
    return { ok: true, reservationId, expiresAt };
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function bookAppointmentTx(params: {
  actorUserId: string;
  actorRole: string;
  patientId: string;
  familyMemberId?: string | null;
  doctorId: string;
  hospitalId: string;
  consultationType: 'in_person' | 'online';
  bookingSource?: 'online' | 'walk_in' | 'follow_up';
  slotDate: string;
  startTime: string;
  reasonForVisit?: string;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'pay_at_hospital' | 'cash';
  idempotencyKey?: string;
  rescheduledFromId?: string | null;
}):
  | {
      ok: true;
      appointmentId: string;
      appointmentCode: string;
      qrToken: string;
      totalAmount: number;
      paymentStatus: string;
    }
  | { ok: false; statusCode: number; error: string; alternatives: ComputedSlot[] } {
  const db = getDb();

  // Idempotency check
  if (params.idempotencyKey) {
    const existingPayment = db
      .prepare('SELECT appointment_id FROM payments WHERE idempotency_key = ?')
      .get(params.idempotencyKey) as { appointment_id: string | null } | undefined;
    if (existingPayment?.appointment_id) {
      const existingAppt = db
        .prepare('SELECT id, appointment_code, qr_token, total_amount, payment_status FROM appointments WHERE id = ?')
        .get(existingPayment.appointment_id) as {
        id: string;
        appointment_code: string;
        qr_token: string;
        total_amount: number;
        payment_status: string;
      };
      if (existingAppt) {
        return {
          ok: true,
          appointmentId: existingAppt.id,
          appointmentCode: existingAppt.appointment_code,
          qrToken: existingAppt.qr_token,
          totalAmount: existingAppt.total_amount,
          paymentStatus: existingAppt.payment_status,
        };
      }
    }
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    purgeExpiredReservations(db);

    const affiliation = db
      .prepare(
        `SELECT id, branch_id, consultation_fee, online_fee, slot_duration_minutes, travel_buffer_minutes
         FROM doctor_hospital_affiliations
         WHERE doctor_id = ? AND hospital_id = ? AND is_active = 1`
      )
      .get(params.doctorId, params.hospitalId) as
      | {
          id: string;
          branch_id: string | null;
          consultation_fee: number;
          online_fee: number;
          slot_duration_minutes: number;
          travel_buffer_minutes: number;
        }
      | undefined;

    if (!affiliation) {
      db.exec('ROLLBACK;');
      return { ok: false, statusCode: 400, error: 'Invalid doctor/hospital affiliation.', alternatives: [] };
    }

    const { slots } = computeDoctorSlots({
      doctorId: params.doctorId,
      hospitalId: params.hospitalId,
      date: params.slotDate,
      patientId: params.patientId,
    });

    const target = slots.find((s) => s.startTime === params.startTime);
    if (!target || target.state !== 'available') {
      db.exec('ROLLBACK;');
      return {
        ok: false,
        statusCode: 409,
        error: target?.reason || 'This time slot was just booked by another patient. Please pick an alternative time.',
        alternatives: findNextAvailableSlots(params.doctorId, params.hospitalId, params.slotDate, 4),
      };
    }

    // Explicit cross-hospital overlap check inside transaction
    const startMins = timeToMinutes(params.startTime);
    const endMins = startMins + affiliation.slot_duration_minutes;
    const endTime = minutesToTime(endMins);

    const existingSameDay = db
      .prepare(
        `SELECT hospital_id, start_time, end_time
         FROM appointments
         WHERE doctor_id = ? AND slot_date = ? AND status NOT IN ('cancelled','rescheduled','no_show')`
      )
      .all(params.doctorId, params.slotDate) as Array<{
      hospital_id: string;
      start_time: string;
      end_time: string;
    }>;

    for (const appt of existingSameDay) {
      const aStart = timeToMinutes(appt.start_time);
      const aEnd = timeToMinutes(appt.end_time);
      const buffer = appt.hospital_id === params.hospitalId ? 0 : affiliation.travel_buffer_minutes;
      if (startMins < aEnd + buffer && endMins + buffer > aStart) {
        db.exec('ROLLBACK;');
        return {
          ok: false,
          statusCode: 409,
          error: 'Slot conflict detected across doctor schedule.',
          alternatives: findNextAvailableSlots(params.doctorId, params.hospitalId, params.slotDate, 4),
        };
      }
    }

    const consultationFee =
      params.consultationType === 'online' ? affiliation.online_fee : affiliation.consultation_fee;
    const platformFee = params.consultationType === 'online' ? 29 : 19;
    const totalAmount = consultationFee + platformFee;
    const isOfflinePay = params.paymentMethod === 'pay_at_hospital' || params.paymentMethod === 'cash';
    const paymentStatus =
      params.paymentMethod === 'cash' ? 'paid' : isOfflinePay ? 'pay_at_hospital' : 'paid';

    const appointmentId = newId();
    const appointmentCode = generateShortCode('CS-APT');
    const qrToken = `CARESYNC:${appointmentCode}:${newId().slice(0, 8).toUpperCase()}`;
    const videoRoomId = params.consultationType === 'online' ? `room-${appointmentCode.toLowerCase()}` : null;

    db.prepare(
      `INSERT INTO appointments (
        id, appointment_code, patient_id, family_member_id, doctor_id, hospital_id, branch_id,
        affiliation_id, consultation_type, booking_source, slot_date, start_time, end_time,
        starts_at, ends_at, status, reason_for_visit, qr_token, consultation_fee, platform_fee,
        discount_amount, total_amount, payment_status, rescheduled_from_id, video_room_id, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, 0, ?, ?, ?, ?, 1)`
    ).run(
      appointmentId,
      appointmentCode,
      params.patientId,
      params.familyMemberId ?? null,
      params.doctorId,
      params.hospitalId,
      affiliation.branch_id,
      affiliation.id,
      params.consultationType,
      params.bookingSource ?? 'online',
      params.slotDate,
      params.startTime,
      endTime,
      toIsoLocal(params.slotDate, params.startTime),
      toIsoLocal(params.slotDate, endTime),
      params.reasonForVisit ?? 'General Consultation',
      qrToken,
      consultationFee,
      platformFee,
      totalAmount,
      paymentStatus,
      params.rescheduledFromId ?? null,
      videoRoomId
    );

    db.prepare(
      `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, changed_by, note)
       VALUES (?, ?, NULL, 'confirmed', ?, ?)`
    ).run(newId(), appointmentId, params.actorUserId, `Booked via ${params.bookingSource ?? 'online'}`);

    // Remove reservation
    db.prepare('DELETE FROM slot_reservations WHERE patient_id = ?').run(params.patientId);

    // Record payment & invoice
    const paymentId = newId();
    const commissionRate = 5.0;
    const commissionAmount = Number(((totalAmount * commissionRate) / 100).toFixed(2));
    const txRef = generateShortCode('TXN');
    const gatewayMode = isOfflinePay
      ? 'offline'
      : process.env.RAZORPAY_KEY_ID
        ? 'razorpay_test'
        : 'demo_test';

    db.prepare(
      `INSERT INTO payments (
        id, transaction_ref, idempotency_key, appointment_id, patient_id, hospital_id,
        amount, platform_commission, payment_method, gateway_mode, status, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      txRef,
      params.idempotencyKey ?? null,
      appointmentId,
      params.patientId,
      params.hospitalId,
      totalAmount,
      commissionAmount,
      params.paymentMethod,
      gatewayMode,
      paymentStatus === 'paid' ? 'paid' : 'pending',
      paymentStatus === 'paid' ? new Date().toISOString() : null
    );

    db.prepare(
      `INSERT INTO invoices (id, invoice_number, payment_id, appointment_id, patient_id, hospital_id, subtotal, platform_fee, discount, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      newId(),
      generateShortCode('INV'),
      paymentId,
      appointmentId,
      params.patientId,
      params.hospitalId,
      consultationFee,
      platformFee,
      totalAmount
    );

    db.prepare(
      `INSERT INTO commissions (id, payment_id, hospital_id, commission_rate, commission_amount)
       VALUES (?, ?, ?, ?, ?)`
    ).run(newId(), paymentId, params.hospitalId, commissionRate, commissionAmount);

    db.exec('COMMIT;');

    // Notify patient and doctor
    const patientUser = db
      .prepare('SELECT user_id FROM patients WHERE id = ?')
      .get(params.patientId) as { user_id: string } | undefined;
    const doctorInfo = db
      .prepare('SELECT d.user_id, u.full_name FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = ?')
      .get(params.doctorId) as { user_id: string; full_name: string } | undefined;
    const hospitalInfo = db
      .prepare('SELECT name, admin_user_id FROM hospitals WHERE id = ?')
      .get(params.hospitalId) as { name: string; admin_user_id: string | null } | undefined;

    if (patientUser) {
      createNotification({
        userId: patientUser.user_id,
        category: 'appointment',
        title: 'Appointment Confirmed',
        message: `Your appointment ${appointmentCode} with ${doctorInfo?.full_name || 'Doctor'} at ${hospitalInfo?.name || 'Hospital'} on ${params.slotDate} at ${params.startTime} is confirmed.`,
        actionUrl: '/patient/appointments',
      });
    }
    if (doctorInfo) {
      createNotification({
        userId: doctorInfo.user_id,
        category: 'appointment',
        title: 'New Appointment Booked',
        message: `New appointment ${appointmentCode} scheduled for ${params.slotDate} at ${params.startTime}.`,
        actionUrl: '/doctor/dashboard',
      });
    }
    const hospitalStaffUsers = db
      .prepare('SELECT user_id FROM hospital_staff WHERE hospital_id = ? AND is_active = 1')
      .all(params.hospitalId) as Array<{ user_id: string }>;
    const notifyUserIds = Array.from(
      new Set([
        ...(hospitalInfo?.admin_user_id ? [hospitalInfo.admin_user_id] : []),
        ...hospitalStaffUsers.map((s) => s.user_id),
      ])
    );
    for (const targetUid of notifyUserIds) {
      createNotification({
        userId: targetUid,
        category: 'appointment',
        title: 'New Hospital Booking',
        message: `Appointment ${appointmentCode} booked with ${doctorInfo?.full_name || 'Doctor'} on ${params.slotDate}.`,
        actionUrl: '/hospital/dashboard?tab=appointments',
      });
    }

    writeAuditLog({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: 'APPOINTMENT_BOOKED',
      entityType: 'appointment',
      entityId: appointmentId,
      details: { appointmentCode, doctorId: params.doctorId, hospitalId: params.hospitalId, slotDate: params.slotDate, startTime: params.startTime },
    });

    broadcastEvent('slot_updated', { doctorId: params.doctorId, hospitalId: params.hospitalId, slotDate: params.slotDate });
    broadcastEvent('appointment_created', { appointmentId, doctorId: params.doctorId, hospitalId: params.hospitalId });

    return {
      ok: true,
      appointmentId,
      appointmentCode,
      qrToken,
      totalAmount,
      paymentStatus,
    };
  } catch (err: unknown) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    // Handle UNIQUE constraint conflict cleanly
    if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
      return {
        ok: false,
        statusCode: 409,
        error: 'This slot was just reserved or booked by another user.',
        alternatives: findNextAvailableSlots(params.doctorId, params.hospitalId, params.slotDate, 4),
      };
    }
    throw err;
  }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled', 'rescheduled'],
  confirmed: ['checked_in', 'waiting', 'in_consultation', 'cancelled', 'rescheduled', 'no_show'],
  checked_in: ['waiting', 'in_consultation', 'cancelled', 'no_show'],
  waiting: ['in_consultation', 'cancelled', 'no_show'],
  in_consultation: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  rescheduled: [],
  no_show: [],
};

export function isValidStatusTransition(from: string, to: string): boolean {
  return (VALID_TRANSITIONS[from] || []).includes(to);
}
