import { getDb } from './schema.js';
import { hashPassword, newId } from '../lib/crypto.js';
import { RECEPTION_DEFAULT_PERMISSIONS } from '../lib/hospitalPermissions.js';
import { getLocalTodayDate, minutesToTime, timeToMinutes, toIsoLocal } from '../services/availability.js';

function addDays(baseDateStr: string, offset: number): string {
  const d = new Date(`${baseDateStr}T12:00:00+05:30`);
  d.setDate(d.getDate() + offset);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

export function seedIfEmpty(): { seeded: boolean } {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return { seeded: false };
  }

  const today = getLocalTodayDate();
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const fiveDaysAgo = addDays(today, -5);
  const tomorrow = addDays(today, 1);
  const dayPlus2 = addDays(today, 2);
  const dayPlus3 = addDays(today, 3);
  const dayPlus4 = addDays(today, 4);

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. ROLES & PERMISSIONS (4 unified primary roles)
    const roles = [
      { id: 'role-patient', code: 'patient', name: 'Patient', desc: 'Find doctors, book appointments, manage health records' },
      { id: 'role-doctor', code: 'doctor', name: 'Doctor', desc: 'Manage schedules, consultations, digital prescriptions' },
      { id: 'role-hospital', code: 'hospital', name: 'Hospital', desc: 'Unified hospital operations, appointments, queues, billing, staff and doctors' },
      { id: 'role-admin', code: 'super_admin', name: 'Super Admin', desc: 'Manage the complete RamReddy Caresync healthcare platform' },
    ];
    for (const r of roles) {
      db.prepare('INSERT INTO roles (id, code, name, description) VALUES (?, ?, ?, ?)').run(
        r.id,
        r.code,
        r.name,
        r.desc
      );
    }

    const perms = [
      ['perm-book', 'appointments.book', 'appointments', 'Book and reschedule appointments'],
      ['perm-rx-write', 'prescriptions.write', 'clinical', 'Create and amend digital prescriptions'],
      ['perm-queue', 'queues.manage', 'operations', 'Manage live patient queues and QR check-in'],
      ['perm-hosp-ops', 'hospital.manage', 'hospital', 'Manage hospital operations, branches, departments, billing and staff'],
      ['perm-platform', 'platform.admin', 'admin', 'Platform-wide governance, plans, verification and audits'],
    ];
    for (const [id, code, module, desc] of perms) {
      db.prepare('INSERT INTO permissions (id, code, module, description) VALUES (?, ?, ?, ?)').run(
        id,
        code,
        module,
        desc
      );
    }

    const rolePerms: Array<[string, string]> = [
      ['role-patient', 'perm-book'],
      ['role-doctor', 'perm-rx-write'],
      ['role-doctor', 'perm-queue'],
      ['role-hospital', 'perm-book'],
      ['role-hospital', 'perm-queue'],
      ['role-hospital', 'perm-hosp-ops'],
      ['role-admin', 'perm-platform'],
    ];
    for (const [roleId, permId] of rolePerms) {
      db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)').run(roleId, permId);
    }

    // 2. SPECIALIZATIONS (17)
    const specData = [
      { id: 'spec-01', name: 'General Medicine', slug: 'general-medicine', icon: 'stethoscope', bg: '#EFF6FF', accent: '#2563EB', desc: 'Primary adult care, fever, infections and chronic wellness' },
      { id: 'spec-02', name: 'Cardiology', slug: 'cardiology', icon: 'heart', bg: '#F3E8FF', accent: '#7C3AED', desc: 'Heart care, hypertension, ECG and preventive cardiac screening' },
      { id: 'spec-03', name: 'Dermatology', slug: 'dermatology', icon: 'sparkles', bg: '#FFF1E6', accent: '#EA580C', desc: 'Skin, hair, allergy and clinical dermatology treatments' },
      { id: 'spec-04', name: 'Orthopaedics', slug: 'orthopaedics', icon: 'bone', bg: '#ECFDF5', accent: '#16A34A', desc: 'Bone, joint, sports injury and spine specialist care' },
      { id: 'spec-05', name: 'Neurology', slug: 'neurology', icon: 'brain', bg: '#EFF6FF', accent: '#1D4ED8', desc: 'Migraine, stroke, nerve and brain disorder evaluations' },
      { id: 'spec-06', name: 'Paediatrics', slug: 'paediatrics', icon: 'baby', bg: '#ECFDF5', accent: '#059669', desc: 'Child growth, immunizations and paediatric illness care' },
      { id: 'spec-07', name: 'Gynaecology', slug: 'gynaecology', icon: 'flower', bg: '#F3E8FF', accent: '#9333EA', desc: 'Women health, prenatal care and gynaecological wellness' },
      { id: 'spec-08', name: 'ENT', slug: 'ent', icon: 'ear', bg: '#FFF1E6', accent: '#D97706', desc: 'Ear, nose, throat, sinus and hearing diagnostics' },
      { id: 'spec-09', name: 'Ophthalmology', slug: 'ophthalmology', icon: 'eye', bg: '#EFF6FF', accent: '#0284C7', desc: 'Comprehensive eye exams, vision and retina care' },
      { id: 'spec-10', name: 'Dentistry', slug: 'dentistry', icon: 'smile', bg: '#ECFDF5', accent: '#0D9488', desc: 'Preventive dental care, root canal and oral hygiene' },
      { id: 'spec-11', name: 'Gastroenterology', slug: 'gastroenterology', icon: 'activity', bg: '#F3E8FF', accent: '#6D28D9', desc: 'Digestive, liver and gastrointestinal care' },
      { id: 'spec-12', name: 'Urology', slug: 'urology', icon: 'droplets', bg: '#EFF6FF', accent: '#2563EB', desc: 'Kidney stone, urinary tract and urology consultations' },
      { id: 'spec-13', name: 'Pulmonology', slug: 'pulmonology', icon: 'wind', bg: '#EFF6FF', accent: '#0369A1', desc: 'Asthma, breathing, lung and sleep respiratory care' },
      { id: 'spec-14', name: 'Psychiatry', slug: 'psychiatry', icon: 'heart-handshake', bg: '#F3E8FF', accent: '#7C3AED', desc: 'Mental wellbeing, anxiety, sleep and stress support' },
      { id: 'spec-15', name: 'Endocrinology', slug: 'endocrinology', icon: 'flame', bg: '#FFF1E6', accent: '#EA580C', desc: 'Diabetes, thyroid and hormonal balance management' },
      { id: 'spec-16', name: 'Nephrology', slug: 'nephrology', icon: 'shield-plus', bg: '#ECFDF5', accent: '#16A34A', desc: 'Kidney health, renal care and blood pressure balance' },
      { id: 'spec-17', name: 'Physiotherapy', slug: 'physiotherapy', icon: 'accessibility', bg: '#FFF1E6', accent: '#D97706', desc: 'Rehabilitation, posture therapy and mobility recovery' },
    ];

    specData.forEach((s, idx) => {
      db.prepare(
        `INSERT INTO specializations (id, name, slug, description, icon_key, pastel_bg, accent_color, is_active, display_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(s.id, s.name, s.slug, s.desc, s.icon, s.bg, s.accent, idx + 1);
    });

    // SYMPTOMS & MAPPINGS
    const symptomsData = [
      { id: 'sym-01', name: 'Fever & Body Ache', cat: 'General', urgent: 0, guide: null, specs: ['spec-01', 'spec-06'] },
      { id: 'sym-02', name: 'Severe Chest Pain', cat: 'Cardiac', urgent: 1, guide: 'Urgent Warning: Severe chest pain can be a medical emergency. Call 108 / 112 or visit the nearest emergency department immediately.', specs: ['spec-02'] },
      { id: 'sym-03', name: 'Shortness of Breath', cat: 'Respiratory', urgent: 1, guide: 'Urgent Warning: Sudden breathing difficulty requires immediate emergency attention. Call 108 or go to an ER immediately.', specs: ['spec-13', 'spec-02'] },
      { id: 'sym-04', name: 'Skin Rash or Acne', cat: 'Skin', urgent: 0, guide: null, specs: ['spec-03'] },
      { id: 'sym-05', name: 'Knee or Joint Pain', cat: 'Musculoskeletal', urgent: 0, guide: null, specs: ['spec-04', 'spec-17'] },
      { id: 'sym-06', name: 'Migraine & Frequent Headache', cat: 'Neurological', urgent: 0, guide: null, specs: ['spec-05', 'spec-01'] },
      { id: 'sym-07', name: 'Child Fever or Cough', cat: 'Paediatrics', urgent: 0, guide: null, specs: ['spec-06'] },
      { id: 'sym-08', name: 'Sore Throat & Ear Pain', cat: 'ENT', urgent: 0, guide: null, specs: ['spec-08'] },
      { id: 'sym-09', name: 'Blurred Vision or Eye Strain', cat: 'Eye', urgent: 0, guide: null, specs: ['spec-09'] },
      { id: 'sym-10', name: 'Toothache & Gum Sensitivity', cat: 'Dental', urgent: 0, guide: null, specs: ['spec-10'] },
      { id: 'sym-11', name: 'Acidity & Stomach Pain', cat: 'Digestive', urgent: 0, guide: null, specs: ['spec-11'] },
      { id: 'sym-12', name: 'Thyroid or Blood Sugar Fluctuation', cat: 'Metabolic', urgent: 0, guide: null, specs: ['spec-15'] },
      { id: 'sym-13', name: 'Anxiety & Sleep Disturbance', cat: 'Mental Health', urgent: 0, guide: null, specs: ['spec-14'] },
    ];
    for (const sym of symptomsData) {
      db.prepare(
        `INSERT INTO symptoms (id, name, category, is_urgent, emergency_guidance) VALUES (?, ?, ?, ?, ?)`
      ).run(sym.id, sym.name, sym.cat, sym.urgent, sym.guide);
      for (const spId of sym.specs) {
        db.prepare(
          `INSERT INTO symptom_specialization_mappings (symptom_id, specialization_id, relevance_weight) VALUES (?, ?, 1)`
        ).run(sym.id, spId);
      }
    }

    // 3. DEMO ADMIN & STAFF USERS (Super Admin, Unified Hospital Owner + Restricted Reception Staff)
    const superAdminId = 'user-super-admin';
    const hospAdmin1Id = 'user-hosp-admin-1';
    const reception1Id = 'user-reception-1';

    db.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, preferred_language, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, 'super_admin', 'en', 1, 1)`
    ).run(superAdminId, 'admin@caresync.demo', '+919000000001', hashPassword('Admin@123'), 'Vikramaditya Rao');

    db.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, preferred_language, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, 'hospital', 'en', 1, 1)`
    ).run(hospAdmin1Id, 'hospital@caresync.demo', '+919000000002', hashPassword('Hospital@123'), 'Ramesh Naidu');

    db.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, preferred_language, is_active, is_demo)
       VALUES (?, ?, ?, ?, ?, 'hospital', 'en', 1, 1)`
    ).run(reception1Id, 'reception@caresync.demo', '+919000000003', hashPassword('Reception@123'), 'Kavya Sharma');

    // 4. HOSPITALS (6 across requested cities) + BRANCHES + DEPARTMENTS
    const hospitalsData = [
      {
        id: 'hosp-01',
        adminId: hospAdmin1Id,
        name: 'Reddy Care Super Specialty Hospital',
        slug: 'reddy-care-hyderabad',
        tagline: 'Flagship Multi-Specialty & Cardiac Centre (Demo)',
        cover: '/assets/images/hospitals/hosp-01.svg',
        phone: '+91 40 2345 6700',
        emergency: '108 / +91 40 2345 6799',
        email: 'hyderabad@reddycare.demo',
        address: 'Road No. 12, Banjara Hills',
        area: 'Banjara Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500034',
        lat: 17.4156,
        lng: 78.4347,
        rating: 4.9,
        reviews: 428,
      },
      {
        id: 'hosp-02',
        adminId: null,
        name: 'Reddy Coastal Heart & Multi-Care',
        slug: 'reddy-coastal-visakhapatnam',
        tagline: 'Advanced Coastal Care & Diagnostics (Demo)',
        cover: '/assets/images/hospitals/hosp-02.svg',
        phone: '+91 891 255 8800',
        emergency: '108 / +91 891 255 8899',
        email: 'vizag@reddycare.demo',
        address: 'VIP Road, Siripuram',
        area: 'Siripuram',
        city: 'Visakhapatnam',
        state: 'Andhra Pradesh',
        pincode: '530003',
        lat: 17.7215,
        lng: 83.3149,
        rating: 4.8,
        reviews: 312,
      },
      {
        id: 'hosp-03',
        adminId: null,
        name: 'RamReddy Caresync City Hospital',
        slug: 'caresync-reddy-vijayawada',
        tagline: '24x7 Trauma, Ortho & Family Care (Demo)',
        cover: '/assets/images/hospitals/hosp-03.svg',
        phone: '+91 866 247 4400',
        emergency: '108 / +91 866 247 4499',
        email: 'vijayawada@reddycare.demo',
        address: 'MG Road, Benz Circle',
        area: 'Benz Circle',
        city: 'Vijayawada',
        state: 'Andhra Pradesh',
        pincode: '520010',
        lat: 16.4997,
        lng: 80.6561,
        rating: 4.8,
        reviews: 274,
      },
      {
        id: 'hosp-04',
        adminId: null,
        name: 'Reddy Lifeline Medical Centre',
        slug: 'reddy-lifeline-guntur',
        tagline: 'Neuro, Women & Child Care Centre (Demo)',
        cover: '/assets/images/hospitals/hosp-04.svg',
        phone: '+91 863 223 1100',
        emergency: '108 / +91 863 223 1199',
        email: 'guntur@reddycare.demo',
        address: '4th Lane, Arundelpet',
        area: 'Arundelpet',
        city: 'Guntur',
        state: 'Andhra Pradesh',
        pincode: '522002',
        lat: 16.3067,
        lng: 80.4365,
        rating: 4.7,
        reviews: 196,
      },
      {
        id: 'hosp-05',
        adminId: null,
        name: 'RamReddy Caresync North Andhra Hospital',
        slug: 'caresync-vizianagaram',
        tagline: 'Community Multi-Specialty Care (Demo)',
        cover: '/assets/images/hospitals/hosp-05.svg',
        phone: '+91 8922 27 3300',
        emergency: '108 / +91 8922 27 3399',
        email: 'vizianagaram@reddycare.demo',
        address: 'Cantonment Main Road',
        area: 'Cantonment',
        city: 'Vizianagaram',
        state: 'Andhra Pradesh',
        pincode: '535003',
        lat: 18.1067,
        lng: 83.3956,
        rating: 4.7,
        reviews: 148,
      },
      {
        id: 'hosp-06',
        adminId: null,
        name: 'Reddy Godavari Care Hospital',
        slug: 'reddy-godavari-rajahmundry',
        tagline: 'Trusted Family & Surgical Care (Demo)',
        cover: '/assets/images/hospitals/hosp-06.svg',
        phone: '+91 883 244 5500',
        emergency: '108 / +91 883 244 5599',
        email: 'rajahmundry@reddycare.demo',
        address: 'Danavaipeta Main Road',
        area: 'Danavaipeta',
        city: 'Rajahmundry',
        state: 'Andhra Pradesh',
        pincode: '533103',
        lat: 17.0005,
        lng: 81.8040,
        rating: 4.8,
        reviews: 182,
      },
    ];

    const workingHours = JSON.stringify({
      mon_sat: '08:00 AM - 09:00 PM',
      sunday: '09:00 AM - 02:00 PM',
      emergency: '24x7 Open',
    });

    for (const h of hospitalsData) {
      db.prepare(
        `INSERT INTO hospitals (
          id, admin_user_id, name, slug, tagline, logo_url, cover_image_url, phone, emergency_phone,
          email, address, area, city, state, pincode, latitude, longitude, rating, review_count,
          working_hours_json, holidays_json, verification_status, is_emergency_available, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'approved', 1, 1)`
      ).run(
        h.id,
        h.adminId,
        h.name,
        h.slug,
        h.tagline,
        '/assets/icons/caresync-icon.png',
        h.cover,
        h.phone,
        h.emergency,
        h.email,
        h.address,
        h.area,
        h.city,
        h.state,
        h.pincode,
        h.lat,
        h.lng,
        h.rating,
        h.reviews,
        workingHours
      );

      // Main branch + secondary branch for larger cities
      db.prepare(
        `INSERT INTO hospital_branches (id, hospital_id, name, address, area, city, state, pincode, phone, latitude, longitude, is_main_branch, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`
      ).run(
        `branch-${h.id}-main`,
        h.id,
        `${h.area} Main Campus`,
        h.address,
        h.area,
        h.city,
        h.state,
        h.pincode,
        h.phone,
        h.lat,
        h.lng
      );

      if (h.id === 'hosp-01') {
        db.prepare(
          `INSERT INTO hospital_branches (id, hospital_id, name, address, area, city, state, pincode, phone, latitude, longitude, is_main_branch, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
        ).run(
          'branch-hosp-01-gachibowli',
          'hosp-01',
          'Gachibowli Financial District Wing',
          'ISB Road, Gachibowli',
          'Gachibowli',
          'Hyderabad',
          'Telangana',
          '500032',
          '+91 40 2345 6800',
          17.4401,
          78.3489
        );
      } else if (h.id === 'hosp-02') {
        db.prepare(
          `INSERT INTO hospital_branches (id, hospital_id, name, address, area, city, state, pincode, phone, latitude, longitude, is_main_branch, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`
        ).run(
          'branch-hosp-02-mvp',
          'hosp-02',
          'MVP Colony Outpatient Clinic',
          'Sector 4, MVP Colony',
          'MVP Colony',
          'Visakhapatnam',
          'Andhra Pradesh',
          '530017',
          '+91 891 255 8850',
          17.7413,
          83.3347
        );
      }
    }

    // Link Hospital Owner & Restricted Reception Staff to hosp-01
    db.prepare(
      `INSERT INTO hospital_staff (id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active)
       VALUES (?, 'hosp-01', 'branch-hosp-01-main', ?, 'hospital_owner', '["*"]', 1)`
    ).run(newId(), hospAdmin1Id);

    db.prepare(
      `INSERT INTO hospital_staff (id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active)
       VALUES (?, 'hosp-01', 'branch-hosp-01-main', ?, 'receptionist', ?, 1)`
    ).run(newId(), reception1Id, JSON.stringify(RECEPTION_DEFAULT_PERMISSIONS));

    for (const h of hospitalsData) {
      db.prepare(
        `INSERT OR IGNORE INTO hospital_settings (hospital_id, settings_json) VALUES (?, ?)`
      ).run(
        h.id,
        JSON.stringify({
          defaultSlotDurationMinutes: 15,
          autoConfirmBookings: true,
          defaultWalkInPayment: 'cash',
          estimatedConsultationMinutes: 12,
          smsRemindersEnabled: true,
          whatsappRemindersEnabled: false,
          cancellationNoticeHours: 2,
        })
      );
    }

    // Departments across hospitals
    for (const h of hospitalsData) {
      for (const sp of specData.slice(0, 10)) {
        db.prepare(
          `INSERT INTO departments (id, hospital_id, specialization_id, name, floor, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`
        ).run(`dept-${h.id}-${sp.id}`, h.id, sp.id, `${sp.name} Department`, 'Floor 2');
      }
    }

    // 5. DOCTORS (20 unique fictional doctors with unique portraits)
    const doctorsList = [
      { id: 'doc-01', email: 'doctor@caresync.demo', name: 'Dr. Arjun Kumar', spec: 'spec-02', reg: 'TSMC-48219', exp: 14, qual: 'MBBS, MD (General Medicine), DM (Cardiology)', gender: 'Male', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-01.jpg', hosp1: 'hosp-01', hosp2: 'hosp-03', fee1: 800, fee2: 700, rating: 4.9, reviews: 184, dur: 15 },
      { id: 'doc-02', email: 'dr.meera.nair@caresync.demo', name: 'Dr. Meera Nair', spec: 'spec-06', reg: 'TSMC-51902', exp: 11, qual: 'MBBS, MD (Paediatrics), IAP Fellowship', gender: 'Female', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-02.jpg', hosp1: 'hosp-01', hosp2: null, fee1: 650, fee2: null, rating: 4.9, reviews: 142, dur: 15 },
      { id: 'doc-03', email: 'dr.raghav.reddy@caresync.demo', name: 'Dr. Raghavendra Reddy', spec: 'spec-04', reg: 'APMC-33910', exp: 18, qual: 'MBBS, MS (Orthopaedics), MCh Ortho', gender: 'Male', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-03.jpg', hosp1: 'hosp-01', hosp2: 'hosp-04', fee1: 900, fee2: 750, rating: 4.8, reviews: 165, dur: 20 },
      { id: 'doc-04', email: 'dr.divya.kapoor@caresync.demo', name: 'Dr. Divya Kapoor', spec: 'spec-03', reg: 'TSMC-62104', exp: 8, qual: 'MBBS, MD (Dermatology & Venereology)', gender: 'Female', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-04.jpg', hosp1: 'hosp-01', hosp2: null, fee1: 600, fee2: null, rating: 4.8, reviews: 118, dur: 15 },
      { id: 'doc-05', email: 'dr.karthik.varma@caresync.demo', name: 'Dr. Karthik Varma', spec: 'spec-05', reg: 'APMC-49821', exp: 10, qual: 'MBBS, MD, DM (Neurology)', gender: 'Male', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-05.jpg', hosp1: 'hosp-02', hosp2: 'hosp-05', fee1: 850, fee2: 700, rating: 4.9, reviews: 129, dur: 20 },
      { id: 'doc-06', email: 'dr.lakshmi.devi@caresync.demo', name: 'Dr. Lakshmi Devi Prasad', spec: 'spec-07', reg: 'APMC-41205', exp: 15, qual: 'MBBS, MS (OBG), DGO', gender: 'Female', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-06.jpg', hosp1: 'hosp-01', hosp2: null, fee1: 750, fee2: null, rating: 4.9, reviews: 210, dur: 15 },
      { id: 'doc-07', email: 'dr.sanjay.menon@caresync.demo', name: 'Dr. Sanjay Menon', spec: 'spec-01', reg: 'TSMC-55301', exp: 12, qual: 'MBBS, MD (Internal Medicine)', gender: 'Male', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-07.jpg', hosp1: 'hosp-01', hosp2: 'hosp-02', fee1: 500, fee2: 500, rating: 4.7, reviews: 190, dur: 15 },
      { id: 'doc-08', email: 'dr.prakash.rao@caresync.demo', name: 'Dr. Prakash Rao K', spec: 'spec-09', reg: 'APMC-44180', exp: 13, qual: 'MBBS, MS (Ophthalmology), FICO', gender: 'Male', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-08.jpg', hosp1: 'hosp-02', hosp2: null, fee1: 550, fee2: null, rating: 4.8, reviews: 98, dur: 15 },
      { id: 'doc-09', email: 'dr.anitha.joshi@caresync.demo', name: 'Dr. Anitha Joshi', spec: 'spec-10', reg: 'TSDC-29041', exp: 7, qual: 'BDS, MDS (Endodontics)', gender: 'Female', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-09.jpg', hosp1: 'hosp-03', hosp2: null, fee1: 450, fee2: null, rating: 4.8, reviews: 87, dur: 20 },
      { id: 'doc-10', email: 'dr.venkatesh.iyer@caresync.demo', name: 'Dr. Venkatesh Iyer', spec: 'spec-11', reg: 'APMC-30291', exp: 21, qual: 'MBBS, MD, DM (Gastroenterology)', gender: 'Male', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-10.jpg', hosp1: 'hosp-01', hosp2: 'hosp-06', fee1: 950, fee2: 800, rating: 4.9, reviews: 176, dur: 20 },
      { id: 'doc-11', email: 'dr.harish.babu@caresync.demo', name: 'Dr. Harish Babu N', spec: 'spec-13', reg: 'APMC-50412', exp: 11, qual: 'MBBS, MD (Pulmonary Medicine)', gender: 'Male', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-11.svg', hosp1: 'hosp-02', hosp2: null, fee1: 650, fee2: null, rating: 4.8, reviews: 112, dur: 15 },
      { id: 'doc-12', email: 'dr.swathi.choudhary@caresync.demo', name: 'Dr. Swathi Choudhary', spec: 'spec-08', reg: 'TSMC-57812', exp: 9, qual: 'MBBS, MS (ENT & Head-Neck)', gender: 'Female', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-12.svg', hosp1: 'hosp-03', hosp2: null, fee1: 550, fee2: null, rating: 4.7, reviews: 94, dur: 15 },
      { id: 'doc-13', email: 'dr.mahesh.gupta@caresync.demo', name: 'Dr. Mahesh Gupta', spec: 'spec-15', reg: 'APMC-46720', exp: 14, qual: 'MBBS, MD, DM (Endocrinology)', gender: 'Male', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-13.svg', hosp1: 'hosp-04', hosp2: null, fee1: 700, fee2: null, rating: 4.8, reviews: 134, dur: 15 },
      { id: 'doc-14', email: 'dr.padma.sri@caresync.demo', name: 'Dr. Padma Sri R', spec: 'spec-14', reg: 'APMC-53109', exp: 10, qual: 'MBBS, MD (Psychiatry)', gender: 'Female', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-14.svg', hosp1: 'hosp-01', hosp2: null, fee1: 800, fee2: null, rating: 4.9, reviews: 105, dur: 30 },
      { id: 'doc-15', email: 'dr.naveen.k@caresync.demo', name: 'Dr. Naveen Kumar P', spec: 'spec-12', reg: 'APMC-48914', exp: 12, qual: 'MBBS, MS, MCh (Urology)', gender: 'Male', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-15.svg', hosp1: 'hosp-05', hosp2: null, fee1: 700, fee2: null, rating: 4.7, reviews: 76, dur: 15 },
      { id: 'doc-16', email: 'dr.revathi.m@caresync.demo', name: 'Dr. Revathi Mohan', spec: 'spec-16', reg: 'APMC-51284', exp: 11, qual: 'MBBS, MD, DM (Nephrology)', gender: 'Female', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-16.svg', hosp1: 'hosp-06', hosp2: null, fee1: 750, fee2: null, rating: 4.8, reviews: 88, dur: 15 },
      { id: 'doc-17', email: 'dr.siddharth.v@caresync.demo', name: 'Dr. Siddharth Vyas', spec: 'spec-17', reg: 'IAP-39021', exp: 8, qual: 'BPT, MPT (Musculoskeletal & Sports)', gender: 'Male', langs: ['English', 'Hindi', 'Telugu'], portrait: '/assets/images/doctors/doc-17.svg', hosp1: 'hosp-03', hosp2: null, fee1: 450, fee2: null, rating: 4.8, reviews: 91, dur: 30 },
      { id: 'doc-18', email: 'dr.vasundhara.b@caresync.demo', name: 'Dr. Vasundhara Bhaskar', spec: 'spec-02', reg: 'APMC-38411', exp: 16, qual: 'MBBS, MD, DM (Interventional Cardiology)', gender: 'Female', langs: ['English', 'Telugu'], portrait: '/assets/images/doctors/doc-18.svg', hosp1: 'hosp-02', hosp2: null, fee1: 900, fee2: null, rating: 4.9, reviews: 162, dur: 15 },
      { id: 'doc-19', email: 'dr.rohit.sharma@caresync.demo', name: 'Dr. Rohit Sharma', spec: 'spec-03', reg: 'TSMC-63410', exp: 6, qual: 'MBBS, MD (Dermatology)', gender: 'Male', langs: ['English', 'Hindi'], portrait: '/assets/images/doctors/doc-19.svg', hosp1: 'hosp-04', hosp2: null, fee1: 550, fee2: null, rating: 4.7, reviews: 69, dur: 15 },
      { id: 'doc-20', email: 'dr.kalyani.desai@caresync.demo', name: 'Dr. Kalyani Desai', spec: 'spec-04', reg: 'APMC-54920', exp: 9, qual: 'MBBS, MS (Orthopaedics)', gender: 'Female', langs: ['English', 'Telugu', 'Hindi'], portrait: '/assets/images/doctors/doc-20.svg', hosp1: 'hosp-06', hosp2: null, fee1: 650, fee2: null, rating: 4.8, reviews: 84, dur: 15 },
    ];

    const docUserPwd = hashPassword('Doctor@123');
    for (const d of doctorsList) {
      const uid = `user-${d.id}`;
      db.prepare(
        `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, avatar_url, preferred_language, is_active, is_demo)
         VALUES (?, ?, ?, ?, ?, 'doctor', ?, 'en', 1, 1)`
      ).run(uid, d.email, `+9198480${d.id.slice(-2)}100`, docUserPwd, d.name, d.portrait);

      db.prepare(
        `INSERT INTO doctors (
          id, user_id, specialization_id, registration_number, bio, experience_years,
          qualifications_summary, gender, languages_json, services_json, portrait_url,
          rating, review_count, success_rate, awards_count, is_verified, online_consultation_enabled, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 96, ?, 1, 1, 1)`
      ).run(
        d.id,
        uid,
        d.spec,
        d.reg,
        `${d.name} is a highly trusted specialist with ${d.exp}+ years of clinical experience in patient-centered diagnosis, preventive care, and evidence-based treatment across Reddy Hospital Management clinics.`,
        d.exp,
        d.qual,
        d.gender,
        JSON.stringify(d.langs),
        JSON.stringify(['Outpatient Consultation', 'Preventive Health Screening', 'Follow-up Care', 'Video Teleconsultation']),
        d.portrait,
        d.rating,
        d.reviews,
        Math.max(3, Math.floor(d.exp / 2))
      );

      db.prepare(
        `INSERT INTO doctor_qualifications (id, doctor_id, degree, institution, year_completed)
         VALUES (?, ?, ?, 'Osmania / Andhra Medical College (Demo)', ?)`
      ).run(newId(), d.id, d.qual, 2026 - d.exp);

      db.prepare(
        `INSERT INTO doctor_verifications (id, doctor_id, registration_number, status, reviewed_by, reviewed_at, notes)
         VALUES (?, ?, ?, 'verified', ?, datetime('now'), 'Verified against Medical Council demo registry')`
      ).run(newId(), d.id, d.reg, superAdminId);

      // Primary hospital affiliation
      const aff1Id = `aff-${d.id}-${d.hosp1}`;
      db.prepare(
        `INSERT INTO doctor_hospital_affiliations (
          id, doctor_id, hospital_id, branch_id, department_id, consultation_fee, online_fee,
          slot_duration_minutes, travel_buffer_minutes, doctor_can_edit_fee, is_primary, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 30, 1, 1, 1)`
      ).run(
        aff1Id,
        d.id,
        d.hosp1,
        `branch-${d.hosp1}-main`,
        null,
        d.fee1,
        Math.max(350, d.fee1 - 150),
        d.dur
      );

      // Weekly schedule at Hospital 1 (Mon-Sat 09:00-13:00 and 16:00-20:00, Sun 09:30-12:30)
      for (let dow = 1; dow <= 6; dow++) {
        db.prepare(
          `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, consultation_mode, is_active)
           VALUES (?, ?, ?, ?, ?, '09:00', '13:00', NULL, NULL, 'both', 1)`
        ).run(newId(), aff1Id, d.id, d.hosp1, dow);

        // If doctor has a second hospital, put evening slots on Tue/Thu/Sat at Hospital 2, otherwise at Hospital 1
        if (!d.hosp2 || dow % 2 === 1) {
          db.prepare(
            `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, consultation_mode, is_active)
             VALUES (?, ?, ?, ?, ?, '15:00', '20:00', '17:30', '18:00', 'both', 1)`
          ).run(newId(), aff1Id, d.id, d.hosp1, dow);
        }
      }
      // Sunday morning clinic
      db.prepare(
        `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, consultation_mode, is_active)
         VALUES (?, ?, ?, ?, 0, '09:30', '12:30', NULL, NULL, 'both', 1)`
      ).run(newId(), aff1Id, d.id, d.hosp1);

      if (d.hosp2 && d.fee2) {
        const aff2Id = `aff-${d.id}-${d.hosp2}`;
        db.prepare(
          `INSERT INTO doctor_hospital_affiliations (
            id, doctor_id, hospital_id, branch_id, consultation_fee, online_fee,
            slot_duration_minutes, travel_buffer_minutes, doctor_can_edit_fee, is_primary, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 30, 0, 0, 1)`
        ).run(aff2Id, d.id, d.hosp2, `branch-${d.hosp2}-main`, d.fee2, d.fee2 - 100, d.dur);

        for (const dow of [2, 4, 6]) {
          db.prepare(
            `INSERT INTO doctor_schedules (id, affiliation_id, doctor_id, hospital_id, day_of_week, start_time, end_time, break_start, break_end, consultation_mode, is_active)
             VALUES (?, ?, ?, ?, ?, '15:00', '19:30', NULL, NULL, 'both', 1)`
          ).run(newId(), aff2Id, d.id, d.hosp2, dow);
        }
      }
    }

    // 6. PATIENTS (30 fictional patients — first is Ananya Reddy demo user)
    const patientNames = [
      ['Ananya Reddy', 'patient@caresync.demo', 'Female', 'O+', 'Hyderabad', 'Banjara Hills', '1994-06-18'],
      ['Srinivasulu Naidu', 'srinivas.naidu@caresync.demo', 'Male', 'B+', 'Hyderabad', 'Jubilee Hills', '1982-03-11'],
      ['Pranavi Chowdary', 'pranavi.c@caresync.demo', 'Female', 'A+', 'Visakhapatnam', 'Siripuram', '1991-09-25'],
      ['Kiran Kumar V', 'kiran.v@caresync.demo', 'Male', 'AB+', 'Vijayawada', 'Benz Circle', '1987-12-04'],
      ['Sravani Goud', 'sravani.g@caresync.demo', 'Female', 'O-', 'Hyderabad', 'Madhapur', '1996-02-14'],
      ['Venkata Subba Rao', 'subbarao.v@caresync.demo', 'Male', 'A+', 'Guntur', 'Arundelpet', '1968-08-19'],
      ['Niharika Sharma', 'niharika.s@caresync.demo', 'Female', 'B+', 'Hyderabad', 'Kondapur', '1993-04-30'],
      ['Aditya Vardhan', 'aditya.v@caresync.demo', 'Male', 'O+', 'Visakhapatnam', 'MVP Colony', '1990-07-09'],
      ['Bhavani Prasad', 'bhavani.p@caresync.demo', 'Female', 'A-', 'Rajahmundry', 'Danavaipeta', '1979-11-22'],
      ['Tejaswi Raju', 'tejaswi.r@caresync.demo', 'Female', 'B-', 'Vizianagaram', 'Cantonment', '1995-01-17'],
      ['Manohar Shetty', 'manohar.s@caresync.demo', 'Male', 'O+', 'Hyderabad', 'Gachibowli', '1984-05-05'],
      ['Deepika Padmanabhan', 'deepika.p@caresync.demo', 'Female', 'AB-', 'Vijayawada', 'Patamata', '1989-10-12'],
      ['Chaitanya Krishna', 'chaitanya.k@caresync.demo', 'Male', 'B+', 'Guntur', 'Brodipet', '1992-03-27'],
      ['Harika Devi', 'harika.d@caresync.demo', 'Female', 'A+', 'Visakhapatnam', 'Seethammadhara', '1998-06-08'],
      ['Rajeshwar Rao', 'rajeshwar.r@caresync.demo', 'Male', 'O+', 'Hyderabad', 'Somajiguda', '1975-09-15'],
      ['Keerthi Reddy', 'keerthi.r@caresync.demo', 'Female', 'B+', 'Hyderabad', 'Kukatpally', '1997-04-03'],
      ['Suresh Babu M', 'suresh.m@caresync.demo', 'Male', 'A+', 'Rajahmundry', 'Morampudi', '1980-11-19'],
      ['Anusha Verma', 'anusha.v@caresync.demo', 'Female', 'O+', 'Visakhapatnam', 'Dwaraka Nagar', '1993-08-26'],
      ['Vamsi Krishna', 'vamsi.k@caresync.demo', 'Male', 'AB+', 'Vijayawada', 'Auto Nagar', '1988-02-07'],
      ['Sowmya Lakshmi', 'sowmya.l@caresync.demo', 'Female', 'B+', 'Guntur', 'Lakshmipuram', '1991-12-29'],
      ['Pavan Kalyan T', 'pavan.t@caresync.demo', 'Male', 'O-', 'Vizianagaram', 'Dasannapeta', '1986-07-14'],
      ['Madhuri N', 'madhuri.n@caresync.demo', 'Female', 'A+', 'Hyderabad', 'Begumpet', '1983-05-21'],
      ['Ramesh Chandra', 'ramesh.c@caresync.demo', 'Male', 'B+', 'Hyderabad', 'Ameerpet', '1972-10-02'],
      ['Sindhuja Rao', 'sindhuja.r@caresync.demo', 'Female', 'O+', 'Visakhapatnam', 'Gajuwaka', '1996-09-11'],
      ['Nikhil Teja', 'nikhil.t@caresync.demo', 'Male', 'A-', 'Vijayawada', 'Moghalrajpuram', '1994-01-23'],
      ['Lavanya K', 'lavanya.k@caresync.demo', 'Female', 'B+', 'Rajahmundry', 'Tilak Road', '1990-04-16'],
      ['Gopi Chand', 'gopi.c@caresync.demo', 'Male', 'O+', 'Guntur', 'Pattabhipuram', '1977-06-30'],
      ['Pooja Nair', 'pooja.n@caresync.demo', 'Female', 'AB+', 'Hyderabad', 'Secunderabad', '1995-11-08'],
      ['Tarun Kumar', 'tarun.k@caresync.demo', 'Male', 'B-', 'Visakhapatnam', 'Madhurawada', '1989-03-19'],
      ['Swarna Latha', 'swarna.l@caresync.demo', 'Female', 'A+', 'Vizianagaram', 'Phool Bagh', '1970-08-04'],
    ];

    const patPwd = hashPassword('Patient@123');
    const patientIds: string[] = [];

    patientNames.forEach(([fullName, email, gender, blood, city, area, dob], idx) => {
      const uid = `user-pat-${String(idx + 1).padStart(2, '0')}`;
      const pid = `pat-${String(idx + 1).padStart(2, '0')}`;
      patientIds.push(pid);
      db.prepare(
        `INSERT INTO users (id, email, phone, password_hash, full_name, role_code, preferred_language, is_active, is_demo)
         VALUES (?, ?, ?, ?, ?, 'patient', 'en', 1, 1)`
      ).run(uid, email, `+9198660${String(idx + 10).padStart(5, '0')}`, patPwd, fullName);

      db.prepare(
        `INSERT INTO patients (
          id, user_id, patient_code, date_of_birth, gender, blood_group, address, area, city, state, pincode,
          emergency_contact_name, emergency_contact_phone, allergies, chronic_conditions, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '500034', 'Raghav Reddy (Demo)', '+919849011223', ?, ?, 1)`
      ).run(
        pid,
        uid,
        `CS-PAT-${1001 + idx}`,
        dob,
        gender,
        blood,
        `Flat 302, Care Avenue, ${area}`,
        area,
        city,
        city === 'Hyderabad' ? 'Telangana' : 'Andhra Pradesh',
        idx === 0 ? 'Penicillin (mild rash)' : 'None reported',
        idx === 0 ? 'Seasonal allergic rhinitis' : 'None'
      );
      db.prepare('INSERT INTO notification_preferences (user_id) VALUES (?)').run(uid);
    });

    // Family members for Demo Patient (Ananya Reddy = pat-01)
    db.prepare(
      `INSERT INTO family_members (id, patient_id, full_name, relationship, date_of_birth, gender, blood_group, phone, medical_notes)
       VALUES ('fam-01', 'pat-01', 'Sudhakar Reddy', 'Father', '1963-04-12', 'Male', 'O+', '+919849022334', 'Mild hypertension; regular cardiac checkup')`
    ).run();
    db.prepare(
      `INSERT INTO family_members (id, patient_id, full_name, relationship, date_of_birth, gender, blood_group, phone, medical_notes)
       VALUES ('fam-02', 'pat-01', 'Aarav Reddy', 'Son', '2019-10-05', 'Male', 'O+', '+919866000010', 'Up to date on paediatric immunizations')`
    ).run();

    // 7. SEED 64 REALISTIC APPOINTMENTS ACROSS PAST, TODAY, AND UPCOMING DATES
    const seedTimes = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '15:00', '15:30', '16:00', '16:30', '17:00'];
    const usedDoctorSlots = new Set<string>();
    const createdAppointments: Array<{
      id: string;
      code: string;
      patientId: string;
      doctorId: string;
      hospitalId: string;
      slotDate: string;
      startTime: string;
      status: string;
      fee: number;
    }> = [];

    // Ensure Ananya Reddy (pat-01) and Dr. Arjun Kumar (doc-01) at hosp-01 have rich interconnected appointments
    const curatedAppointments = [
      { pat: 'pat-01', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '11:30', status: 'confirmed', type: 'in_person', reason: 'Annual preventive cardiac evaluation & ECG' },
      { pat: 'pat-01', fam: 'fam-01', doc: 'doc-01', hosp: 'hosp-01', date: tomorrow, time: '10:00', status: 'confirmed', type: 'in_person', reason: 'Blood pressure & lipid profile review for Father' },
      { pat: 'pat-01', fam: 'fam-02', doc: 'doc-02', hosp: 'hosp-01', date: dayPlus2, time: '10:30', status: 'confirmed', type: 'online', reason: 'Seasonal cough and paediatric wellness check' },
      { pat: 'pat-01', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: fiveDaysAgo, time: '10:00', status: 'completed', type: 'in_person', reason: 'Mild palpitations & routine lipid screening' },
      { pat: 'pat-01', fam: null, doc: 'doc-04', hosp: 'hosp-01', date: twoDaysAgo, time: '16:00', status: 'completed', type: 'online', reason: 'Dry skin rash consultation' },
      { pat: 'pat-01', fam: null, doc: 'doc-07', hosp: 'hosp-01', date: yesterday, time: '09:30', status: 'cancelled', type: 'in_person', reason: 'General checkup (rescheduled by patient)' },
      // Today's live queue for Dr. Arjun Kumar (doc-01) at hosp-01
      { pat: 'pat-02', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '09:00', status: 'completed', type: 'in_person', reason: 'Post-angioplasty follow-up' },
      { pat: 'pat-05', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '09:30', status: 'in_consultation', type: 'in_person', reason: 'Hypertension medication review' },
      { pat: 'pat-07', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '10:00', status: 'waiting', type: 'in_person', reason: 'Chest tightness on exertion' },
      { pat: 'pat-11', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '10:30', status: 'checked_in', type: 'in_person', reason: 'ECG & cholesterol evaluation' },
      { pat: 'pat-15', fam: null, doc: 'doc-01', hosp: 'hosp-01', date: today, time: '11:00', status: 'confirmed', type: 'in_person', reason: 'Routine cardiac consultation' },
    ];

    let aptSeq = 1001;
    let tokenSeq = 1;

    const insertApt = (item: {
      pat: string;
      fam: string | null;
      doc: string;
      hosp: string;
      date: string;
      time: string;
      status: string;
      type: 'in_person' | 'online';
      reason: string;
      bookingSource?: 'online' | 'walk_in';
    }) => {
      const slotKey = `${item.doc}|${item.date}|${item.time}`;
      if (
        !['cancelled', 'rescheduled', 'no_show'].includes(item.status) &&
        usedDoctorSlots.has(slotKey)
      ) {
        return;
      }
      if (!['cancelled', 'rescheduled', 'no_show'].includes(item.status)) {
        usedDoctorSlots.add(slotKey);
      }

      const aff = db
        .prepare(
          'SELECT id, branch_id, consultation_fee, online_fee, slot_duration_minutes FROM doctor_hospital_affiliations WHERE doctor_id = ? AND hospital_id = ?'
        )
        .get(item.doc, item.hosp) as
        | { id: string; branch_id: string | null; consultation_fee: number; online_fee: number; slot_duration_minutes: number }
        | undefined;
      if (!aff) return;

      const endTime = minutesToTime(timeToMinutes(item.time) + aff.slot_duration_minutes);
      const fee = item.type === 'online' ? aff.online_fee : aff.consultation_fee;
      const pFee = item.type === 'online' ? 29 : 19;
      const total = fee + pFee;
      const aptId = `apt-${aptSeq}`;
      const aptCode = `CS-APT-${aptSeq}`;
      aptSeq++;

      db.prepare(
        `INSERT INTO appointments (
          id, appointment_code, patient_id, family_member_id, doctor_id, hospital_id, branch_id, affiliation_id,
          consultation_type, booking_source, slot_date, start_time, end_time, starts_at, ends_at,
          status, reason_for_visit, qr_token, consultation_fee, platform_fee, discount_amount, total_amount,
          payment_status, video_room_id, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 1)`
      ).run(
        aptId,
        aptCode,
        item.pat,
        item.fam,
        item.doc,
        item.hosp,
        aff.branch_id,
        aff.id,
        item.type,
        item.bookingSource ?? 'online',
        item.date,
        item.time,
        endTime,
        toIsoLocal(item.date, item.time),
        toIsoLocal(item.date, endTime),
        item.status,
        item.reason,
        `CARESYNC:${aptCode}:QR${aptSeq}`,
        fee,
        pFee,
        total,
        item.status === 'cancelled' ? 'refunded' : 'paid',
        item.type === 'online' ? `room-${aptCode.toLowerCase()}` : null
      );

      db.prepare(
        `INSERT INTO appointment_status_history (id, appointment_id, from_status, to_status, note)
         VALUES (?, ?, NULL, ?, 'Seeded demo appointment')`
      ).run(newId(), aptId, item.status);

      const payId = newId();
      db.prepare(
        `INSERT INTO payments (id, transaction_ref, appointment_id, patient_id, hospital_id, amount, platform_commission, payment_method, gateway_mode, status, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'upi', 'demo_test', ?, datetime('now'))`
      ).run(
        payId,
        `TXN-${aptSeq}`,
        aptId,
        item.pat,
        item.hosp,
        total,
        Number((total * 0.05).toFixed(2)),
        item.status === 'cancelled' ? 'refunded' : 'paid'
      );

      db.prepare(
        `INSERT INTO invoices (id, invoice_number, payment_id, appointment_id, patient_id, hospital_id, subtotal, platform_fee, discount, total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(newId(), `INV-${aptSeq}`, payId, aptId, item.pat, item.hosp, fee, pFee, total);

      if (['checked_in', 'waiting', 'in_consultation'].includes(item.status) && item.date === today) {
        const qStatus =
          item.status === 'in_consultation' ? 'in_consultation' : 'waiting';
        db.prepare(
          `INSERT INTO patient_queues (id, appointment_id, hospital_id, doctor_id, queue_date, token_number, queue_status, estimated_wait_minutes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          newId(),
          aptId,
          item.hosp,
          item.doc,
          today,
          tokenSeq++,
          qStatus,
          qStatus === 'in_consultation' ? 0 : tokenSeq * 10
        );
      }

      createdAppointments.push({
        id: aptId,
        code: aptCode,
        patientId: item.pat,
        doctorId: item.doc,
        hospitalId: item.hosp,
        slotDate: item.date,
        startTime: item.time,
        status: item.status,
        fee: total,
      });
    };

    for (const c of curatedAppointments) {
      insertApt({
        ...c,
        type: c.type as 'in_person' | 'online',
      });
    }

    // Generate 55+ additional appointments across all 20 doctors, 6 hospitals, 30 patients
    const datesPool = [fiveDaysAgo, twoDaysAgo, yesterday, today, tomorrow, dayPlus2, dayPlus3, dayPlus4];
    const reasonsPool = [
      'Routine follow-up checkup',
      'Persistent headache & fatigue',
      'Annual health & blood pressure check',
      'Joint stiffness evaluation',
      'Skin sensitivity consultation',
      'Digestive discomfort review',
      'Diagnostic report review',
      'Fever & throat irritation',
    ];

    let idxCounter = 0;
    while (createdAppointments.length < 66 && idxCounter < 200) {
      const doc = doctorsList[idxCounter % doctorsList.length];
      const pat = patientIds[(idxCounter + 2) % patientIds.length];
      const date = datesPool[idxCounter % datesPool.length];
      const time = seedTimes[(idxCounter * 3 + 1) % seedTimes.length];
      let status = 'confirmed';
      if (date < today) status = idxCounter % 7 === 0 ? 'no_show' : 'completed';
      else if (date === today && idxCounter % 4 === 0) status = 'waiting';
      else if (idxCounter % 11 === 0) status = 'cancelled';

      insertApt({
        pat,
        fam: null,
        doc: doc.id,
        hosp: doc.hosp1,
        date,
        time,
        status,
        type: idxCounter % 4 === 0 ? 'online' : 'in_person',
        reason: reasonsPool[idxCounter % reasonsPool.length],
        bookingSource: idxCounter % 6 === 0 ? 'walk_in' : 'online',
      });
      idxCounter++;
    }

    // 8. DIGITAL PRESCRIPTIONS & CONSULTATIONS FOR COMPLETED APPOINTMENTS
    const completedApts = createdAppointments.filter((a) => a.status === 'completed').slice(0, 6);
    completedApts.forEach((apt, idx) => {
      const consId = `cons-${idx + 1}`;
      const rxId = `rx-${idx + 1}`;
      const rxCode = `CS-RX-${202600 + idx + 1}`;

      db.prepare(
        `INSERT INTO consultations (id, appointment_id, doctor_id, patient_id, completed_at, chief_complaints, observations, diagnosis, follow_up_date)
         VALUES (?, ?, ?, ?, datetime('now'), ?, ?, ?, ?)`
      ).run(
        consId,
        apt.id,
        apt.doctorId,
        apt.patientId,
        'Mild fatigue, occasional seasonal allergy symptoms',
        'BP 118/78 mmHg, Pulse 74 bpm, SpO2 99%, Chest clear',
        idx === 0 ? 'Essential Mild Palpitations — Lifestyle & Electrolyte Optimization' : 'Seasonal Allergic Rhinitis / General Wellness',
        dayPlus4
      );

      db.prepare(
        `INSERT INTO prescriptions (
          id, prescription_code, consultation_id, appointment_id, doctor_id, patient_id, hospital_id,
          status, current_version, complaints, observations, diagnosis, recommended_lab_tests_json,
          general_advice, follow_up_date, doctor_signature
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'finalized', 1, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        rxId,
        rxCode,
        consId,
        apt.id,
        apt.doctorId,
        apt.patientId,
        apt.hospitalId,
        'Mild fatigue and seasonal rhinitis',
        'Vitals normal; resting ECG sinus rhythm',
        idx === 0 ? 'Benign Palpitations & Vitamin D Deficiency' : 'Seasonal Allergic Rhinitis',
        JSON.stringify(['Complete Blood Count (CBC)', 'Lipid Profile', 'Vitamin D (25-OH)']),
        'Stay hydrated (2.5L water/day), limit caffeine after 4 PM, walk 30 minutes daily.',
        dayPlus4,
        'Digitally Signed — Verified RamReddy Caresync Clinician'
      );

      db.prepare(
        `INSERT INTO prescription_medicines (id, prescription_id, medicine_name, strength, dosage, frequency, morning_dose, afternoon_dose, night_dose, food_timing, duration_days, quantity, instructions)
         VALUES (?, ?, 'Cholecalciferol (Vitamin D3)', '60000 IU', '1 Capsule', 'Once Weekly', 1, 0, 0, 'after_food', 28, '4 Capsules', 'Take after breakfast every Sunday')`
      ).run(newId(), rxId);

      db.prepare(
        `INSERT INTO prescription_medicines (id, prescription_id, medicine_name, strength, dosage, frequency, morning_dose, afternoon_dose, night_dose, food_timing, duration_days, quantity, instructions)
         VALUES (?, ?, 'Magnesium Glycinate', '250 mg', '1 Tablet', 'Once Daily', 0, 0, 1, 'after_food', 14, '14 Tablets', 'Take at bedtime with warm water')`
      ).run(newId(), rxId);
    });

    // 9. MEDICAL RECORDS FOR ANANYA REDDY (pat-01)
    const recordsSeed = [
      ['rec-01', 'pat-01', 'blood_test', 'Complete Blood Count & Lipid Profile', fiveDaysAgo, 'Reddy Care Super Specialty Hospital', 'Dr. Arjun Kumar', 'cbc_lipid_report_demo.pdf'],
      ['rec-02', 'pat-01', 'digital_prescription', 'Cardiology Consultation Rx (CS-RX-202601)', fiveDaysAgo, 'Reddy Care Super Specialty Hospital', 'Dr. Arjun Kumar', 'prescription_cs_rx_202601.pdf'],
      ['rec-03', 'pat-01', 'vaccination', 'Adult Influenza Annual Vaccination Certificate', '2026-09-12', 'Reddy Care Super Specialty Hospital', 'Dr. Sanjay Menon', 'flu_vaccine_cert_demo.pdf'],
      ['rec-04', 'pat-01', 'xray', 'Chest PA View — Clear Lung Fields', '2026-07-04', 'Reddy Coastal Heart & Multi-Care', 'Dr. Harish Babu N', 'chest_xray_summary_demo.pdf'],
    ];
    for (const [id, pid, cat, title, dt, hName, dName, fName] of recordsSeed) {
      db.prepare(
        `INSERT INTO medical_records (id, patient_id, uploaded_by, category, title, record_date, hospital_name, doctor_name, file_name, file_mime, file_size_bytes, storage_path, notes)
         VALUES (?, ?, 'user-pat-01', ?, ?, ?, ?, ?, ?, 'application/pdf', 148200, ?, 'Demonstration medical record for patient health locker')`
      ).run(id, pid, cat, title, dt, hName, dName, fName, `/demo-records/${fName}`);
    }

    // 10. LAB TESTS, LAB BOOKINGS, PHARMACIES & REVIEWS
    const labs = [
      ['lab-01', 'Reddy Care Diagnostics (Banjara Hills)', 'Hyderabad', 'Banjara Hills', 'Comprehensive Full Body Health Checkup (68 Tests)', 'Preventive', 1499, 1, 24, '10-12 hours overnight fasting required'],
      ['lab-02', 'Reddy Care Diagnostics (Banjara Hills)', 'Hyderabad', 'Banjara Hills', 'Lipid Profile + HbA1c Cardiac Screening', 'Cardiac', 799, 1, 12, 'Fasting preferred'],
      ['lab-03', 'Coastal Prime Diagnostics', 'Visakhapatnam', 'Siripuram', 'Thyroid Profile (T3, T4, TSH)', 'Endocrine', 550, 1, 12, 'No special fasting needed'],
      ['lab-04', 'Vijayawada Central Diagnostics', 'Vijayawada', 'Benz Circle', 'Complete Blood Count (CBC) + CRP', 'Pathology', 450, 1, 6, 'Walk-in or home collection'],
      ['lab-05', 'Guntur Lifeline Lab', 'Guntur', 'Arundelpet', 'Vitamin D (25-OH) & Vitamin B12 Combo', 'Vitamins', 1199, 1, 24, 'Morning sample recommended'],
    ];
    for (const [id, centre, city, area, name, cat, price, home, tat, prep] of labs) {
      db.prepare(
        `INSERT INTO lab_tests (id, diagnostic_centre_name, city, area, test_name, category, price, home_collection_available, turnaround_hours, preparation_notes, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(id, centre, city, area, name, cat, price, home, tat, prep);
    }

    db.prepare(
      `INSERT INTO lab_bookings (id, booking_code, patient_id, lab_test_id, recommended_by_doctor_id, collection_type, booking_date, booking_time, address, amount, status)
       VALUES ('lab-bk-01', 'CS-LAB-301', 'pat-01', 'lab-02', 'doc-01', 'home_collection', ?, '07:30', 'Flat 302, Care Avenue, Banjara Hills, Hyderabad', 799, 'scheduled')`
    ).run(tomorrow);

    const pharmacies = [
      ['pharm-01', 'Reddy Care Pharmacy — Banjara Hills (Demo)', 'TS-HYD-DL-90412', 'Hyderabad', 'Banjara Hills', '+91 40 2345 6711'],
      ['pharm-02', 'Coastal Care Pharmacy — Siripuram (Demo)', 'AP-VSP-DL-44120', 'Visakhapatnam', 'Siripuram', '+91 891 255 8811'],
      ['pharm-03', 'City Care Meds — Benz Circle (Demo)', 'AP-VJA-DL-31890', 'Vijayawada', 'Benz Circle', '+91 866 247 4411'],
    ];
    for (const [id, name, lic, city, area, phone] of pharmacies) {
      db.prepare(
        `INSERT INTO pharmacies (id, name, license_number, city, area, phone, delivery_available, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
      ).run(id, name, lic, city, area, phone);
    }

    // Reviews
    const reviewSamples = [
      ['rev-01', completedApts[0]?.id || 'apt-1004', 'pat-01', 'doc-01', 'hosp-01', 5, 'Dr. Arjun Kumar explained my ECG and lifestyle plan with great patience. Zero waiting time with RamReddy Caresync QR check-in!'],
      ['rev-02', completedApts[1]?.id || 'apt-1005', 'pat-01', 'doc-04', 'hosp-01', 5, 'Very warm and clear online consultation. Received my digital prescription immediately.'],
    ];
    for (const [id, aptId, pid, did, hid, rating, comment] of reviewSamples) {
      if (aptId) {
        db.prepare(
          `INSERT OR IGNORE INTO reviews (id, appointment_id, patient_id, doctor_id, hospital_id, rating, comment, is_verified_consultation, moderation_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'published')`
        ).run(id, aptId, pid, did, hid, rating, comment);
      }
    }

    // 11. SUBSCRIPTION PLANS, HOSPITAL SUBSCRIPTIONS, TICKETS & NOTIFICATIONS
    db.prepare(
      `INSERT INTO subscription_plans (id, code, name, target_type, billing_cycle, price_inr, commission_percent, features_json, is_active)
       VALUES ('plan-hosp-pro', 'HOSP_PRO_MONTHLY', 'Hospital Enterprise Pro', 'hospital', 'monthly', 14999, 5.0, '["Unlimited Doctors","Multi-Branch Queue","Razorpay Billing","Analytics CSV Export"]', 1)`
    ).run();
    db.prepare(
      `INSERT INTO subscription_plans (id, code, name, target_type, billing_cycle, price_inr, commission_percent, features_json, is_active)
       VALUES ('plan-hosp-yr', 'HOSP_ENTERPRISE_YEARLY', 'Hospital White-Label Annual', 'hospital', 'yearly', 149990, 3.5, '["White-Label Branding","Dedicated Support","Custom Integrations"]', 1)`
    ).run();
    db.prepare(
      `INSERT INTO subscription_plans (id, code, name, target_type, billing_cycle, price_inr, commission_percent, features_json, is_active)
       VALUES ('plan-doc-plus', 'DOC_PLUS_MONTHLY', 'Independent Doctor Plus', 'doctor', 'monthly', 1999, 6.0, '["Online Video Room","Digital Rx PDF","Smart Calendar"]', 1)`
    ).run();

    for (const h of hospitalsData) {
      db.prepare(
        `INSERT INTO hospital_subscriptions (id, hospital_id, plan_id, status, renewal_date)
         VALUES (?, ?, 'plan-hosp-pro', 'active', ?)`
      ).run(newId(), h.id, addDays(today, 25));
    }

    db.prepare(
      `INSERT INTO support_tickets (id, ticket_code, user_id, subject, description, priority, status)
       VALUES ('tkt-01', 'CS-TKT-501', ?, 'Add Gachibowli Wing Cardiology Hours', 'Please enable evening satellite clinic slots for Gachibowli branch.', 'medium', 'open')`
    ).run(hospAdmin1Id);

    // Seed Notifications for demo accounts
    const notifs = [
      ['user-pat-01', 'appointment', 'Upcoming Appointment Today', `You have an appointment with Dr. Arjun Kumar today at 11:30 AM at Reddy Care Super Specialty Hospital.`, '/patient/appointments'],
      ['user-pat-01', 'prescription', 'Digital Prescription Available', 'Your prescription CS-RX-202601 from Dr. Arjun Kumar is ready to view and download.', '/patient/records'],
      ['user-doc-01', 'queue', 'Live Patient Queue Active', 'Patients are checked in and waiting for today’s morning OPD at Banjara Hills.', '/doctor/dashboard'],
      [hospAdmin1Id, 'operations', 'Daily OPD Summary', 'Today’s multi-department outpatient schedule is live with real-time slot sync.', '/hospital/dashboard'],
      [reception1Id, 'checkin', 'QR Check-In Ready', 'Walk-in desk and QR scanner are active for morning OPD tokens.', '/hospital/dashboard?tab=checkin'],
      [superAdminId, 'platform', 'Platform Health Nominal', 'All 6 hospitals across Telangana & Andhra Pradesh are active.', '/admin/dashboard'],
    ];
    for (const [uid, cat, title, msg, url] of notifs) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, category, title, message, channel, delivery_mode, is_read, action_url)
         VALUES (?, ?, ?, ?, ?, 'in_app', 'live_in_app', 0, ?)`
      ).run(newId(), uid, cat, title, msg, url);
    }

    db.prepare(
      `INSERT INTO platform_settings (key, value_json) VALUES ('general', ?)`
    ).run(
      JSON.stringify({
        brandName: 'Reddy Hospital Management — RamReddy Caresync',
        tagline: 'Your Health. Our Priority.',
        defaultCommissionPercent: 5.0,
        demoModeBanner: true,
        supportedLanguages: ['en', 'te', 'hi'],
      })
    );

    db.exec('COMMIT;');
    return { seeded: true };
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }
}

// Allow CLI execution via `npm run seed`
const isDirect = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isDirect) {
  const res = seedIfEmpty();
  console.log('CareSync seed result:', res);
}
