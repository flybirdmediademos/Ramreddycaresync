import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { runMigrations } from './migrations.js';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  return process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'caresync.db');
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  dbInstance = db;
  initSchema(db);
  return db;
}

export function resetDbForTest(customPath: string): DatabaseSync {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  process.env.DATABASE_PATH = customPath;
  return getDb();
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL CHECK (code IN ('patient','doctor','hospital','super_admin')),
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      module TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      PRIMARY KEY (role_id, permission_id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role_code TEXT NOT NULL REFERENCES roles(code),
      avatar_url TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','te','hi')),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      reset_token TEXT,
      reset_token_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT REFERENCES users(id),
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      tagline TEXT,
      logo_url TEXT,
      cover_image_url TEXT,
      phone TEXT NOT NULL,
      emergency_phone TEXT,
      email TEXT NOT NULL,
      address TEXT NOT NULL,
      area TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Andhra Pradesh',
      pincode TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      working_hours_json TEXT NOT NULL DEFAULT '{}',
      holidays_json TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'approved' CHECK (verification_status IN ('pending','approved','rejected','suspended')),
      is_emergency_available INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospital_branches (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      area TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      phone TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      is_main_branch INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospital_staff (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES hospital_branches(id) ON DELETE SET NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      staff_role TEXT NOT NULL CHECK (staff_role IN ('hospital_owner','hospital_admin','receptionist','staff')),
      permissions_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (hospital_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS hospital_settings (
      hospital_id TEXT PRIMARY KEY REFERENCES hospitals(id) ON DELETE CASCADE,
      settings_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS specializations (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT,
      icon_key TEXT NOT NULL,
      pastel_bg TEXT NOT NULL DEFAULT '#EFF6FF',
      accent_color TEXT NOT NULL DEFAULT '#2563EB',
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      specialization_id TEXT REFERENCES specializations(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      floor TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (hospital_id, name)
    );

    CREATE TABLE IF NOT EXISTS symptoms (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      is_urgent INTEGER NOT NULL DEFAULT 0,
      emergency_guidance TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS symptom_specialization_mappings (
      symptom_id TEXT NOT NULL REFERENCES symptoms(id) ON DELETE CASCADE,
      specialization_id TEXT NOT NULL REFERENCES specializations(id) ON DELETE CASCADE,
      relevance_weight INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (symptom_id, specialization_id)
    );

    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      patient_code TEXT UNIQUE NOT NULL,
      date_of_birth TEXT,
      gender TEXT CHECK (gender IN ('Male','Female','Other')),
      blood_group TEXT,
      address TEXT,
      area TEXT,
      city TEXT,
      state TEXT,
      pincode TEXT,
      emergency_contact_name TEXT,
      emergency_contact_phone TEXT,
      allergies TEXT,
      chronic_conditions TEXT,
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      date_of_birth TEXT,
      gender TEXT CHECK (gender IN ('Male','Female','Other')),
      blood_group TEXT,
      phone TEXT,
      medical_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      specialization_id TEXT NOT NULL REFERENCES specializations(id),
      registration_number TEXT UNIQUE NOT NULL,
      registration_council TEXT NOT NULL DEFAULT 'Andhra Pradesh Medical Council',
      bio TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 5,
      qualifications_summary TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('Male','Female','Other')),
      languages_json TEXT NOT NULL DEFAULT '["English","Telugu"]',
      services_json TEXT NOT NULL DEFAULT '[]',
      portrait_url TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      success_rate INTEGER NOT NULL DEFAULT 96,
      awards_count INTEGER NOT NULL DEFAULT 5,
      is_verified INTEGER NOT NULL DEFAULT 1,
      online_consultation_enabled INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctor_qualifications (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      degree TEXT NOT NULL,
      institution TEXT NOT NULL,
      year_completed INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctor_verifications (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      registration_number TEXT NOT NULL,
      document_url TEXT,
      status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('pending','verified','rejected')),
      reviewed_by TEXT REFERENCES users(id),
      reviewed_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctor_hospital_affiliations (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES hospital_branches(id) ON DELETE SET NULL,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      consultation_fee REAL NOT NULL,
      online_fee REAL NOT NULL,
      slot_duration_minutes INTEGER NOT NULL DEFAULT 15 CHECK (slot_duration_minutes IN (10,15,20,30)),
      travel_buffer_minutes INTEGER NOT NULL DEFAULT 30,
      doctor_can_edit_fee INTEGER NOT NULL DEFAULT 0,
      is_primary INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (doctor_id, hospital_id)
    );

    CREATE TABLE IF NOT EXISTS doctor_schedules (
      id TEXT PRIMARY KEY,
      affiliation_id TEXT NOT NULL REFERENCES doctor_hospital_affiliations(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      break_start TEXT,
      break_end TEXT,
      consultation_mode TEXT NOT NULL DEFAULT 'both' CHECK (consultation_mode IN ('in_person','online','both')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS schedule_exceptions (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT REFERENCES hospitals(id) ON DELETE CASCADE,
      exception_date TEXT NOT NULL,
      exception_type TEXT NOT NULL CHECK (exception_type IN ('holiday','emergency_leave','blocked','custom_hours')),
      start_time TEXT,
      end_time TEXT,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS appointment_slots (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','booked','blocked','completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (doctor_id, hospital_id, starts_at)
    );

    CREATE TABLE IF NOT EXISTS slot_reservations (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      appointment_code TEXT UNIQUE NOT NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      family_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES hospital_branches(id) ON DELETE SET NULL,
      affiliation_id TEXT NOT NULL REFERENCES doctor_hospital_affiliations(id),
      consultation_type TEXT NOT NULL CHECK (consultation_type IN ('in_person','online')),
      booking_source TEXT NOT NULL DEFAULT 'online' CHECK (booking_source IN ('online','walk_in','follow_up')),
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (
        status IN ('pending','confirmed','checked_in','waiting','in_consultation','completed','cancelled','rescheduled','no_show')
      ),
      reason_for_visit TEXT,
      qr_token TEXT UNIQUE NOT NULL,
      consultation_fee REAL NOT NULL,
      platform_fee REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','pay_at_hospital','refunded','failed')),
      rescheduled_from_id TEXT REFERENCES appointments(id),
      video_room_id TEXT,
      is_demo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_doctor_slot
      ON appointments(doctor_id, slot_date, start_time)
      WHERE status NOT IN ('cancelled','rescheduled','no_show');

    CREATE TABLE IF NOT EXISTS appointment_status_history (
      id TEXT PRIMARY KEY,
      appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      changed_by TEXT REFERENCES users(id),
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patient_queues (
      id TEXT PRIMARY KEY,
      appointment_id TEXT UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      queue_date TEXT NOT NULL,
      token_number INTEGER NOT NULL,
      queue_status TEXT NOT NULL DEFAULT 'waiting' CHECK (queue_status IN ('waiting','called','in_consultation','completed','skipped','absent')),
      estimated_wait_minutes INTEGER NOT NULL DEFAULT 15,
      checked_in_at TEXT NOT NULL DEFAULT (datetime('now')),
      called_at TEXT,
      completed_at TEXT,
      UNIQUE (hospital_id, doctor_id, queue_date, token_number)
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id TEXT PRIMARY KEY,
      appointment_id TEXT UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      patient_id TEXT NOT NULL REFERENCES patients(id),
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      chief_complaints TEXT,
      observations TEXT,
      diagnosis TEXT,
      follow_up_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clinical_notes (
      id TEXT PRIMARY KEY,
      consultation_id TEXT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      note_text TEXT NOT NULL,
      vitals_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id TEXT PRIMARY KEY,
      prescription_code TEXT UNIQUE NOT NULL,
      consultation_id TEXT REFERENCES consultations(id) ON DELETE SET NULL,
      appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      patient_id TEXT NOT NULL REFERENCES patients(id),
      family_member_id TEXT REFERENCES family_members(id),
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      status TEXT NOT NULL DEFAULT 'finalized' CHECK (status IN ('draft','finalized','amended')),
      current_version INTEGER NOT NULL DEFAULT 1,
      complaints TEXT,
      observations TEXT,
      diagnosis TEXT NOT NULL,
      recommended_lab_tests_json TEXT NOT NULL DEFAULT '[]',
      general_advice TEXT,
      follow_up_date TEXT,
      doctor_signature TEXT NOT NULL,
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prescription_medicines (
      id TEXT PRIMARY KEY,
      prescription_id TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
      medicine_name TEXT NOT NULL,
      strength TEXT NOT NULL,
      dosage TEXT NOT NULL,
      frequency TEXT NOT NULL,
      morning_dose INTEGER NOT NULL DEFAULT 0,
      afternoon_dose INTEGER NOT NULL DEFAULT 0,
      night_dose INTEGER NOT NULL DEFAULT 0,
      food_timing TEXT NOT NULL DEFAULT 'after_food' CHECK (food_timing IN ('before_food','after_food','with_food','anytime')),
      duration_days INTEGER NOT NULL,
      quantity TEXT NOT NULL,
      instructions TEXT
    );

    CREATE TABLE IF NOT EXISTS prescription_versions (
      id TEXT PRIMARY KEY,
      prescription_id TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      snapshot_json TEXT NOT NULL,
      amended_by TEXT NOT NULL REFERENCES users(id),
      amendment_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medical_records (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      family_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
      appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      category TEXT NOT NULL CHECK (category IN (
        'digital_prescription','previous_prescription','blood_test','scan_report','xray','discharge_summary','consultation_history','vaccination','other'
      )),
      title TEXT NOT NULL,
      record_date TEXT NOT NULL,
      hospital_name TEXT,
      doctor_name TEXT,
      file_name TEXT NOT NULL,
      file_mime TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patient_consents (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      granted_to_doctor_id TEXT REFERENCES doctors(id) ON DELETE CASCADE,
      granted_to_hospital_id TEXT REFERENCES hospitals(id) ON DELETE CASCADE,
      scope TEXT NOT NULL DEFAULT 'records_and_history',
      is_granted INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lab_tests (
      id TEXT PRIMARY KEY,
      diagnostic_centre_name TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT NOT NULL,
      test_name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      home_collection_available INTEGER NOT NULL DEFAULT 1,
      turnaround_hours INTEGER NOT NULL DEFAULT 24,
      preparation_notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS lab_bookings (
      id TEXT PRIMARY KEY,
      booking_code TEXT UNIQUE NOT NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      family_member_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
      lab_test_id TEXT NOT NULL REFERENCES lab_tests(id),
      recommended_by_doctor_id TEXT REFERENCES doctors(id),
      collection_type TEXT NOT NULL CHECK (collection_type IN ('home_collection','centre_visit')),
      booking_date TEXT NOT NULL,
      booking_time TEXT NOT NULL,
      address TEXT,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','sample_collected','processing','report_ready','cancelled')),
      report_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pharmacies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      license_number TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT NOT NULL,
      phone TEXT NOT NULL,
      delivery_available INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS medicine_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      pharmacy_id TEXT NOT NULL REFERENCES pharmacies(id),
      prescription_id TEXT REFERENCES prescriptions(id),
      items_json TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      total_amount REAL NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (verification_status IN ('pending_verification','verified','rejected')),
      order_status TEXT NOT NULL DEFAULT 'requested' CHECK (order_status IN ('requested','verified','packed','out_for_delivery','delivered','cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      transaction_ref TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE,
      appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id),
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      amount REAL NOT NULL,
      platform_commission REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('upi','card','netbanking','pay_at_hospital','cash')),
      gateway_mode TEXT NOT NULL DEFAULT 'demo_test' CHECK (gateway_mode IN ('demo_test','razorpay_test','razorpay_live','offline')),
      gateway_order_id TEXT,
      gateway_payment_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      appointment_id TEXT REFERENCES appointments(id),
      amount REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('requested','processed','rejected')),
      processed_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT UNIQUE NOT NULL,
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      appointment_id TEXT REFERENCES appointments(id),
      patient_id TEXT NOT NULL REFERENCES patients(id),
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      subtotal REAL NOT NULL,
      platform_fee REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      issued_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      appointment_id TEXT UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
      patient_id TEXT NOT NULL REFERENCES patients(id),
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT,
      is_verified_consultation INTEGER NOT NULL DEFAULT 1,
      moderation_status TEXT NOT NULL DEFAULT 'published' CHECK (moderation_status IN ('published','flagged','hidden')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','web_push','email','sms','whatsapp')),
      delivery_mode TEXT NOT NULL DEFAULT 'live_in_app' CHECK (delivery_mode IN ('live_in_app','demo_adapter','live_provider')),
      is_read INTEGER NOT NULL DEFAULT 0,
      action_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      in_app_enabled INTEGER NOT NULL DEFAULT 1,
      web_push_enabled INTEGER NOT NULL DEFAULT 0,
      email_enabled INTEGER NOT NULL DEFAULT 1,
      sms_enabled INTEGER NOT NULL DEFAULT 0,
      whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('hospital','doctor')),
      billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly','yearly')),
      price_inr REAL NOT NULL,
      commission_percent REAL NOT NULL DEFAULT 5.0,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospital_subscriptions (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','trial','past_due','cancelled')),
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      renewal_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS commissions (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      commission_rate REAL NOT NULL,
      commission_amount REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      ticket_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id),
      actor_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS waiting_list (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      preferred_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','notified','booked','expired')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON appointments(doctor_id, slot_date);
    CREATE INDEX IF NOT EXISTS idx_appointments_hospital_date ON appointments(hospital_id, slot_date);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id, slot_date DESC);
    CREATE INDEX IF NOT EXISTS idx_queues_hospital_doctor_date ON patient_queues(hospital_id, doctor_id, queue_date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_medical_records_patient ON medical_records(patient_id, record_date DESC);
  `);

  runMigrations(db);
}
