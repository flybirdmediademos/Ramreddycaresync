import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import type { Server } from 'node:http';
import { initSchema, resetDbForTest } from '../db/schema.js';
import { seedIfEmpty } from '../db/seed.js';
import { createApp } from '../index.js';

let server: Server;
let baseUrl = '';
const testDbPath = path.join(os.tmpdir(), `caresync-test-${Date.now()}.db`);

async function api(
  urlPath: string,
  opts: RequestInit & { cookie?: string } = {}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ status: number; data: Record<string, any>; cookie?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.cookie ? { Cookie: opts.cookie } : {}),
    ...((opts.headers as Record<string, string> | undefined) ?? {}),
  };
  const res = await fetch(`${baseUrl}${urlPath}`, { ...opts, headers });
  const setCookie = res.headers.get('set-cookie');
  const cookie = setCookie ? setCookie.split(';')[0] : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, data, cookie };
}

function futureWeekday(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  // Move to Tuesday (day 2) so doc-01 has both hosp-01 morning and hosp-03 afternoon schedules
  while (d.getDay() !== 2) {
    d.setDate(d.getDate() + 1);
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

describe('CareSync Full-Stack End-to-End Integration', () => {
  beforeAll(async () => {
    resetDbForTest(testDbPath);
    seedIfEmpty();
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 3099;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      fs.unlinkSync(testDbPath);
    } catch {
      // ignore
    }
  });

  it('authenticates all 4 unified demo roles, blocks legacy demo roles, and enforces RBAC + tenant + staff permissions', async () => {
    const roles = ['patient', 'doctor', 'hospital', 'super_admin'] as const;
    const cookies: Record<string, string> = {};

    for (const role of roles) {
      const res = await api('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      expect(res.status).toBe(200);
      expect(res.data.user.role).toBe(role);
      expect(res.data.token).toBeTruthy();
      expect(res.cookie).toBeTruthy();
      cookies[role] = res.cookie!;

      // Verify Bearer token fallback also authenticates /api/auth/me cleanly
      const meBearer = await api('/api/auth/me', {
        headers: { Authorization: `Bearer ${res.data.token}` },
      });
      expect(meBearer.status).toBe(200);
      expect(meBearer.data.user.role).toBe(role);
    }

    // Legacy demo roles must be rejected
    for (const oldRole of ['receptionist', 'hospital_admin']) {
      const rejected = await api('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role: oldRole }),
      });
      expect(rejected.status).toBe(400);
    }

    // Existing receptionist account authenticates under unified 'hospital' role with restricted staff permissions
    const recLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'reception@caresync.demo', password: 'Reception@123' }),
    });
    expect(recLogin.status).toBe(200);
    expect(recLogin.data.user.role).toBe('hospital');
    expect(recLogin.data.user.hospitalStaffRole).toBe('receptionist');
    expect(recLogin.data.user.hospitalPermissions).not.toContain('*');
    expect(recLogin.data.user.hospitalPermissions).toContain('checkin.manage');
    const receptionCookie = recLogin.cookie!;

    // Neither Hospital owner nor Reception staff can access private clinical notes or create prescriptions
    for (const c of [cookies.patient, cookies.hospital, receptionCookie]) {
      const rxAttempt = await api('/api/clinical/prescriptions', {
        method: 'POST',
        cookie: c,
        body: JSON.stringify({ appointmentId: 'x', diagnosis: 'Test', medicines: [] }),
      });
      expect(rxAttempt.status).toBe(403);

      const recordsAttempt = await api('/api/clinical/records?patientId=pat-01', { cookie: c });
      if (c !== cookies.patient) expect(recordsAttempt.status).toBe(403);
    }

    // Patient cannot access Super Admin
    const patToAdmin = await api('/api/admin/overview', { cookie: cookies.patient });
    expect(patToAdmin.status).toBe(403);

    // Reception staff can access front desk workspace & patients, but NOT admin-only endpoints
    const recWorkspace = await api('/api/ops/hospital/workspace', { cookie: receptionCookie });
    expect(recWorkspace.status).toBe(200);

    const recToDepts = await api('/api/ops/hospital/departments', {
      method: 'POST',
      cookie: receptionCookie,
      body: JSON.stringify({ hospitalId: 'hosp-01', name: 'Unauthorized Dept' }),
    });
    expect(recToDepts.status).toBe(403);

    const recToStaff = await api('/api/ops/hospital/staff', {
      method: 'POST',
      cookie: receptionCookie,
      body: JSON.stringify({
        hospitalId: 'hosp-01',
        fullName: 'Hacker',
        email: 'hacker@example.com',
        phone: '+919999999999',
      }),
    });
    expect(recToStaff.status).toBe(403);

    const recToSettings = await api('/api/ops/hospital/settings', {
      method: 'PUT',
      cookie: receptionCookie,
      body: JSON.stringify({ hospitalId: 'hosp-01', settings: {} }),
    });
    expect(recToSettings.status).toBe(403);

    // Hospital tenant isolation: hosp-01 owner cannot query hosp-02
    const tenantCheck = await api('/api/ops/hospital/overview?hospitalId=hosp-02', {
      cookie: cookies.hospital,
    });
    expect(tenantCheck.status).toBe(403);

    // Logout revokes session
    const logoutRes = await api('/api/auth/logout', { method: 'POST', cookie: cookies.patient });
    expect(logoutRes.status).toBe(200);
    const meAfterLogout = await api('/api/auth/me', { cookie: cookies.patient });
    expect(meAfterLogout.status).toBe(401);
  });

  it('supports symptom guidance, doctor search filters, and 17 specializations', async () => {
    const spRes = await api('/api/specializations');
    expect(spRes.status).toBe(200);
    expect(spRes.data.specializations.length).toBe(17);

    const urgentSearch = await api('/api/doctors?symptom=Severe%20Chest%20Pain');
    expect(urgentSearch.status).toBe(200);
    expect(urgentSearch.data.urgentWarning).toContain('108');
    expect(urgentSearch.data.doctors.length).toBeGreaterThan(0);

    const hydDocs = await api('/api/doctors?city=Hyderabad&maxFee=800');
    expect(hydDocs.status).toBe(200);
    expect((hydDocs.data.doctors as Array<{ consultationFee: number }>).every((d) => d.consultationFee <= 800)).toBe(
      true
    );
  });

  it('prevents double-booking across online + walk-in shared engine, race conditions, and releases cancelled/no-show slots', async () => {
    const p1 = await api('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'patient' }),
    });
    const p2 = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Test Second Patient',
        email: `second.${Date.now()}@example.com`,
        phone: '+919988776655',
        password: 'Password@123',
      }),
    });
    expect(p2.status).toBe(201);

    const hosp = await api('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'hospital' }),
    });

    const testDate = futureWeekday(10);

    // Simultaneous booking attempts for doc-01 at hosp-01 10:00
    const [bookA, bookB] = await Promise.all([
      api('/api/appointments', {
        method: 'POST',
        cookie: p1.cookie,
        body: JSON.stringify({
          doctorId: 'doc-01',
          hospitalId: 'hosp-01',
          consultationType: 'in_person',
          slotDate: testDate,
          startTime: '10:00',
          paymentMethod: 'upi',
        }),
      }),
      api('/api/appointments', {
        method: 'POST',
        cookie: p2.cookie,
        body: JSON.stringify({
          doctorId: 'doc-01',
          hospitalId: 'hosp-01',
          consultationType: 'in_person',
          slotDate: testDate,
          startTime: '10:00',
          paymentMethod: 'upi',
        }),
      }),
    ]);

    const statuses = [bookA.status, bookB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = bookA.status === 201 ? bookA : bookB;
    const loser = bookA.status === 409 ? bookA : bookB;
    expect(loser.data.alternatives.length).toBeGreaterThan(0);

    // Walk-in attempt on the same occupied 10:00 slot must be blocked by the shared atomic booking engine
    const walkInConflict = await api('/api/appointments', {
      method: 'POST',
      cookie: hosp.cookie,
      body: JSON.stringify({
        patientId: 'pat-01',
        doctorId: 'doc-01',
        hospitalId: 'hosp-01',
        consultationType: 'in_person',
        slotDate: testDate,
        startTime: '10:00',
        paymentMethod: 'cash',
      }),
    });
    expect(walkInConflict.status).toBe(409);

    // Cancel winner slot and verify slot is released back to available
    const cancelRes = await api(`/api/appointments/${winner.data.appointmentId}/cancel`, {
      method: 'POST',
      cookie: bookA.status === 201 ? p1.cookie : p2.cookie,
      body: JSON.stringify({ reason: 'E2E release check' }),
    });
    expect(cancelRes.status).toBe(200);

    const slotsAfterCancel = await api(`/api/doctors/doc-01/slots?hospitalId=hosp-01&date=${testDate}`);
    const slotAfter = (slotsAfterCancel.data.slots as Array<{ startTime: string; state: string }>).find(
      (s) => s.startTime === '10:00'
    );
    expect(slotAfter?.state).toBe('available');

    // Book walk-in on 10:00, reschedule it, then mark no-show and verify slot releases
    const walkInBook = await api('/api/appointments', {
      method: 'POST',
      cookie: hosp.cookie,
      body: JSON.stringify({
        patientId: 'pat-01',
        doctorId: 'doc-01',
        hospitalId: 'hosp-01',
        consultationType: 'in_person',
        slotDate: testDate,
        startTime: '10:00',
        paymentMethod: 'cash',
      }),
    });
    expect(walkInBook.status).toBe(201);

    const resched = await api(`/api/appointments/${walkInBook.data.appointmentId}/reschedule`, {
      method: 'POST',
      cookie: hosp.cookie,
      body: JSON.stringify({ slotDate: testDate, startTime: '10:15' }),
    });
    expect(resched.status).toBe(200);

    const noShow = await api(`/api/appointments/${resched.data.newAppointment.appointmentId}/status`, {
      method: 'PATCH',
      cookie: hosp.cookie,
      body: JSON.stringify({ status: 'no_show' }),
    });
    expect(noShow.status).toBe(200);

    const slotsAfterNoShow = await api(`/api/doctors/doc-01/slots?hospitalId=hosp-01&date=${testDate}`);
    const releasedSlot = (slotsAfterNoShow.data.slots as Array<{ startTime: string; state: string }>).find(
      (s) => s.startTime === '10:15'
    );
    expect(releasedSlot?.state).toBe('available');
  });

  it('executes full Patient -> Hospital Staff Desk (Walk-in, Check-in, Billing, Schedules, Staff) -> Doctor Rx -> Review workflow', async () => {
    const pat = await api('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'patient' }) });
    const hospOwner = await api('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'hospital' }) });
    const staffLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'reception@caresync.demo', password: 'Reception@123' }),
    });
    const doc = await api('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role: 'doctor' }) });

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const slotsRes = await api(`/api/doctors/doc-01/slots?hospitalId=hosp-01&date=${todayStr}`);
    const todaySlots = slotsRes.data.slots as Array<{ startTime: string; state: string }>;
    const freeSlot = todaySlots.find((s) => s.state === 'available');
    const bookDate = freeSlot ? todayStr : futureWeekday(1);
    const useSlots = freeSlot
      ? todaySlots
      : ((await api(`/api/doctors/doc-01/slots?hospitalId=hosp-01&date=${bookDate}`)).data.slots as Array<{
          startTime: string;
          state: string;
        }>);
    const chosen = useSlots.find((s) => s.state === 'available');
    expect(chosen).toBeTruthy();
    if (!chosen) throw new Error('Expected an available slot');

    // 1. Patient books online
    const booked = await api('/api/appointments', {
      method: 'POST',
      cookie: pat.cookie,
      body: JSON.stringify({
        doctorId: 'doc-01',
        hospitalId: 'hosp-01',
        consultationType: 'in_person',
        slotDate: bookDate,
        startTime: chosen.startTime,
        reasonForVisit: 'E2E Cardiology Follow-up',
        paymentMethod: 'pay_at_hospital',
      }),
    });
    expect(booked.status).toBe(201);

    // 2. Reception staff (under unified Hospital role) checks in via QR -> generates token & collects payment
    const checkIn = await api('/api/ops/queue/check-in', {
      method: 'POST',
      cookie: staffLogin.cookie,
      body: JSON.stringify({ qrToken: booked.data.qrToken }),
    });
    expect(checkIn.status).toBe(200);
    expect(checkIn.data.tokenNumber).toBeGreaterThan(0);

    const collected = await api('/api/ops/payments/collect', {
      method: 'POST',
      cookie: staffLogin.cookie,
      body: JSON.stringify({ appointmentId: booked.data.appointmentId, paymentMethod: 'upi' }),
    });
    expect(collected.status).toBe(200);
    expect(collected.data.paymentStatus).toBe('paid');

    // 3. Hospital owner manages departments, schedules, staff, profile, and settings
    const deptRes = await api('/api/ops/hospital/departments', {
      method: 'POST',
      cookie: hospOwner.cookie,
      body: JSON.stringify({ hospitalId: 'hosp-01', name: 'Preventive Heart Unit', floor: 'Floor 5' }),
    });
    expect(deptRes.status).toBe(201);

    const newStaffRes = await api('/api/ops/hospital/staff', {
      method: 'POST',
      cookie: hospOwner.cookie,
      body: JSON.stringify({
        hospitalId: 'hosp-01',
        fullName: 'Desk Coordinator Test',
        email: `desk.${Date.now()}@caresync.demo`,
        phone: '+919876500111',
        staffRole: 'receptionist',
      }),
    });
    expect(newStaffRes.status).toBe(201);

    const hospOverview = await api('/api/ops/hospital/overview', { cookie: hospOwner.cookie });
    expect(hospOverview.status).toBe(200);
    expect(hospOverview.data.invoices.length).toBeGreaterThan(0);
    expect(hospOverview.data.schedules.length).toBeGreaterThan(0);

    // Hospital owner manages doctor schedules (add & delete schedule block)
    const firstDocAff = (hospOverview.data.doctors as Array<{ affiliation_id: string }>)[0].affiliation_id;
    const schedCreated = await api('/api/ops/hospital/schedules', {
      method: 'POST',
      cookie: hospOwner.cookie,
      body: JSON.stringify({
        hospitalId: 'hosp-01',
        affiliationId: firstDocAff,
        dayOfWeek: 0,
        startTime: '10:00',
        endTime: '12:00',
        consultationMode: 'both',
      }),
    });
    expect(schedCreated.status).toBe(201);
    const schedDeleted = await api(`/api/ops/hospital/schedules/${schedCreated.data.id}`, {
      method: 'DELETE',
      cookie: hospOwner.cookie,
    });
    expect(schedDeleted.status).toBe(200);

    // 4. Doctor issues digital prescription & completes consultation
    const rx = await api('/api/clinical/prescriptions', {
      method: 'POST',
      cookie: doc.cookie,
      body: JSON.stringify({
        appointmentId: booked.data.appointmentId,
        status: 'finalized',
        complaints: 'Mild palpitations',
        observations: 'BP 118/76, Sinus rhythm',
        diagnosis: 'Normal Sinus Rhythm — Preventive Advice',
        recommendedLabTests: ['Lipid Profile'],
        generalAdvice: 'Walk 30 mins daily',
        medicines: [
          {
            medicineName: 'Magnesium Glycinate',
            strength: '250 mg',
            dosage: '1 Tablet',
            frequency: 'Once Nightly',
            morningDose: false,
            afternoonDose: false,
            nightDose: true,
            foodTiming: 'after_food',
            durationDays: 14,
            quantity: '14 Tablets',
          },
        ],
      }),
    });
    expect(rx.status).toBe(201);

    // 5. Patient sees prescription & submits verified review (duplicate blocked)
    const patRx = await api('/api/clinical/prescriptions', { cookie: pat.cookie });
    expect(
      (patRx.data.prescriptions as Array<{ prescription_code: string }>).some(
        (p) => p.prescription_code === rx.data.prescriptionCode
      )
    ).toBe(true);

    const rev1 = await api('/api/clinical/reviews', {
      method: 'POST',
      cookie: pat.cookie,
      body: JSON.stringify({ appointmentId: booked.data.appointmentId, rating: 5, comment: 'Excellent care!' }),
    });
    expect(rev1.status).toBe(201);

    const rev2 = await api('/api/clinical/reviews', {
      method: 'POST',
      cookie: pat.cookie,
      body: JSON.stringify({ appointmentId: booked.data.appointmentId, rating: 4, comment: 'Duplicate' }),
    });
    expect(rev2.status).toBe(409);
  });

  it('migrates legacy 5-role SQLite database safely without deleting receptionist accounts or records', () => {
    const legacyDbPath = path.join(os.tmpdir(), `caresync-legacy-${Date.now()}.db`);
    const legacyDb = new DatabaseSync(legacyDbPath);
    legacyDb.exec(`
      CREATE TABLE roles (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL CHECK (code IN ('patient','doctor','hospital_admin','receptionist','super_admin')),
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE permissions (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, module TEXT NOT NULL, description TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE role_permissions (role_id TEXT NOT NULL, permission_id TEXT NOT NULL, PRIMARY KEY (role_id, permission_id));
      CREATE TABLE users (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, phone TEXT, password_hash TEXT NOT NULL, full_name TEXT NOT NULL,
        role_code TEXT NOT NULL REFERENCES roles(code), avatar_url TEXT, preferred_language TEXT NOT NULL DEFAULT 'en',
        is_active INTEGER NOT NULL DEFAULT 1, is_demo INTEGER NOT NULL DEFAULT 0, reset_token TEXT, reset_token_expires_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE hospitals (id TEXT PRIMARY KEY, admin_user_id TEXT REFERENCES users(id), name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL, area TEXT NOT NULL, city TEXT NOT NULL, pincode TEXT NOT NULL);
      CREATE TABLE hospital_branches (id TEXT PRIMARY KEY, hospital_id TEXT NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL, area TEXT NOT NULL, city TEXT NOT NULL, state TEXT NOT NULL, pincode TEXT NOT NULL, phone TEXT NOT NULL, is_main_branch INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE hospital_staff (
        id TEXT PRIMARY KEY, hospital_id TEXT NOT NULL, branch_id TEXT, user_id TEXT NOT NULL,
        staff_role TEXT NOT NULL CHECK (staff_role IN ('hospital_admin','receptionist','staff')),
        permissions_json TEXT NOT NULL DEFAULT '[]', is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (hospital_id, user_id)
      );
      CREATE TABLE notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'in_app', delivery_mode TEXT NOT NULL DEFAULT 'live_in_app', is_read INTEGER NOT NULL DEFAULT 0, action_url TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
      INSERT INTO roles (id, code, name) VALUES ('role-patient','patient','Patient'),('role-doctor','doctor','Doctor'),('role-hospital','hospital_admin','Hospital Admin'),('role-reception','receptionist','Receptionist'),('role-admin','super_admin','Super Admin');
      INSERT INTO users (id, email, password_hash, full_name, role_code) VALUES ('u-adm','admin@h.demo','x','Owner','hospital_admin'),('u-rec','rec@h.demo','x','Kavya','receptionist');
      INSERT INTO hospitals (id, admin_user_id, name, slug, phone, email, address, area, city, pincode) VALUES ('h1','u-adm','Test Hosp','test-hosp','1234567890','h@h.demo','Addr','Area','Hyd','500001');
      INSERT INTO hospital_staff (id, hospital_id, user_id, staff_role, permissions_json) VALUES ('s1','h1','u-adm','hospital_admin','["*"]'),('s2','h1','u-rec','receptionist','["checkin","queue","walkin","payments"]');
      INSERT INTO notifications (id, user_id, category, title, message, action_url) VALUES ('n1','u-rec','checkin','Desk','Ready','/reception/dashboard');
    `);
    legacyDb.close();

    // Opening via initSchema runs idempotent migrations
    const migratedDb = new DatabaseSync(legacyDbPath);
    migratedDb.exec('PRAGMA foreign_keys = ON;');
    initSchema(migratedDb);

    const roleCodes = (migratedDb.prepare('SELECT code FROM roles').all() as Array<{ code: string }>).map((r) => r.code);
    expect(roleCodes.sort()).toEqual(['doctor', 'hospital', 'patient', 'super_admin']);

    const recUser = migratedDb.prepare('SELECT role_code FROM users WHERE id = ?').get('u-rec') as { role_code: string };
    expect(recUser.role_code).toBe('hospital');

    const recStaff = migratedDb
      .prepare('SELECT staff_role, permissions_json FROM hospital_staff WHERE user_id = ?')
      .get('u-rec') as { staff_role: string; permissions_json: string };
    expect(recStaff.staff_role).toBe('receptionist');
    expect(JSON.parse(recStaff.permissions_json)).not.toContain('*');
    expect(JSON.parse(recStaff.permissions_json)).toContain('checkin.manage');

    const notif = migratedDb.prepare('SELECT action_url FROM notifications WHERE id = ?').get('n1') as { action_url: string };
    expect(notif.action_url).toBe('/hospital/dashboard?tab=checkin');

    migratedDb.close();
    try {
      fs.unlinkSync(legacyDbPath);
    } catch {
      // ignore
    }
  });
});
