import type { AuthUser } from '../context/AuthContext';

const STORAGE_KEY = 'ramreddy_caresync_static_db_v1';
const SESSION_KEY = 'caresync_session_token';

const RECEPTION_PERMS = [
  'overview.view',
  'appointments.manage',
  'patients.manage',
  'walkin.book',
  'checkin.manage',
  'queue.manage',
  'billing.manage',
  'notifications.view',
];

function todayIst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function addDays(base: string, offset: number): string {
  const d = new Date(`${base}T12:00:00+05:30`);
  d.setDate(d.getDate() + offset);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function timeToMins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function buildInitialState() {
  const today = todayIst();
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);

  const users: Array<AuthUser & { password: string }> = [
    {
      id: 'user-pat-01',
      email: 'patient@caresync.demo',
      password: 'Patient@123',
      phone: '+919866000010',
      fullName: 'Ananya Reddy',
      role: 'patient',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: true,
      patientId: 'pat-01',
      hospitalIds: [],
      hospitalPermissions: [],
    },
    {
      id: 'user-doc-01',
      email: 'doctor@caresync.demo',
      password: 'Doctor@123',
      phone: '+919866000020',
      fullName: 'Dr. Arjun Kumar',
      role: 'doctor',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: true,
      doctorId: 'doc-01',
      hospitalIds: [],
      hospitalPermissions: [],
    },
    {
      id: 'user-hosp-admin-1',
      email: 'hospital@caresync.demo',
      password: 'Hospital@123',
      phone: '+919000000002',
      fullName: 'Ramesh Naidu',
      role: 'hospital',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: true,
      hospitalIds: ['hosp-01'],
      hospitalStaffRole: 'hospital_owner',
      hospitalPermissions: ['*'],
    },
    {
      id: 'user-reception-1',
      email: 'reception@caresync.demo',
      password: 'Reception@123',
      phone: '+919000000003',
      fullName: 'Kavya Sharma',
      role: 'hospital',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: true,
      hospitalIds: ['hosp-01'],
      hospitalStaffRole: 'receptionist',
      hospitalPermissions: [...RECEPTION_PERMS],
    },
    {
      id: 'user-super-admin',
      email: 'admin@caresync.demo',
      password: 'Admin@123',
      phone: '+919000000001',
      fullName: 'Vikramaditya Rao',
      role: 'super_admin',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: true,
      hospitalIds: [],
      hospitalPermissions: [],
    },
  ];

  const specializations = [
    { id: 'spec-01', name: 'General Medicine', slug: 'general-medicine', icon_key: 'stethoscope', pastel_bg: '#EDE5FF', accent_color: '#7C3AED', is_active: 1 },
    { id: 'spec-02', name: 'Cardiology', slug: 'cardiology', icon_key: 'heart', pastel_bg: '#F3E8FF', accent_color: '#7C3AED', is_active: 1 },
    { id: 'spec-03', name: 'Dermatology', slug: 'dermatology', icon_key: 'sparkles', pastel_bg: '#FFF1E6', accent_color: '#EA580C', is_active: 1 },
    { id: 'spec-04', name: 'Orthopaedics', slug: 'orthopaedics', icon_key: 'bone', pastel_bg: '#ECFDF5', accent_color: '#16A34A', is_active: 1 },
    { id: 'spec-05', name: 'Neurology', slug: 'neurology', icon_key: 'brain', pastel_bg: '#EDE5FF', accent_color: '#6D28D9', is_active: 1 },
    { id: 'spec-06', name: 'Paediatrics', slug: 'paediatrics', icon_key: 'baby', pastel_bg: '#ECFDF5', accent_color: '#059669', is_active: 1 },
    { id: 'spec-07', name: 'Gynaecology', slug: 'gynaecology', icon_key: 'flower', pastel_bg: '#F3E8FF', accent_color: '#9333EA', is_active: 1 },
    { id: 'spec-08', name: 'ENT', slug: 'ent', icon_key: 'ear', pastel_bg: '#FFF1E6', accent_color: '#D97706', is_active: 1 },
    { id: 'spec-09', name: 'Ophthalmology', slug: 'ophthalmology', icon_key: 'eye', pastel_bg: '#EDE5FF', accent_color: '#7C3AED', is_active: 1 },
    { id: 'spec-10', name: 'Dentistry', slug: 'dentistry', icon_key: 'smile', pastel_bg: '#ECFDF5', accent_color: '#0D9488', is_active: 1 },
    { id: 'spec-11', name: 'Gastroenterology', slug: 'gastroenterology', icon_key: 'activity', pastel_bg: '#F3E8FF', accent_color: '#6D28D9', is_active: 1 },
    { id: 'spec-12', name: 'Urology', slug: 'urology', icon_key: 'droplets', pastel_bg: '#EDE5FF', accent_color: '#7C3AED', is_active: 1 },
    { id: 'spec-13', name: 'Pulmonology', slug: 'pulmonology', icon_key: 'wind', pastel_bg: '#EDE5FF', accent_color: '#6D28D9', is_active: 1 },
    { id: 'spec-14', name: 'Psychiatry', slug: 'psychiatry', icon_key: 'heart-handshake', pastel_bg: '#F3E8FF', accent_color: '#7C3AED', is_active: 1 },
    { id: 'spec-15', name: 'Endocrinology', slug: 'endocrinology', icon_key: 'flame', pastel_bg: '#FFF1E6', accent_color: '#EA580C', is_active: 1 },
    { id: 'spec-16', name: 'Nephrology', slug: 'nephrology', icon_key: 'shield-plus', pastel_bg: '#ECFDF5', accent_color: '#16A34A', is_active: 1 },
    { id: 'spec-17', name: 'Physiotherapy', slug: 'physiotherapy', icon_key: 'accessibility', pastel_bg: '#FFF1E6', accent_color: '#D97706', is_active: 1 },
  ];

  const symptoms = [
    { id: 'sym-01', name: 'Fever & Body Pain', isUrgent: false, emergencyGuidance: null, specSlug: 'general-medicine' },
    { id: 'sym-02', name: 'Severe Chest Pain', isUrgent: true, emergencyGuidance: 'If experiencing crushing chest pain, sweating, or breathlessness, call 108 / 112 immediately.', specSlug: 'cardiology' },
    { id: 'sym-03', name: 'Skin Rash & Allergy', isUrgent: false, emergencyGuidance: null, specSlug: 'dermatology' },
    { id: 'sym-04', name: 'Knee & Joint Pain', isUrgent: false, emergencyGuidance: null, specSlug: 'orthopaedics' },
    { id: 'sym-05', name: 'Migraine & Headache', isUrgent: false, emergencyGuidance: null, specSlug: 'neurology' },
    { id: 'sym-06', name: 'Child Cold & Cough', isUrgent: false, emergencyGuidance: null, specSlug: 'paediatrics' },
    { id: 'sym-07', name: 'Breathing Difficulty', isUrgent: true, emergencyGuidance: 'Severe shortness of breath needs urgent emergency care — call 108 / 112 immediately.', specSlug: 'pulmonology' },
    { id: 'sym-08', name: 'Stomach Acidity & Bloating', isUrgent: false, emergencyGuidance: null, specSlug: 'gastroenterology' },
  ];

  const hospitals = [
    { id: 'hosp-01', name: 'Reddy Care Super Specialty Hospital', tagline: 'Flagship Multi-Specialty & Cardiac Centre (Demo)', city: 'Hyderabad', area: 'Banjara Hills', address: 'Road No. 12, Banjara Hills', state: 'Telangana', pincode: '500034', phone: '+91 40 2345 6700', emergency_phone: '108 / +91 40 2345 6799', email: 'hyderabad@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-01.svg', rating: 4.9, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{"mon_sat":"08:00-21:00"}' },
    { id: 'hosp-02', name: 'Reddy Coastal Heart & Multi-Care', tagline: 'Coastal Heart & Multi-Specialty Care', city: 'Visakhapatnam', area: 'Siripuram', address: 'Waltair Main Road, Siripuram', state: 'Andhra Pradesh', pincode: '530003', phone: '+91 891 255 8800', emergency_phone: '108', email: 'vizag@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-02.svg', rating: 4.8, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{}' },
    { id: 'hosp-03', name: 'RamReddy Caresync City Hospital', tagline: '24x7 Trauma, Ortho & Family Care (Demo)', city: 'Vijayawada', area: 'Benz Circle', address: 'MG Road, Benz Circle', state: 'Andhra Pradesh', pincode: '520010', phone: '+91 866 247 4400', emergency_phone: '108', email: 'vijayawada@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-03.svg', rating: 4.8, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{}' },
    { id: 'hosp-04', name: 'Reddy Lifeline Medical Centre', tagline: 'Neuro, Women & Child Care Centre (Demo)', city: 'Guntur', area: 'Arundelpet', address: '4th Lane, Arundelpet', state: 'Andhra Pradesh', pincode: '522002', phone: '+91 863 223 1100', emergency_phone: '108', email: 'guntur@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-04.svg', rating: 4.7, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{}' },
    { id: 'hosp-05', name: 'RamReddy Caresync North Andhra Hospital', tagline: 'Community Multi-Specialty Care (Demo)', city: 'Vizianagaram', area: 'Cantonment', address: 'Cantonment Main Road', state: 'Andhra Pradesh', pincode: '535003', phone: '+91 8922 27 3300', emergency_phone: '108', email: 'vizianagaram@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-05.svg', rating: 4.7, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{}' },
    { id: 'hosp-06', name: 'Reddy Godavari Care Hospital', tagline: 'Renal, GI & Critical Care', city: 'Rajahmundry', area: 'Danavaipeta', address: 'Main Road, Danavaipeta', state: 'Andhra Pradesh', pincode: '533103', phone: '+91 883 244 2200', emergency_phone: '108', email: 'rjy@reddycare.demo', cover_image_url: '/assets/images/hospitals/hosp-06.svg', rating: 4.8, verification_status: 'approved', is_emergency_available: 1, working_hours_json: '{}' },
  ];

  const branches = [
    { id: 'branch-hosp-01-main', hospital_id: 'hosp-01', name: 'Banjara Hills Main Wing', address: 'Road No. 12, Banjara Hills', area: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', pincode: '500034', phone: '+91 40 2345 6700', is_main_branch: 1, is_active: 1 },
    { id: 'branch-hosp-01-sec', hospital_id: 'hosp-01', name: 'Gachibowli Outpatient Centre', address: 'Financial District', area: 'Gachibowli', city: 'Hyderabad', state: 'Telangana', pincode: '500032', phone: '+91 40 2345 6750', is_main_branch: 0, is_active: 1 },
  ];

  const departments = [
    { id: 'dept-01', hospital_id: 'hosp-01', specialization_id: 'spec-02' as string | null, specialization_name: 'Cardiology' as string | null, name: 'Cardiology Department', floor: 'Floor 2', is_active: 1 },
    { id: 'dept-02', hospital_id: 'hosp-01', specialization_id: 'spec-06', specialization_name: 'Paediatrics', name: 'Paediatrics Department', floor: 'Floor 1', is_active: 1 },
    { id: 'dept-03', hospital_id: 'hosp-01', specialization_id: 'spec-04', specialization_name: 'Orthopaedics', name: 'Orthopaedics Department', floor: 'Floor 3', is_active: 1 },
    { id: 'dept-04', hospital_id: 'hosp-01', specialization_id: 'spec-03', specialization_name: 'Dermatology', name: 'Dermatology Department', floor: 'Floor 2', is_active: 1 },
    { id: 'dept-05', hospital_id: 'hosp-01', specialization_id: 'spec-01', specialization_name: 'General Medicine', name: 'General Medicine Department', floor: 'Floor 1', is_active: 1 },
  ];

  const doctors = [
    { id: 'doc-01', fullName: 'Dr. Arjun Kumar', email: 'doctor@caresync.demo', specId: 'spec-02', qualificationsSummary: 'MBBS, MD (General Medicine), DM (Cardiology)', experienceYears: 14, gender: 'Male', languages: ['English', 'Telugu', 'Hindi'], portraitUrl: '/assets/images/doctors/doc-01.jpg', rating: 4.9, reviewCount: 184, successRate: 98, awardsCount: 7, regNumber: 'TSMC-48219', hospitalId: 'hosp-01', secondHospitalId: 'hosp-03', fee: 800, onlineFee: 650, slotDuration: 15, deptId: 'dept-01' },
    { id: 'doc-02', fullName: 'Dr. Meera Nair', email: 'dr.meera.nair@caresync.demo', specId: 'spec-06', qualificationsSummary: 'MBBS, MD (Paediatrics), IAP Fellowship', experienceYears: 11, gender: 'Female', languages: ['English', 'Telugu', 'Hindi'], portraitUrl: '/assets/images/doctors/doc-02.jpg', rating: 4.9, reviewCount: 142, successRate: 97, awardsCount: 5, regNumber: 'TSMC-51902', hospitalId: 'hosp-01', secondHospitalId: null, fee: 650, onlineFee: 500, slotDuration: 15, deptId: 'dept-02' },
    { id: 'doc-03', fullName: 'Dr. Raghavendra Reddy', email: 'dr.raghav.reddy@caresync.demo', specId: 'spec-04', qualificationsSummary: 'MBBS, MS (Orthopaedics), MCh Ortho', experienceYears: 18, gender: 'Male', languages: ['English', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-03.jpg', rating: 4.8, reviewCount: 165, successRate: 96, awardsCount: 6, regNumber: 'APMC-33910', hospitalId: 'hosp-01', secondHospitalId: 'hosp-04', fee: 900, onlineFee: 750, slotDuration: 20, deptId: 'dept-03' },
    { id: 'doc-04', fullName: 'Dr. Divya Kapoor', email: 'dr.divya.kapoor@caresync.demo', specId: 'spec-03', qualificationsSummary: 'MBBS, MD (Dermatology & Venereology)', experienceYears: 8, gender: 'Female', languages: ['English', 'Hindi', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-04.jpg', rating: 4.8, reviewCount: 118, successRate: 97, awardsCount: 4, regNumber: 'TSMC-62104', hospitalId: 'hosp-01', secondHospitalId: null, fee: 600, onlineFee: 450, slotDuration: 15, deptId: 'dept-04' },
    { id: 'doc-05', fullName: 'Dr. Karthik Varma', email: 'dr.karthik.varma@caresync.demo', specId: 'spec-05', qualificationsSummary: 'MBBS, MD, DM (Neurology)', experienceYears: 10, gender: 'Male', languages: ['English', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-05.jpg', rating: 4.9, reviewCount: 129, successRate: 96, awardsCount: 5, regNumber: 'APMC-49821', hospitalId: 'hosp-02', secondHospitalId: 'hosp-05', fee: 850, onlineFee: 700, slotDuration: 20, deptId: null },
    { id: 'doc-06', fullName: 'Dr. Lakshmi Devi Prasad', email: 'dr.lakshmi.devi@caresync.demo', specId: 'spec-07', qualificationsSummary: 'MBBS, MS (OBG), DGO', experienceYears: 15, gender: 'Female', languages: ['English', 'Telugu', 'Hindi'], portraitUrl: '/assets/images/doctors/doc-06.jpg', rating: 4.9, reviewCount: 210, successRate: 98, awardsCount: 8, regNumber: 'APMC-41205', hospitalId: 'hosp-01', secondHospitalId: null, fee: 750, onlineFee: 600, slotDuration: 15, deptId: 'dept-05' },
    { id: 'doc-07', fullName: 'Dr. Sanjay Menon', email: 'dr.sanjay.menon@caresync.demo', specId: 'spec-01', qualificationsSummary: 'MBBS, MD (Internal Medicine)', experienceYears: 12, gender: 'Male', languages: ['English', 'Hindi', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-07.jpg', rating: 4.7, reviewCount: 190, successRate: 95, awardsCount: 4, regNumber: 'TSMC-55301', hospitalId: 'hosp-01', secondHospitalId: 'hosp-02', fee: 500, onlineFee: 400, slotDuration: 15, deptId: 'dept-05' },
    { id: 'doc-08', fullName: 'Dr. Prakash Rao K', email: 'dr.prakash.rao@caresync.demo', specId: 'spec-09', qualificationsSummary: 'MBBS, MS (Ophthalmology), FICO', experienceYears: 13, gender: 'Male', languages: ['English', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-08.jpg', rating: 4.8, reviewCount: 98, successRate: 97, awardsCount: 3, regNumber: 'APMC-44180', hospitalId: 'hosp-02', secondHospitalId: null, fee: 550, onlineFee: 400, slotDuration: 15, deptId: null },
    { id: 'doc-09', fullName: 'Dr. Anitha Joshi', email: 'dr.anitha.joshi@caresync.demo', specId: 'spec-10', qualificationsSummary: 'BDS, MDS (Endodontics)', experienceYears: 7, gender: 'Female', languages: ['English', 'Hindi', 'Telugu'], portraitUrl: '/assets/images/doctors/doc-09.jpg', rating: 4.8, reviewCount: 87, successRate: 97, awardsCount: 3, regNumber: 'TSDC-29041', hospitalId: 'hosp-03', secondHospitalId: null, fee: 450, onlineFee: 350, slotDuration: 20, deptId: null },
    { id: 'doc-10', fullName: 'Dr. Venkatesh Iyer', email: 'dr.venkatesh.iyer@caresync.demo', specId: 'spec-11', qualificationsSummary: 'MBBS, MD, DM (Gastroenterology)', experienceYears: 21, gender: 'Male', languages: ['English', 'Telugu', 'Hindi'], portraitUrl: '/assets/images/doctors/doc-10.jpg', rating: 4.9, reviewCount: 176, successRate: 98, awardsCount: 9, regNumber: 'APMC-30291', hospitalId: 'hosp-01', secondHospitalId: 'hosp-06', fee: 950, onlineFee: 800, slotDuration: 20, deptId: 'dept-05' },
  ];

  const schedules: Array<{ id: string; affiliation_id: string; doctor_id: string; hospital_id: string; day_of_week: number; start_time: string; end_time: string; consultation_mode: string; is_active: number }> = [];
  doctors.forEach((doc) => {
    for (let day = 1; day <= 6; day++) {
      schedules.push({
        id: `sched-${doc.id}-${day}`,
        affiliation_id: `aff-${doc.id}-${doc.hospitalId}`,
        doctor_id: doc.id,
        hospital_id: doc.hospitalId,
        day_of_week: day,
        start_time: '09:00',
        end_time: '13:30',
        consultation_mode: 'both',
        is_active: 1,
      });
    }
    if (doc.secondHospitalId) {
      for (const day of [2, 4, 6]) {
        schedules.push({
          id: `sched-${doc.id}-sec-${day}`,
          affiliation_id: `aff-${doc.id}-${doc.secondHospitalId}`,
          doctor_id: doc.id,
          hospital_id: doc.secondHospitalId,
          day_of_week: day,
          start_time: '15:00',
          end_time: '18:30',
          consultation_mode: 'both',
          is_active: 1,
        });
      }
    }
  });

  const patients = [
    { id: 'pat-01', user_id: 'user-pat-01', patient_code: 'CS-PAT-1001', full_name: 'Ananya Reddy', phone: '+919866000010', email: 'patient@caresync.demo', gender: 'Female', blood_group: 'O+', city: 'Hyderabad', date_of_birth: '1995-07-12' },
    { id: 'pat-02', user_id: 'user-pat-02', patient_code: 'CS-PAT-1002', full_name: 'Manohar Shetty', phone: '+919866000012', email: 'manohar.s@caresync.demo', gender: 'Male', blood_group: 'B+', city: 'Hyderabad', date_of_birth: '1984-05-05' },
    { id: 'pat-03', user_id: 'user-pat-03', patient_code: 'CS-PAT-1003', full_name: 'Keerthi Reddy', phone: '+919866000013', email: 'keerthi.r@caresync.demo', gender: 'Female', blood_group: 'A+', city: 'Hyderabad', date_of_birth: '1997-04-03' },
  ];

  const appointments = [
    {
      id: 'apt-1001',
      appointment_code: 'CS-APT-1001',
      patient_id: 'pat-01',
      family_member_id: null as string | null,
      doctor_id: 'doc-01',
      hospital_id: 'hosp-01',
      consultation_type: 'in_person' as 'in_person' | 'online',
      booking_source: 'online',
      slot_date: today,
      start_time: '11:30',
      end_time: '11:45',
      status: 'waiting',
      reason_for_visit: 'Annual Cardiac Screening & BP Check',
      qr_token: 'CARESYNC:CS-APT-1001:QR1',
      consultation_fee: 800,
      platform_fee: 19,
      total_amount: 819,
      payment_status: 'paid',
    },
    {
      id: 'apt-1002',
      appointment_code: 'CS-APT-1002',
      patient_id: 'pat-02',
      family_member_id: null as string | null,
      doctor_id: 'doc-01',
      hospital_id: 'hosp-01',
      consultation_type: 'in_person' as 'in_person' | 'online',
      booking_source: 'walk_in',
      slot_date: today,
      start_time: '12:00',
      end_time: '12:15',
      status: 'confirmed',
      reason_for_visit: 'Walk-in Chest Discomfort Evaluation',
      qr_token: 'CARESYNC:CS-APT-1002:QR2',
      consultation_fee: 800,
      platform_fee: 19,
      total_amount: 819,
      payment_status: 'pay_at_hospital',
    },
    {
      id: 'apt-1003',
      appointment_code: 'CS-APT-1003',
      patient_id: 'pat-03',
      family_member_id: null as string | null,
      doctor_id: 'doc-02',
      hospital_id: 'hosp-01',
      consultation_type: 'online' as 'in_person' | 'online',
      booking_source: 'online',
      slot_date: tomorrow,
      start_time: '10:00',
      end_time: '10:15',
      status: 'confirmed',
      reason_for_visit: 'Paediatric Nutrition Follow-up',
      qr_token: 'CARESYNC:CS-APT-1003:QR3',
      consultation_fee: 500,
      platform_fee: 29,
      total_amount: 529,
      payment_status: 'paid',
    },
    {
      id: 'apt-1004',
      appointment_code: 'CS-APT-1004',
      patient_id: 'pat-01',
      family_member_id: null as string | null,
      doctor_id: 'doc-01',
      hospital_id: 'hosp-01',
      consultation_type: 'in_person' as 'in_person' | 'online',
      booking_source: 'online',
      slot_date: yesterday,
      start_time: '10:30',
      end_time: '10:45',
      status: 'completed',
      reason_for_visit: 'Resting ECG & Preventive Check',
      qr_token: 'CARESYNC:CS-APT-1004:QR4',
      consultation_fee: 800,
      platform_fee: 19,
      total_amount: 819,
      payment_status: 'paid',
    },
  ];

  const queues = [
    {
      id: 'q-1001',
      appointment_id: 'apt-1001',
      hospital_id: 'hosp-01',
      doctor_id: 'doc-01',
      queue_date: today,
      token_number: 1,
      queue_status: 'waiting',
      estimated_wait_minutes: 10,
    },
  ];

  const payments = [
    { id: 'pay-1', transaction_ref: 'TXN-881001', appointment_id: 'apt-1001', patient_id: 'pat-01', hospital_id: 'hosp-01', amount: 819, payment_method: 'upi', status: 'paid', paid_at: new Date().toISOString() },
    { id: 'pay-2', transaction_ref: 'TXN-881002', appointment_id: 'apt-1002', patient_id: 'pat-02', hospital_id: 'hosp-01', amount: 819, payment_method: 'pay_at_hospital', status: 'pending', paid_at: null as string | null },
    { id: 'pay-3', transaction_ref: 'TXN-881004', appointment_id: 'apt-1004', patient_id: 'pat-01', hospital_id: 'hosp-01', amount: 819, payment_method: 'card', status: 'paid', paid_at: yesterday },
  ];

  const invoices = [
    { id: 'inv-1', invoice_number: 'INV-202601', payment_id: 'pay-1', appointment_id: 'apt-1001', patient_id: 'pat-01', hospital_id: 'hosp-01', subtotal: 800, platform_fee: 19, discount: 0, total: 819, issued_at: new Date().toISOString() },
    { id: 'inv-2', invoice_number: 'INV-202602', payment_id: 'pay-2', appointment_id: 'apt-1002', patient_id: 'pat-02', hospital_id: 'hosp-01', subtotal: 800, platform_fee: 19, discount: 0, total: 819, issued_at: new Date().toISOString() },
    { id: 'inv-3', invoice_number: 'INV-202604', payment_id: 'pay-3', appointment_id: 'apt-1004', patient_id: 'pat-01', hospital_id: 'hosp-01', subtotal: 800, platform_fee: 19, discount: 0, total: 819, issued_at: yesterday },
  ];

  const prescriptions = [
    {
      id: 'rx-1',
      prescription_code: 'CS-RX-202601',
      appointment_id: 'apt-1004',
      doctor_id: 'doc-01',
      patient_id: 'pat-01',
      hospital_id: 'hosp-01',
      status: 'finalized',
      complaints: 'Mild fatigue and occasional palpitations',
      observations: 'Vitals normal; resting ECG sinus rhythm',
      diagnosis: 'Benign Palpitations & Vitamin D Deficiency',
      recommended_lab_tests: ['Complete Blood Count (CBC)', 'Lipid Profile', 'Vitamin D (25-OH)'],
      general_advice: 'Stay hydrated (2.5L water/day) and walk 30 minutes daily.',
      follow_up_date: addDays(today, 7),
      doctor_signature: 'Dr. Arjun Kumar (Reg: TSMC-48219)',
      issued_at: yesterday,
      medicines: [
        { medicine_name: 'Cholecalciferol (Vitamin D3)', strength: '60000 IU', dosage: '1 Capsule', frequency: 'Once Weekly', morning_dose: 1, afternoon_dose: 0, night_dose: 0, food_timing: 'after_food', duration_days: 28, quantity: '4 Capsules', instructions: 'Take after breakfast every Sunday' },
        { medicine_name: 'Magnesium Glycinate', strength: '250 mg', dosage: '1 Tablet', frequency: 'Once Daily', morning_dose: 0, afternoon_dose: 0, night_dose: 1, food_timing: 'after_food', duration_days: 14, quantity: '14 Tablets', instructions: 'Take at bedtime' },
      ],
    },
  ];

  const records = [
    { id: 'rec-01', patient_id: 'pat-01', category: 'blood_test', title: 'Complete Blood Count & Lipid Profile', record_date: yesterday, hospital_name: 'Reddy Care Super Specialty Hospital', doctor_name: 'Dr. Arjun Kumar', file_name: 'cbc_lipid_report_demo.pdf', family_member_name: null as string | null },
    { id: 'rec-02', patient_id: 'pat-01', category: 'digital_prescription', title: 'Cardiology Consultation Rx (CS-RX-202601)', record_date: yesterday, hospital_name: 'Reddy Care Super Specialty Hospital', doctor_name: 'Dr. Arjun Kumar', file_name: 'prescription_cs_rx_202601.pdf', family_member_name: null as string | null },
  ];

  const familyMembers = [
    { id: 'fam-01', patient_id: 'pat-01', full_name: 'Srinivas Reddy', relationship: 'Father', date_of_birth: '1964-03-18' as string | null, gender: 'Male', blood_group: 'B+', phone: '+919866000019', medical_notes: 'Mild hypertension on maintenance therapy' },
  ];

  const staff = [
    { id: 'staff-owner-1', user_id: 'user-hosp-admin-1', hospital_id: 'hosp-01', branch_id: 'branch-hosp-01-main' as string | null, branch_name: 'Banjara Hills Main Wing', full_name: 'Ramesh Naidu', email: 'hospital@caresync.demo', phone: '+919000000002', staff_role: 'hospital_owner', permissions: ['*'], is_active: 1 },
    { id: 'staff-rec-1', user_id: 'user-reception-1', hospital_id: 'hosp-01', branch_id: 'branch-hosp-01-main', branch_name: 'Banjara Hills Main Wing', full_name: 'Kavya Sharma', email: 'reception@caresync.demo', phone: '+919000000003', staff_role: 'receptionist', permissions: [...RECEPTION_PERMS], is_active: 1 },
  ];

  const notifications = [
    { id: 'n-1', user_id: 'user-pat-01', category: 'appointment', title: 'Upcoming Appointment Today', message: 'You have an appointment with Dr. Arjun Kumar today at 11:30 AM.', is_read: 0, action_url: '/patient/appointments', created_at: new Date().toISOString(), delivery_mode: 'live_in_app' },
    { id: 'n-2', user_id: 'user-hosp-admin-1', category: 'operations', title: 'Daily OPD Summary', message: 'Outpatient queues and slot reservations are active for Banjara Hills.', is_read: 0, action_url: '/hospital/dashboard', created_at: new Date().toISOString(), delivery_mode: 'live_in_app' },
    { id: 'n-3', user_id: 'user-reception-1', category: 'checkin', title: 'QR Check-In Ready', message: 'Walk-in desk and QR scanner are active for morning OPD tokens.', is_read: 0, action_url: '/hospital/dashboard?tab=checkin', created_at: new Date().toISOString(), delivery_mode: 'live_in_app' },
    { id: 'n-4', user_id: 'user-doc-01', category: 'queue', title: 'Live Patient Queue Active', message: 'Token #1 (Ananya Reddy) is waiting for consultation.', is_read: 0, action_url: '/doctor/dashboard', created_at: new Date().toISOString(), delivery_mode: 'live_in_app' },
  ];

  const labTests = [
    { id: 'lab-01', diagnostic_centre_name: 'Reddy Care Diagnostics (Banjara Hills)', city: 'Hyderabad', area: 'Banjara Hills', test_name: 'Comprehensive Full Body Health Checkup (68 Tests)', category: 'Preventive', price: 1499, home_collection_available: 1, turnaround_hours: 24, preparation_notes: '10-12 hours overnight fasting required' },
    { id: 'lab-02', diagnostic_centre_name: 'Reddy Care Diagnostics (Banjara Hills)', city: 'Hyderabad', area: 'Banjara Hills', test_name: 'Lipid Profile + HbA1c Cardiac Screening', category: 'Cardiac', price: 799, home_collection_available: 1, turnaround_hours: 12, preparation_notes: 'Fasting preferred' },
    { id: 'lab-03', diagnostic_centre_name: 'Coastal Prime Diagnostics', city: 'Visakhapatnam', area: 'Siripuram', test_name: 'Thyroid Profile (T3, T4, TSH)', category: 'Endocrine', price: 550, home_collection_available: 1, turnaround_hours: 12, preparation_notes: 'No special fasting needed' },
  ];

  const pharmacies = [
    { id: 'pharm-01', name: 'Reddy Care Pharmacy — Banjara Hills (Demo)', license_number: 'TS-HYD-DL-90412', city: 'Hyderabad', area: 'Banjara Hills' },
    { id: 'pharm-02', name: 'Coastal Care Pharmacy — Siripuram (Demo)', license_number: 'AP-VSP-DL-44120', city: 'Visakhapatnam', area: 'Siripuram' },
  ];

  const reviews = [
    { id: 'rev-01', appointment_id: 'apt-1004', doctor_id: 'doc-01', doctor_name: 'Dr. Arjun Kumar', hospital_name: 'Reddy Care Super Specialty Hospital', patient_name: 'Ananya Reddy', rating: 5, comment: 'Dr. Arjun Kumar explained my ECG and lifestyle plan with great patience. Zero waiting time with RamReddy Caresync QR check-in!', moderation_status: 'published', created_at: yesterday },
  ];

  const tickets = [
    { id: 'tkt-01', ticket_code: 'CS-TKT-501', user_name: 'Ramesh Naidu', role_code: 'hospital', subject: 'Add Gachibowli Wing Cardiology Hours', priority: 'medium', status: 'open' },
  ];

  const plans = [
    { id: 'plan-hosp-pro', name: 'Hospital Enterprise Pro', target_type: 'hospital', billing_cycle: 'monthly', price_inr: 14999, commission_percent: 5.0 },
    { id: 'plan-hosp-yr', name: 'Hospital White-Label Annual', target_type: 'hospital', billing_cycle: 'yearly', price_inr: 149990, commission_percent: 3.5 },
    { id: 'plan-doc-plus', name: 'Independent Doctor Plus', target_type: 'doctor', billing_cycle: 'monthly', price_inr: 1999, commission_percent: 6.0 },
  ];

  const exceptions: Array<{ id: string; doctor_id: string; hospital_id: string | null; exception_date: string; exception_type: string; reason: string | null }> = [];

  const hospitalSettings: Record<string, Record<string, unknown>> = {
    'hosp-01': {
      defaultSlotDurationMinutes: 15,
      autoConfirmBookings: true,
      defaultWalkInPayment: 'cash',
      estimatedConsultationMinutes: 12,
      smsRemindersEnabled: true,
      whatsappRemindersEnabled: false,
      cancellationNoticeHours: 2,
    },
  };

  return {
    users,
    specializations,
    symptoms,
    hospitals,
    branches,
    departments,
    doctors,
    schedules,
    exceptions,
    patients,
    appointments,
    queues,
    payments,
    invoices,
    prescriptions,
    records,
    familyMembers,
    staff,
    notifications,
    labTests,
    labBookings: [] as Array<Record<string, unknown>>,
    pharmacies,
    medicineOrders: [] as Array<Record<string, unknown>>,
    reviews,
    tickets,
    plans,
    consents: [] as Array<Record<string, unknown>>,
    hospitalSettings,
    sessions: {} as Record<string, string>,
  };
}

type StaticDb = ReturnType<typeof buildInitialState>;

function loadDb(): StaticDb {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as StaticDb;
  } catch {
    // ignore
  }
  const fresh = buildInitialState();
  saveDb(fresh);
  return fresh;
}

function saveDb(db: StaticDb): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('ramreddy:static-realtime'));
}

function currentUser(db: StaticDb): AuthUser | null {
  try {
    const token = window.sessionStorage.getItem(SESSION_KEY);
    if (!token) return null;
    const uid = db.sessions[token];
    const u = db.users.find((x) => x.id === uid);
    if (!u) return null;
    const { password: _p, ...clean } = u;
    void _p;
    return clean;
  } catch {
    return null;
  }
}

function computeSlots(db: StaticDb, doctorId: string, hospitalId: string, date: string) {
  const doc = db.doctors.find((d) => d.id === doctorId);
  if (!doc) return { slots: [] as Array<Record<string, unknown>>, exceptionNote: null as string | null };
  const day = new Date(`${date}T12:00:00+05:30`).getDay();
  const scheds = db.schedules.filter(
    (s) => s.doctor_id === doctorId && s.hospital_id === hospitalId && s.day_of_week === day && s.is_active === 1
  );
  const exc = db.exceptions.find(
    (e) => e.doctor_id === doctorId && e.exception_date === date && (!e.hospital_id || e.hospital_id === hospitalId)
  );
  if (exc) {
    return { slots: [], exceptionNote: exc.reason || `Unavailable (${exc.exception_type})` };
  }
  const taken = new Set(
    db.appointments
      .filter((a) => a.doctor_id === doctorId && a.slot_date === date && !['cancelled', 'rescheduled', 'no_show'].includes(a.status))
      .map((a) => a.start_time)
  );
  const slots: Array<Record<string, unknown>> = [];
  for (const sc of scheds) {
    let cur = timeToMins(sc.start_time);
    const end = timeToMins(sc.end_time);
    while (cur + doc.slotDuration <= end) {
      const startTime = minsToTime(cur);
      const endTime = minsToTime(cur + doc.slotDuration);
      const period = cur < 12 * 60 ? 'morning' : cur < 17 * 60 ? 'afternoon' : 'evening';
      slots.push({
        slotDate: date,
        startTime,
        endTime,
        period,
        state: taken.has(startTime) ? 'occupied' : 'available',
      });
      cur += doc.slotDuration;
    }
  }
  return { slots, exceptionNote: null };
}

function enrichAppointment(db: StaticDb, a: StaticDb['appointments'][number]) {
  const doc = db.doctors.find((d) => d.id === a.doctor_id);
  const spec = db.specializations.find((s) => s.id === doc?.specId);
  const pat = db.patients.find((p) => p.id === a.patient_id);
  const hosp = db.hospitals.find((h) => h.id === a.hospital_id);
  const q = db.queues.find((x) => x.appointment_id === a.id);
  const rx = db.prescriptions.find((x) => x.appointment_id === a.id);
  return {
    ...a,
    doctor_name: doc?.fullName || 'Doctor',
    doctor_portrait: doc?.portraitUrl || '/assets/images/doctors/doc-01.jpg',
    doctor_qualifications: doc?.qualificationsSummary || '',
    doctor_reg: doc?.regNumber || '',
    specialization_name: spec?.name || 'General Medicine',
    patient_name: pat?.full_name || 'Patient',
    patient_code: pat?.patient_code || 'CS-PAT',
    patient_phone: pat?.phone || '',
    patient_gender: pat?.gender || 'Female',
    patient_blood_group: pat?.blood_group || 'O+',
    family_member_name: null,
    family_relationship: null,
    hospital_name: hosp?.name || 'Hospital',
    hospital_city: hosp?.city || 'Hyderabad',
    hospital_area: hosp?.area || 'Banjara Hills',
    hospital_address: hosp?.address || '',
    hospital_phone: hosp?.phone || '',
    token_number: q?.token_number ?? null,
    queue_status: q?.queue_status ?? null,
    estimated_wait_minutes: q?.estimated_wait_minutes ?? null,
    prescription_id: rx?.id ?? null,
    prescription_code: rx?.prescription_code ?? null,
  };
}

function hasPerm(user: AuthUser | null, perm: string): boolean {
  if (!user || user.role !== 'hospital') return false;
  const perms = user.hospitalPermissions || [];
  return perms.includes('*') || perms.includes(perm);
}

function fail(status: number, error: string): never {
  throw Object.assign(new Error(error), { status, data: { error } });
}

export function getStaticCsvReport(hospitalId: string): string {
  const db = loadDb();
  const rows = db.appointments.filter((a) => a.hospital_id === hospitalId).map((a) => enrichAppointment(db, a));
  const headers = ['AppointmentCode', 'Date', 'Time', 'Type', 'Source', 'Status', 'AmountINR', 'PaymentStatus', 'Doctor', 'Patient'];
  return [
    headers.join(','),
    ...rows.map((r) =>
      [r.appointment_code, r.slot_date, r.start_time, r.consultation_type, r.booking_source, r.status, r.total_amount, r.payment_status, `"${r.doctor_name}"`, `"${r.patient_name}"`].join(',')
    ),
  ].join('\n');
}

export async function staticDemoRequest<T>(rawPath: string, options: RequestInit = {}): Promise<T> {
  const url = new URL(rawPath, 'https://static.local');
  const pathname = url.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const db = loadDb();
  const user = currentUser(db);
  const today = todayIst();

  // AUTH
  if (pathname === '/api/auth/demo-config') return { enabled: true } as T;
  if (pathname === '/api/auth/me') {
    if (!user) fail(401, 'Not authenticated');
    return { user } as T;
  }
  if (pathname === '/api/auth/demo-login' && method === 'POST') {
    const role = String(body.role || '');
    const emailMap: Record<string, string> = {
      patient: 'patient@caresync.demo',
      doctor: 'doctor@caresync.demo',
      hospital: 'hospital@caresync.demo',
      super_admin: 'admin@caresync.demo',
    };
    const found = db.users.find((u) => u.email === emailMap[role]);
    if (!found) fail(400, 'Invalid demo role requested.');
    const token = `static_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    db.sessions[token] = found.id;
    saveDb(db);
    const { password: _p, ...clean } = found;
    void _p;
    return { token, user: clean } as T;
  }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').toLowerCase();
    const pass = String(body.password || '');
    const found = db.users.find((u) => u.email.toLowerCase() === email && u.password === pass);
    if (!found) fail(401, 'Invalid email or password.');
    const token = `static_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    db.sessions[token] = found.id;
    saveDb(db);
    const { password: _p, ...clean } = found;
    void _p;
    return { token, user: clean } as T;
  }
  if (pathname === '/api/auth/register' && method === 'POST') {
    const uid = `user-${Date.now()}`;
    const pid = `pat-${Date.now()}`;
    const newPatUser: AuthUser & { password: string } = {
      id: uid,
      email: String(body.email || '').toLowerCase(),
      password: String(body.password || 'Patient@123'),
      phone: String(body.phone || '+919900000000'),
      fullName: String(body.fullName || 'New Patient'),
      role: 'patient',
      avatarUrl: null,
      preferredLanguage: 'en',
      isDemo: false,
      patientId: pid,
      hospitalIds: [],
      hospitalPermissions: [],
    };
    db.users.push(newPatUser);
    db.patients.push({
      id: pid,
      user_id: uid,
      patient_code: `CS-PAT-${Math.floor(100000 + Math.random() * 899999)}`,
      full_name: newPatUser.fullName,
      phone: newPatUser.phone || '',
      email: newPatUser.email,
      gender: String(body.gender || 'Female'),
      blood_group: 'O+',
      city: String(body.city || 'Hyderabad'),
      date_of_birth: '1994-01-01',
    });
    const token = `static_${Date.now()}`;
    db.sessions[token] = uid;
    saveDb(db);
    const { password: _p, ...clean } = newPatUser;
    void _p;
    return { token, user: clean } as T;
  }
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = window.sessionStorage.getItem(SESSION_KEY);
    if (token) delete db.sessions[token];
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/auth/language' && method === 'PATCH') {
    if (user) {
      const target = db.users.find((u) => u.id === user.id);
      if (target) target.preferredLanguage = body.language as 'en' | 'te' | 'hi';
      saveDb(db);
    }
    return { ok: true, preferredLanguage: body.language } as T;
  }
  if (pathname === '/api/auth/otp/request') return { sent: true, message: 'Demo OTP active: 482910', demoOtpPreview: '482910' } as T;
  if (pathname === '/api/auth/otp/verify') {
    const found = db.users[0];
    const token = `static_${Date.now()}`;
    db.sessions[token] = found.id;
    saveDb(db);
    const { password: _p, ...clean } = found;
    void _p;
    return { token, user: clean } as T;
  }
  if (pathname === '/api/auth/forgot-password') return { ok: true, demoResetCode: 'CS-RESET-7741', message: 'Demo reset code prepared.' } as T;
  if (pathname === '/api/auth/reset-password') return { ok: true } as T;

  // PUBLIC
  if (pathname === '/api/specializations') {
    return {
      specializations: db.specializations.map((sp) => ({
        ...sp,
        doctor_count: db.doctors.filter((d) => d.specId === sp.id).length,
      })),
    } as T;
  }
  if (pathname === '/api/symptoms') {
    return { symptoms: db.symptoms } as T;
  }
  if (pathname === '/api/hospitals') {
    const city = url.searchParams.get('city')?.toLowerCase() || '';
    const list = db.hospitals
      .filter((h) => !city || h.city.toLowerCase() === city)
      .map((h) => ({
        ...h,
        doctor_count: db.doctors.filter((d) => d.hospitalId === h.id || d.secondHospitalId === h.id).length,
        distanceKm: 2.4,
      }));
    return { hospitals: list } as T;
  }
  if (pathname === '/api/doctors') {
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const specSlug = (url.searchParams.get('specialization') || '').toLowerCase();
    const symName = (url.searchParams.get('symptom') || '').toLowerCase();
    const city = (url.searchParams.get('city') || '').toLowerCase();
    const hospFilter = url.searchParams.get('hospitalId') || '';
    const maxFee = Number(url.searchParams.get('maxFee') || 0);
    const matchedSym = db.symptoms.find((s) => s.name.toLowerCase().includes(symName) && symName);
    const list = db.doctors
      .map((d) => {
        const sp = db.specializations.find((s) => s.id === d.specId)!;
        const h = db.hospitals.find((hp) => hp.id === d.hospitalId)!;
        const { slots } = computeSlots(db, d.id, d.hospitalId, today);
        const nextAvail = slots.find((s) => s.state === 'available');
        return {
          id: d.id,
          fullName: d.fullName,
          specializationName: sp.name,
          specializationSlug: sp.slug,
          pastelBg: sp.pastel_bg,
          accentColor: sp.accent_color,
          qualificationsSummary: d.qualificationsSummary,
          experienceYears: d.experienceYears,
          gender: d.gender,
          languages: d.languages,
          portraitUrl: d.portraitUrl,
          rating: d.rating,
          reviewCount: d.reviewCount,
          primaryHospital: h.name,
          primaryCity: h.city,
          primaryArea: h.area,
          hospitalId: h.id,
          consultationFee: d.fee,
          onlineConsultationEnabled: true,
          distanceKm: 2.1,
          nextAvailableSlot: nextAvail
            ? { date: today, startTime: String(nextAvail.startTime), hospitalId: h.id, hospitalName: h.name }
            : { date: addDays(today, 1), startTime: '09:30', hospitalId: h.id, hospitalName: h.name },
        };
      })
      .filter((d) => {
        if (q && !`${d.fullName} ${d.specializationName} ${d.primaryHospital}`.toLowerCase().includes(q)) return false;
        if (specSlug && d.specializationSlug !== specSlug) return false;
        if (matchedSym && d.specializationSlug !== matchedSym.specSlug) return false;
        if (city && d.primaryCity.toLowerCase() !== city) return false;
        if (hospFilter && d.hospitalId !== hospFilter) return false;
        if (maxFee > 0 && d.consultationFee > maxFee) return false;
        return true;
      });
    return { doctors: list, urgentWarning: matchedSym?.isUrgent ? matchedSym.emergencyGuidance : null } as T;
  }
  const docSlotsMatch = pathname.match(/^\/api\/doctors\/([^/]+)\/slots$/);
  if (docSlotsMatch) {
    const docId = docSlotsMatch[1];
    const hospitalId = url.searchParams.get('hospitalId') || db.doctors.find((d) => d.id === docId)?.hospitalId || 'hosp-01';
    const date = url.searchParams.get('date') || today;
    return computeSlots(db, docId, hospitalId, date) as T;
  }
  const docDetailMatch = pathname.match(/^\/api\/doctors\/([^/]+)$/);
  if (docDetailMatch) {
    const d = db.doctors.find((x) => x.id === docDetailMatch[1]);
    if (!d) fail(404, 'Doctor not found');
    const sp = db.specializations.find((s) => s.id === d.specId)!;
    const hIds = [d.hospitalId, ...(d.secondHospitalId ? [d.secondHospitalId] : [])];
    const affiliations = hIds.map((hid, idx) => {
      const h = db.hospitals.find((hp) => hp.id === hid)!;
      return {
        id: `aff-${d.id}-${hid}`,
        hospital_id: hid,
        hospital_name: h.name,
        address: h.address,
        area: h.area,
        city: h.city,
        pincode: h.pincode,
        hospital_phone: h.phone,
        consultation_fee: d.fee,
        online_fee: d.onlineFee,
        slot_duration_minutes: d.slotDuration,
        is_primary: idx === 0 ? 1 : 0,
      };
    });
    return {
      doctor: {
        id: d.id,
        fullName: d.fullName,
        specializationName: sp.name,
        registrationNumber: d.regNumber,
        registrationCouncil: 'Telangana & AP Medical Council',
        bio: `${d.fullName} is a senior ${sp.name} specialist with ${d.experienceYears} years of clinical experience.`,
        experienceYears: d.experienceYears,
        qualificationsSummary: d.qualificationsSummary,
        languages: d.languages,
        services: ['Comprehensive Consultation', 'Preventive Health Screening', 'Follow-up Care'],
        portraitUrl: d.portraitUrl,
        rating: d.rating,
        reviewCount: d.reviewCount,
        successRate: d.successRate,
        awardsCount: d.awardsCount,
        isVerified: true,
        onlineConsultationEnabled: true,
        affiliations,
        schedules: db.schedules.filter((s) => s.doctor_id === d.id),
        reviews: db.reviews.filter((r) => r.doctor_id === d.id),
      },
    } as T;
  }

  // APPOINTMENTS
  if (pathname === '/api/appointments' && method === 'GET') {
    if (!user) fail(401, 'Authentication required');
    const list = db.appointments
      .filter((a) => {
        if (user.role === 'patient') return a.patient_id === user.patientId;
        if (user.role === 'doctor') return a.doctor_id === user.doctorId;
        if (user.role === 'hospital') return (user.hospitalIds || []).includes(a.hospital_id);
        return true;
      })
      .map((a) => enrichAppointment(db, a));
    return { appointments: list } as T;
  }
  if (pathname === '/api/appointments/reserve' && method === 'POST') return { ok: true, expiresInSeconds: 180 } as T;
  if (pathname === '/api/appointments/waiting-list' && method === 'POST') return { ok: true, id: `wl-${Date.now()}` } as T;
  if (pathname === '/api/appointments' && method === 'POST') {
    if (!user) fail(401, 'Authentication required');
    const docId = String(body.doctorId || 'doc-01');
    const hospitalId = String(body.hospitalId || 'hosp-01');
    const slotDate = String(body.slotDate || today);
    const startTime = String(body.startTime || '10:00');
    const conflict = db.appointments.find(
      (a) => a.doctor_id === docId && a.slot_date === slotDate && a.start_time === startTime && !['cancelled', 'rescheduled', 'no_show'].includes(a.status)
    );
    if (conflict) fail(409, 'This time slot was just booked. Please pick an alternative time.');
    const doc = db.doctors.find((d) => d.id === docId)!;
    const cType = body.consultationType === 'online' ? 'online' : 'in_person';
    const fee = cType === 'online' ? doc.onlineFee : doc.fee;
    const pFee = cType === 'online' ? 29 : 19;
    const total = fee + pFee;
    const code = `CS-APT-${Math.floor(100000 + Math.random() * 899999)}`;
    const qrToken = `CARESYNC:${code}:${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    const id = `apt-${Date.now()}`;
    const targetPatId = user.role === 'patient' ? user.patientId! : String(body.patientId || 'pat-01');
    const payMethod = String(body.paymentMethod || 'upi');
    const payStatus = payMethod === 'pay_at_hospital' ? 'pay_at_hospital' : 'paid';
    db.appointments.unshift({
      id,
      appointment_code: code,
      patient_id: targetPatId,
      family_member_id: (body.familyMemberId as string | null) ?? null,
      doctor_id: docId,
      hospital_id: hospitalId,
      consultation_type: cType,
      booking_source: user.role === 'patient' ? 'online' : 'walk_in',
      slot_date: slotDate,
      start_time: startTime,
      end_time: minsToTime(timeToMins(startTime) + doc.slotDuration),
      status: 'confirmed',
      reason_for_visit: String(body.reasonForVisit || 'General Consultation'),
      qr_token: qrToken,
      consultation_fee: fee,
      platform_fee: pFee,
      total_amount: total,
      payment_status: payStatus,
    });
    const payId = `pay-${Date.now()}`;
    const txRef = `TXN-${Math.floor(100000 + Math.random() * 899999)}`;
    db.payments.unshift({
      id: payId,
      transaction_ref: txRef,
      appointment_id: id,
      patient_id: targetPatId,
      hospital_id: hospitalId,
      amount: total,
      payment_method: payMethod,
      status: payStatus === 'paid' ? 'paid' : 'pending',
      paid_at: payStatus === 'paid' ? new Date().toISOString() : null,
    });
    db.invoices.unshift({
      id: `inv-${Date.now()}`,
      invoice_number: `INV-${Math.floor(100000 + Math.random() * 899999)}`,
      payment_id: payId,
      appointment_id: id,
      patient_id: targetPatId,
      hospital_id: hospitalId,
      subtotal: fee,
      platform_fee: pFee,
      discount: 0,
      total,
      issued_at: new Date().toISOString(),
    });
    saveDb(db);
    return { ok: true, appointmentId: id, appointmentCode: code, qrToken, totalAmount: total, paymentStatus: payStatus } as T;
  }
  const aptActionMatch = pathname.match(/^\/api\/appointments\/([^/]+)\/(cancel|reschedule|status)$/);
  if (aptActionMatch) {
    const [, aptId, act] = aptActionMatch;
    const apt = db.appointments.find((a) => a.id === aptId);
    if (!apt) fail(404, 'Appointment not found');
    if (act === 'cancel') {
      apt.status = 'cancelled';
      db.queues = db.queues.filter((q) => q.appointment_id !== apt.id);
      saveDb(db);
      return { ok: true, status: 'cancelled' } as T;
    }
    if (act === 'reschedule') {
      apt.status = 'rescheduled';
      db.queues = db.queues.filter((q) => q.appointment_id !== apt.id);
      const newApt = await staticDemoRequest<{ appointmentId: string; appointmentCode: string }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: apt.patient_id,
          doctorId: apt.doctor_id,
          hospitalId: apt.hospital_id,
          consultationType: apt.consultation_type,
          slotDate: body.slotDate,
          startTime: body.startTime,
          reasonForVisit: apt.reason_for_visit,
          paymentMethod: 'pay_at_hospital',
        }),
      });
      saveDb(db);
      return { ok: true, newAppointment: newApt } as T;
    }
    if (act === 'status') {
      apt.status = String(body.status || apt.status);
      const q = db.queues.find((x) => x.appointment_id === apt.id);
      if (q) {
        if (apt.status === 'completed') q.queue_status = 'completed';
        if (apt.status === 'in_consultation') q.queue_status = 'in_consultation';
        if (apt.status === 'no_show') q.queue_status = 'absent';
      }
      saveDb(db);
      return { ok: true, status: apt.status } as T;
    }
  }
  const aptGetMatch = pathname.match(/^\/api\/appointments\/([^/]+)$/);
  if (aptGetMatch && method === 'GET') {
    const apt = db.appointments.find((a) => a.id === aptGetMatch[1]);
    if (!apt) fail(404, 'Appointment not found');
    const enriched = enrichAppointment(db, apt);
    const ahead = db.queues.filter(
      (q) => q.hospital_id === apt.hospital_id && q.doctor_id === apt.doctor_id && q.queue_date === apt.slot_date && ['waiting', 'called'].includes(q.queue_status) && q.token_number < (enriched.token_number || 0)
    ).length;
    return {
      appointment: enriched,
      history: [],
      queueSummary: enriched.token_number
        ? { yourToken: enriched.token_number, currentlyConsultingToken: null, patientsAhead: ahead, estimatedWaitMinutes: ahead * 12, isEstimate: true }
        : null,
    } as T;
  }

  // CLINICAL
  if (pathname === '/api/clinical/family') {
    if (method === 'GET') return { members: db.familyMembers } as T;
    if (method === 'POST') {
      const m = {
        id: `fam-${Date.now()}`,
        patient_id: user?.patientId || 'pat-01',
        full_name: String(body.fullName || ''),
        relationship: String(body.relationship || 'Family'),
        date_of_birth: (body.dateOfBirth as string) || null,
        gender: String(body.gender || 'Female'),
        blood_group: String(body.bloodGroup || 'O+'),
        phone: String(body.phone || ''),
        medical_notes: String(body.medicalNotes || ''),
      };
      db.familyMembers.push(m);
      saveDb(db);
      return { id: m.id, ok: true } as T;
    }
  }
  if (pathname === '/api/clinical/prescriptions') {
    if (user?.role === 'hospital') fail(403, 'Hospital & reception staff cannot access or edit prescriptions.');
    if (method === 'GET') {
      const list = db.prescriptions
        .filter((rx) => (user?.role === 'patient' ? rx.patient_id === user.patientId : rx.doctor_id === user?.doctorId))
        .map((rx) => {
          const doc = db.doctors.find((d) => d.id === rx.doctor_id);
          const sp = db.specializations.find((s) => s.id === doc?.specId);
          const pat = db.patients.find((p) => p.id === rx.patient_id);
          const hosp = db.hospitals.find((h) => h.id === rx.hospital_id);
          return {
            ...rx,
            doctor_name: doc?.fullName || 'Doctor',
            doctor_reg: doc?.regNumber || '',
            specialization_name: sp?.name || 'Cardiology',
            patient_name: pat?.full_name || 'Patient',
            patient_code: pat?.patient_code || 'CS-PAT',
            hospital_name: hosp?.name || 'Hospital',
            hospital_address: hosp?.address || '',
            hospital_city: hosp?.city || '',
            hospital_phone: hosp?.phone || '',
          };
        });
      return { prescriptions: list } as T;
    }
    if (method === 'POST') {
      if (user?.role !== 'doctor') fail(403, 'Only authorized doctors can issue prescriptions.');
      const apt = db.appointments.find((a) => a.id === body.appointmentId);
      if (!apt) fail(404, 'Appointment not found');
      const code = `CS-RX-${Math.floor(100000 + Math.random() * 899999)}`;
      const meds = Array.isArray(body.medicines)
        ? body.medicines.map((m: Record<string, unknown>) => ({
            medicine_name: String(m.medicineName || ''),
            strength: String(m.strength || ''),
            dosage: String(m.dosage || ''),
            frequency: String(m.frequency || ''),
            morning_dose: m.morningDose ? 1 : 0,
            afternoon_dose: m.afternoonDose ? 1 : 0,
            night_dose: m.nightDose ? 1 : 0,
            food_timing: String(m.foodTiming || 'after_food'),
            duration_days: Number(m.durationDays || 5),
            quantity: String(m.quantity || '10 Tablets'),
            instructions: String(m.instructions || ''),
          }))
        : [];
      db.prescriptions.unshift({
        id: `rx-${Date.now()}`,
        prescription_code: code,
        appointment_id: apt.id,
        doctor_id: user.doctorId || 'doc-01',
        patient_id: apt.patient_id,
        hospital_id: apt.hospital_id,
        status: 'finalized',
        complaints: String(body.complaints || ''),
        observations: String(body.observations || ''),
        diagnosis: String(body.diagnosis || ''),
        recommended_lab_tests: Array.isArray(body.recommendedLabTests) ? (body.recommendedLabTests as string[]) : [],
        general_advice: String(body.generalAdvice || ''),
        follow_up_date: String(body.followUpDate || ''),
        doctor_signature: `${user.fullName} (Reg: TSMC-48219)`,
        issued_at: new Date().toISOString(),
        medicines: meds,
      });
      apt.status = 'completed';
      const q = db.queues.find((x) => x.appointment_id === apt.id);
      if (q) q.queue_status = 'completed';
      saveDb(db);
      return { id: code, prescriptionCode: code, ok: true } as T;
    }
  }
  if (pathname === '/api/clinical/records') {
    if (user?.role === 'hospital') fail(403, 'Hospital & reception staff cannot access private clinical records.');
    if (method === 'GET') return { records: db.records } as T;
    if (method === 'POST') {
      const r = {
        id: `rec-${Date.now()}`,
        patient_id: user?.patientId || 'pat-01',
        category: String(body.category || 'other'),
        title: String(body.title || 'Uploaded Record'),
        record_date: String(body.recordDate || today),
        hospital_name: String(body.hospitalName || 'Self Uploaded'),
        doctor_name: String(body.doctorName || ''),
        file_name: String(body.fileName || 'record.pdf'),
        family_member_name: null,
      };
      db.records.unshift(r);
      saveDb(db);
      return { id: r.id, ok: true } as T;
    }
  }
  if (pathname === '/api/clinical/consents') {
    if (method === 'GET') return { consents: db.consents } as T;
    return { ok: true } as T;
  }
  if (pathname === '/api/clinical/reviews' && method === 'POST') {
    const apt = db.appointments.find((a) => a.id === body.appointmentId);
    if (!apt) fail(400, 'Invalid appointment');
    const doc = db.doctors.find((d) => d.id === apt.doctor_id);
    const h = db.hospitals.find((hp) => hp.id === apt.hospital_id);
    db.reviews.unshift({
      id: `rev-${Date.now()}`,
      appointment_id: apt.id,
      doctor_id: apt.doctor_id,
      doctor_name: doc?.fullName || 'Doctor',
      hospital_name: h?.name || 'Hospital',
      patient_name: user?.fullName || 'Patient',
      rating: Number(body.rating || 5),
      comment: String(body.comment || ''),
      moderation_status: 'published',
      created_at: new Date().toISOString(),
    });
    saveDb(db);
    return { id: `rev-${Date.now()}`, ok: true } as T;
  }

  // OPERATIONS (NOTIFICATIONS, DOCTOR, HOSPITAL, QUEUE, SERVICES)
  if (pathname === '/api/ops/notifications') {
    const mine = db.notifications.filter((n) => n.user_id === user?.id);
    return { notifications: mine, unreadCount: mine.filter((n) => n.is_read === 0).length } as T;
  }
  if (pathname === '/api/ops/notifications/mark-read') {
    db.notifications.filter((n) => n.user_id === user?.id).forEach((n) => (n.is_read = 1));
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/notifications/preferences') return { ok: true } as T;

  if (pathname === '/api/ops/doctor/overview') {
    const docId = user?.doctorId || 'doc-01';
    const doc = db.doctors.find((d) => d.id === docId)!;
    const myApts = db.appointments.filter((a) => a.doctor_id === docId);
    const myQueue = db.queues
      .filter((q) => q.doctor_id === docId && q.queue_date === today)
      .map((q) => {
        const apt = enrichAppointment(db, db.appointments.find((a) => a.id === q.appointment_id)!);
        return { ...q, ...apt, id: q.id };
      });
    return {
      stats: {
        today_count: myApts.filter((a) => a.slot_date === today && !['cancelled', 'rescheduled'].includes(a.status)).length,
        upcoming_count: myApts.filter((a) => a.slot_date > today && a.status === 'confirmed').length,
        waiting_count: myApts.filter((a) => a.slot_date === today && a.status === 'waiting').length,
        completed_count: myApts.filter((a) => a.status === 'completed').length,
        cancelled_count: myApts.filter((a) => a.status === 'cancelled').length,
        total_patients: new Set(myApts.map((a) => a.patient_id)).size,
        total_earnings: myApts.filter((a) => a.status === 'completed').reduce((s, a) => s + a.consultation_fee, 0),
        follow_up_count: db.prescriptions.filter((p) => p.doctor_id === docId).length,
      },
      affiliations: [doc.hospitalId, ...(doc.secondHospitalId ? [doc.secondHospitalId] : [])].map((hid) => {
        const h = db.hospitals.find((hp) => hp.id === hid)!;
        return { id: `aff-${doc.id}-${hid}`, hospital_id: hid, hospital_name: h.name, city: h.city, consultation_fee: doc.fee, online_fee: doc.onlineFee, slot_duration_minutes: doc.slotDuration };
      }),
      schedules: db.schedules.filter((s) => s.doctor_id === docId),
      exceptions: db.exceptions.filter((e) => e.doctor_id === docId),
      queue: myQueue,
      patients: db.patients.map((p) => ({ ...p, last_visit: today })),
    } as T;
  }
  if (pathname === '/api/ops/doctor/schedule' && method === 'POST') {
    db.schedules.push({
      id: `sched-${Date.now()}`,
      affiliation_id: String(body.affiliationId || ''),
      doctor_id: user?.doctorId || 'doc-01',
      hospital_id: 'hosp-01',
      day_of_week: Number(body.dayOfWeek || 1),
      start_time: String(body.startTime || '09:00'),
      end_time: String(body.endTime || '13:00'),
      consultation_mode: 'both',
      is_active: 1,
    });
    saveDb(db);
    return { ok: true, id: `sched-${Date.now()}` } as T;
  }
  if (pathname === '/api/ops/doctor/exceptions' && method === 'POST') {
    db.exceptions.push({
      id: `exc-${Date.now()}`,
      doctor_id: user?.doctorId || 'doc-01',
      hospital_id: (body.hospitalId as string) || null,
      exception_date: String(body.exceptionDate || today),
      exception_type: String(body.exceptionType || 'blocked'),
      reason: String(body.reason || ''),
    });
    saveDb(db);
    return { ok: true, id: `exc-${Date.now()}` } as T;
  }

  // HOSPITAL UNIFIED OPERATIONS
  if (pathname === '/api/ops/hospital/workspace' || pathname === '/api/ops/reception/workspace') {
    const hospitalId = user?.hospitalIds?.[0] || 'hosp-01';
    const apts = db.appointments.filter((a) => a.hospital_id === hospitalId && a.slot_date === today).map((a) => enrichAppointment(db, a));
    const qList = db.queues
      .filter((q) => q.hospital_id === hospitalId && q.queue_date === today)
      .map((q) => {
        const a = enrichAppointment(db, db.appointments.find((x) => x.id === q.appointment_id)!);
        return { ...q, appointment_code: a.appointment_code, start_time: a.start_time, appointment_status: a.status, patient_name: a.patient_name, patient_code: a.patient_code, doctor_name: a.doctor_name, specialization_name: a.specialization_name };
      });
    const docs = db.doctors
      .filter((d) => d.hospitalId === hospitalId || d.secondHospitalId === hospitalId)
      .map((d) => ({ id: d.id, full_name: d.fullName, specialization_name: db.specializations.find((s) => s.id === d.specId)?.name || '', consultation_fee: d.fee, online_fee: d.onlineFee, slot_duration_minutes: d.slotDuration }));
    return {
      hospitalId,
      today,
      appointments: apts,
      queue: qList,
      doctors: docs,
      patients: db.patients.map((p) => ({ ...p, hospital_visits: db.appointments.filter((a) => a.patient_id === p.id && a.hospital_id === hospitalId).length })),
    } as T;
  }
  if (pathname === '/api/ops/hospital/patients' && method === 'GET') {
    if (!hasPerm(user, 'patients.manage')) fail(403, 'Insufficient hospital permissions');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    return {
      patients: db.patients
        .filter((p) => !q || `${p.full_name} ${p.patient_code} ${p.phone} ${p.email}`.toLowerCase().includes(q))
        .map((p) => ({ ...p, hospital_visits: db.appointments.filter((a) => a.patient_id === p.id).length })),
    } as T;
  }
  if ((pathname === '/api/ops/hospital/patients' || pathname === '/api/ops/reception/patients') && method === 'POST') {
    if (!hasPerm(user, 'patients.manage')) fail(403, 'Insufficient hospital permissions');
    const pid = `pat-${Date.now()}`;
    const pCode = `CS-PAT-${Math.floor(100000 + Math.random() * 899999)}`;
    db.patients.unshift({
      id: pid,
      user_id: `user-${Date.now()}`,
      patient_code: pCode,
      full_name: String(body.fullName || 'Walk-in Patient'),
      phone: String(body.phone || ''),
      email: String(body.email || `walkin.${Date.now()}@caresync.demo`),
      gender: String(body.gender || 'Female'),
      blood_group: String(body.bloodGroup || 'O+'),
      city: String(body.city || 'Hyderabad'),
      date_of_birth: String(body.dateOfBirth || ''),
    });
    saveDb(db);
    return { patientId: pid, patientCode: pCode, fullName: String(body.fullName) } as T;
  }
  if (pathname === '/api/ops/queue/check-in' && method === 'POST') {
    if (!hasPerm(user, 'checkin.manage')) fail(403, 'Insufficient hospital permissions');
    const apt = db.appointments.find(
      (a) => a.id === body.appointmentId || a.qr_token === body.qrToken || a.appointment_code.toUpperCase() === String(body.appointmentCode || '').toUpperCase()
    );
    if (!apt) fail(404, 'No matching appointment found for check-in.');
    const existing = db.queues.find((q) => q.appointment_id === apt.id);
    if (existing) return { ok: true, tokenNumber: existing.token_number, alreadyCheckedIn: true } as T;
    const maxTok = Math.max(0, ...db.queues.filter((q) => q.hospital_id === apt.hospital_id && q.doctor_id === apt.doctor_id && q.queue_date === apt.slot_date).map((q) => q.token_number));
    const tokenNumber = maxTok + 1;
    db.queues.push({ id: `q-${Date.now()}`, appointment_id: apt.id, hospital_id: apt.hospital_id, doctor_id: apt.doctor_id, queue_date: apt.slot_date, token_number: tokenNumber, queue_status: 'waiting', estimated_wait_minutes: 12 });
    apt.status = 'waiting';
    saveDb(db);
    return { ok: true, tokenNumber, estimatedWaitMinutes: 12 } as T;
  }
  const qActionMatch = pathname.match(/^\/api\/ops\/queue\/([^/]+)\/action$/);
  if (qActionMatch && method === 'POST') {
    const q = db.queues.find((x) => x.id === qActionMatch[1]);
    if (!q) fail(404, 'Queue entry not found');
    const apt = db.appointments.find((a) => a.id === q.appointment_id);
    const act = String(body.action || '');
    if (act === 'call_next') q.queue_status = 'called';
    else if (act === 'start_consultation') {
      q.queue_status = 'in_consultation';
      if (apt) apt.status = 'in_consultation';
    } else if (act === 'complete') {
      q.queue_status = 'completed';
      if (apt) apt.status = 'completed';
    } else if (act === 'skip') q.queue_status = 'skipped';
    else if (act === 'update_wait') q.estimated_wait_minutes = Number(body.estimatedWaitMinutes || q.estimated_wait_minutes);
    saveDb(db);
    return { ok: true, queueStatus: q.queue_status } as T;
  }
  if (pathname === '/api/ops/payments/collect' && method === 'POST') {
    if (!hasPerm(user, 'billing.manage')) fail(403, 'Insufficient hospital permissions');
    const apt = db.appointments.find((a) => a.id === body.appointmentId);
    if (!apt) fail(404, 'Appointment not found');
    apt.payment_status = 'paid';
    const pay = db.payments.find((p) => p.appointment_id === apt.id);
    if (pay) {
      pay.status = 'paid';
      pay.payment_method = String(body.paymentMethod || 'cash');
      pay.paid_at = new Date().toISOString();
    }
    saveDb(db);
    return { ok: true, paymentStatus: 'paid' } as T;
  }
  if (pathname === '/api/ops/hospital/overview') {
    const hospitalId = user?.hospitalIds?.[0] || 'hosp-01';
    const hosp = db.hospitals.find((h) => h.id === hospitalId)!;
    const hApts = db.appointments.filter((a) => a.hospital_id === hospitalId);
    const hDocs = db.doctors
      .filter((d) => d.hospitalId === hospitalId || d.secondHospitalId === hospitalId)
      .map((d) => ({
        id: d.id,
        affiliation_id: `aff-${d.id}-${hospitalId}`,
        full_name: d.fullName,
        email: d.email,
        qualifications_summary: d.qualificationsSummary,
        specialization_name: db.specializations.find((s) => s.id === d.specId)?.name || '',
        department_id: d.deptId,
        department_name: db.departments.find((dp) => dp.id === d.deptId)?.name || 'General OPD',
        consultation_fee: d.fee,
        online_fee: d.onlineFee,
        slot_duration_minutes: d.slotDuration,
        travel_buffer_minutes: 30,
        rating: d.rating,
        is_verified: 1,
        affiliation_active: 1,
      }));
    const deptStats = db.specializations
      .map((sp) => {
        const count = hApts.filter((a) => db.doctors.find((d) => d.id === a.doctor_id)?.specId === sp.id).length;
        return { department: sp.name, appointments: count, revenue: count * 750 };
      })
      .filter((x) => x.appointments > 0);
    return {
      hospital: hosp,
      branches: db.branches.filter((b) => b.hospital_id === hospitalId),
      departments: db.departments
        .filter((dp) => dp.hospital_id === hospitalId)
        .map((dp) => ({ ...dp, doctor_count: hDocs.filter((d) => d.department_id === dp.id).length })),
      doctors: hDocs,
      availableDoctors: db.doctors
        .filter((d) => d.hospitalId !== hospitalId && d.secondHospitalId !== hospitalId)
        .map((d) => ({ id: d.id, full_name: d.fullName, specialization_name: db.specializations.find((s) => s.id === d.specId)?.name || '', qualifications_summary: d.qualificationsSummary })),
      schedules: db.schedules
        .filter((s) => s.hospital_id === hospitalId)
        .map((s) => {
          const d = db.doctors.find((doc) => doc.id === s.doctor_id);
          return { ...s, doctor_name: d?.fullName || 'Doctor', specialization_name: db.specializations.find((sp) => sp.id === d?.specId)?.name || '', break_start: null, break_end: null };
        }),
      exceptions: db.exceptions.map((e) => ({ ...e, doctor_name: db.doctors.find((d) => d.id === e.doctor_id)?.fullName || 'Doctor' })),
      staff: hasPerm(user, 'staff.manage') ? db.staff.filter((s) => s.hospital_id === hospitalId) : [],
      metrics: {
        today_appointments: hApts.filter((a) => a.slot_date === today && !['cancelled', 'rescheduled'].includes(a.status)).length,
        walk_in_today: hApts.filter((a) => a.slot_date === today && a.booking_source === 'walk_in').length,
        online_today: hApts.filter((a) => a.slot_date === today && a.booking_source === 'online').length,
        waiting_now: hApts.filter((a) => a.slot_date === today && a.status === 'waiting').length,
        completed_total: hApts.filter((a) => a.status === 'completed').length,
        cancelled_total: hApts.filter((a) => a.status === 'cancelled').length,
        no_show_total: hApts.filter((a) => a.status === 'no_show').length,
        daily_revenue: hApts.filter((a) => a.slot_date === today && a.payment_status === 'paid').reduce((s, a) => s + a.total_amount, 0),
        monthly_revenue: hApts.filter((a) => a.payment_status === 'paid').reduce((s, a) => s + a.total_amount, 0),
      },
      deptStats,
      analytics: {
        dailyTrend: [
          { date: addDays(today, -2), appointments: 4, walk_ins: 1, online: 3, revenue: 2950 },
          { date: addDays(today, -1), appointments: 6, walk_ins: 2, online: 4, revenue: 4580 },
          { date: today, appointments: hApts.filter((a) => a.slot_date === today).length, walk_ins: 1, online: 1, revenue: 1638 },
        ],
        statusBreakdown: [],
      },
      payments: db.payments.map((p) => {
        const a = db.appointments.find((x) => x.id === p.appointment_id);
        const pat = db.patients.find((x) => x.id === p.patient_id);
        return { ...p, appointment_code: a?.appointment_code || null, slot_date: a?.slot_date || null, start_time: a?.start_time || null, patient_name: pat?.full_name || 'Patient' };
      }),
      invoices: db.invoices.map((inv) => {
        const pay = db.payments.find((p) => p.id === inv.payment_id);
        const a = db.appointments.find((x) => x.id === inv.appointment_id);
        const pat = db.patients.find((x) => x.id === inv.patient_id);
        const doc = db.doctors.find((x) => x.id === a?.doctor_id);
        return { ...inv, transaction_ref: pay?.transaction_ref || 'TXN', payment_method: pay?.payment_method || 'upi', payment_status: pay?.status || 'paid', appointment_code: a?.appointment_code || null, slot_date: a?.slot_date || null, start_time: a?.start_time || null, consultation_type: a?.consultation_type || 'in_person', patient_name: pat?.full_name || 'Patient', patient_code: pat?.patient_code || '', doctor_name: doc?.fullName || null, hospital_name: hosp.name };
      }),
      settings: db.hospitalSettings[hospitalId] || {},
      permissions: user?.hospitalPermissions || [],
      staffRole: user?.hospitalStaffRole || 'receptionist',
    } as T;
  }
  if (pathname === '/api/ops/hospital/profile' && method === 'PATCH') {
    if (!hasPerm(user, 'profile.manage')) fail(403, 'Insufficient permissions');
    const h = db.hospitals.find((x) => x.id === body.hospitalId);
    if (h) Object.assign(h, { name: body.name ?? h.name, tagline: body.tagline ?? h.tagline, phone: body.phone ?? h.phone, emergency_phone: body.emergencyPhone ?? h.emergency_phone, address: body.address ?? h.address, area: body.area ?? h.area, city: body.city ?? h.city, pincode: body.pincode ?? h.pincode, is_emergency_available: body.isEmergencyAvailable ? 1 : 0 });
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/settings' && method === 'PUT') {
    if (!hasPerm(user, 'settings.manage')) fail(403, 'Insufficient permissions');
    db.hospitalSettings[String(body.hospitalId || 'hosp-01')] = (body.settings as Record<string, unknown>) || {};
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/departments' && method === 'POST') {
    if (!hasPerm(user, 'departments.manage')) fail(403, 'Insufficient permissions');
    const id = `dept-${Date.now()}`;
    db.departments.push({ id, hospital_id: String(body.hospitalId), specialization_id: null, specialization_name: null, name: String(body.name), floor: String(body.floor || 'Floor 1'), is_active: 1 });
    saveDb(db);
    return { id, ok: true } as T;
  }
  const depPatch = pathname.match(/^\/api\/ops\/hospital\/departments\/([^/]+)$/);
  if (depPatch && method === 'PATCH') {
    if (!hasPerm(user, 'departments.manage')) fail(403, 'Insufficient permissions');
    const dep = db.departments.find((d) => d.id === depPatch[1]);
    if (dep && body.isActive !== undefined) dep.is_active = body.isActive ? 1 : 0;
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/branches' && method === 'POST') {
    if (!hasPerm(user, 'branches.manage')) fail(403, 'Insufficient permissions');
    const id = `branch-${Date.now()}`;
    db.branches.push({ id, hospital_id: String(body.hospitalId), name: String(body.name), address: String(body.address), area: String(body.area), city: String(body.city || 'Hyderabad'), state: 'Telangana', pincode: String(body.pincode || '500032'), phone: String(body.phone || ''), is_main_branch: 0, is_active: 1 });
    saveDb(db);
    return { id, ok: true } as T;
  }
  const branchPatch = pathname.match(/^\/api\/ops\/hospital\/branches\/([^/]+)$/);
  if (branchPatch && method === 'PATCH') {
    if (!hasPerm(user, 'branches.manage')) fail(403, 'Insufficient permissions');
    const br = db.branches.find((b) => b.id === branchPatch[1]);
    if (br && body.isActive !== undefined) br.is_active = body.isActive ? 1 : 0;
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/affiliation-fee' && method === 'PATCH') {
    if (!hasPerm(user, 'doctors.manage')) fail(403, 'Insufficient permissions');
    const doc = db.doctors.find((d) => d.id === body.doctorId);
    if (doc && body.consultationFee) {
      doc.fee = Number(body.consultationFee);
      doc.onlineFee = Number(body.onlineFee || Math.max(300, doc.fee - 150));
    }
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/affiliations' && method === 'POST') {
    if (!hasPerm(user, 'doctors.manage')) fail(403, 'Insufficient permissions');
    const doc = db.doctors.find((d) => d.id === body.doctorId);
    if (doc) doc.secondHospitalId = String(body.hospitalId);
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/schedules' && method === 'POST') {
    if (!hasPerm(user, 'schedules.manage')) fail(403, 'Insufficient permissions');
    const id = `sched-${Date.now()}`;
    const doc = db.doctors.find((d) => `aff-${d.id}-${body.hospitalId}` === body.affiliationId) || db.doctors[0];
    db.schedules.push({ id, affiliation_id: String(body.affiliationId), doctor_id: doc.id, hospital_id: String(body.hospitalId), day_of_week: Number(body.dayOfWeek), start_time: String(body.startTime), end_time: String(body.endTime), consultation_mode: String(body.consultationMode || 'both'), is_active: 1 });
    saveDb(db);
    return { id, ok: true } as T;
  }
  const schedDel = pathname.match(/^\/api\/ops\/hospital\/schedules\/([^/]+)$/);
  if (schedDel && method === 'DELETE') {
    if (!hasPerm(user, 'schedules.manage')) fail(403, 'Insufficient permissions');
    db.schedules = db.schedules.filter((s) => s.id !== schedDel[1]);
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/schedules/exceptions' && method === 'POST') {
    if (!hasPerm(user, 'schedules.manage')) fail(403, 'Insufficient permissions');
    db.exceptions.push({ id: `exc-${Date.now()}`, doctor_id: String(body.doctorId), hospital_id: String(body.hospitalId), exception_date: String(body.exceptionDate), exception_type: String(body.exceptionType || 'blocked'), reason: String(body.reason || '') });
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/ops/hospital/staff' && method === 'POST') {
    if (!hasPerm(user, 'staff.manage')) fail(403, 'Insufficient permissions');
    const sid = `staff-${Date.now()}`;
    const uid = `user-${Date.now()}`;
    const role = String(body.staffRole || 'receptionist') as 'hospital_admin' | 'receptionist' | 'staff';
    const perms = role === 'hospital_admin' ? ['*'] : Array.isArray(body.permissions) ? (body.permissions as string[]) : [...RECEPTION_PERMS];
    db.users.push({ id: uid, email: String(body.email).toLowerCase(), password: String(body.password || 'Staff@123'), phone: String(body.phone || ''), fullName: String(body.fullName), role: 'hospital', avatarUrl: null, preferredLanguage: 'en', isDemo: true, hospitalIds: [String(body.hospitalId)], hospitalStaffRole: role, hospitalPermissions: perms });
    db.staff.push({ id: sid, user_id: uid, hospital_id: String(body.hospitalId), branch_id: (body.branchId as string) || null, branch_name: 'Banjara Hills Main Wing', full_name: String(body.fullName), email: String(body.email).toLowerCase(), phone: String(body.phone || ''), staff_role: role, permissions: perms, is_active: 1 });
    saveDb(db);
    return { id: sid, ok: true } as T;
  }
  const staffPatch = pathname.match(/^\/api\/ops\/hospital\/staff\/([^/]+)$/);
  if (staffPatch && method === 'PATCH') {
    if (!hasPerm(user, 'staff.manage')) fail(403, 'Insufficient permissions');
    const st = db.staff.find((s) => s.id === staffPatch[1]);
    if (st) {
      if (body.staffRole) st.staff_role = String(body.staffRole);
      if (Array.isArray(body.permissions)) st.permissions = st.staff_role === 'hospital_admin' ? ['*'] : (body.permissions as string[]);
      if (body.isActive !== undefined) st.is_active = body.isActive ? 1 : 0;
      const u = db.users.find((x) => x.id === st.user_id);
      if (u) {
        u.hospitalStaffRole = st.staff_role as AuthUser['hospitalStaffRole'];
        u.hospitalPermissions = st.permissions;
      }
    }
    saveDb(db);
    return { ok: true } as T;
  }

  // LABS & PHARMACY & RAZORPAY DEMO
  if (pathname === '/api/ops/payments/razorpay/create-order') return { orderId: `order_demo_${Date.now()}`, amountPaise: 50000, currency: 'INR', keyId: 'rzp_test_demo', mode: 'demo_test' } as T;
  if (pathname === '/api/ops/payments/razorpay/verify') return { verified: true, mode: 'demo_test' } as T;
  if (pathname === '/api/ops/services/labs') return { tests: db.labTests, bookings: db.labBookings } as T;
  if (pathname === '/api/ops/services/labs/book' && method === 'POST') {
    const code = `CS-LAB-${Math.floor(100 + Math.random() * 899)}`;
    const t = db.labTests.find((x) => x.id === body.labTestId);
    db.labBookings.unshift({ id: `lb-${Date.now()}`, booking_code: code, test_name: t?.test_name || 'Lab Panel', diagnostic_centre_name: t?.diagnostic_centre_name || 'Diagnostics', booking_date: body.bookingDate, booking_time: body.bookingTime, collection_type: body.collectionType, status: 'scheduled' });
    saveDb(db);
    return { id: code, bookingCode: code, ok: true } as T;
  }
  if (pathname === '/api/ops/services/pharmacy') return { pharmacies: db.pharmacies, orders: db.medicineOrders } as T;
  if (pathname === '/api/ops/services/pharmacy/order' && method === 'POST') {
    const code = `CS-MED-${Math.floor(100 + Math.random() * 899)}`;
    const ph = db.pharmacies.find((x) => x.id === body.pharmacyId);
    const rx = db.prescriptions.find((x) => x.id === body.prescriptionId);
    db.medicineOrders.unshift({ id: `mo-${Date.now()}`, order_code: code, pharmacy_name: ph?.name || 'Pharmacy', prescription_code: rx?.prescription_code || 'CS-RX', total_amount: 370, verification_status: 'pending_verification', order_status: 'requested' });
    saveDb(db);
    return { id: code, orderCode: code, ok: true } as T;
  }

  // SUPER ADMIN
  if (pathname === '/api/admin/overview') {
    return {
      kpis: {
        total_hospitals: db.hospitals.length,
        active_hospitals: db.hospitals.filter((h) => h.verification_status === 'approved').length,
        pending_approvals: db.hospitals.filter((h) => h.verification_status === 'pending').length,
        total_doctors: db.doctors.length,
        total_patients: db.patients.length,
        total_appointments: db.appointments.length,
        completed_consultations: db.appointments.filter((a) => a.status === 'completed').length,
        gross_payment_volume: db.payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0),
        platform_revenue: Math.round(db.payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount * 0.05, 0)),
      },
      hospitals: db.hospitals.map((h) => ({ ...h, plan_name: 'Hospital Enterprise Pro', doctor_count: db.doctors.filter((d) => d.hospitalId === h.id || d.secondHospitalId === h.id).length, appointment_count: db.appointments.filter((a) => a.hospital_id === h.id).length })),
      doctors: db.doctors.map((d) => ({ id: d.id, user_id: `u-${d.id}`, full_name: d.fullName, email: d.email, specialization_name: db.specializations.find((s) => s.id === d.specId)?.name || '', registration_number: d.regNumber, is_verified: 1, is_active: 1 })),
      specializations: db.specializations,
      plans: db.plans,
      reviews: db.reviews,
      tickets: db.tickets,
      auditLogs: [{ id: 'al-1', actor_name: 'RamReddy Caresync', actor_role: 'system', action: 'STATIC_DEMO_ACTIVE', entity_type: 'platform', created_at: new Date().toISOString() }],
      monthlyGrowth: [
        { date: addDays(today, -2), bookings: 4, revenue: 2950 },
        { date: addDays(today, -1), bookings: 6, revenue: 4580 },
        { date: today, bookings: db.appointments.filter((a) => a.slot_date === today).length, revenue: 1638 },
      ],
    } as T;
  }
  const admHosp = pathname.match(/^\/api\/admin\/hospitals\/([^/]+)\/status$/);
  if (admHosp) {
    const h = db.hospitals.find((x) => x.id === admHosp[1]);
    if (h) h.verification_status = String(body.status || 'approved');
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/api/admin/specializations' && method === 'POST') {
    db.specializations.push({ id: `spec-${Date.now()}`, name: String(body.name), slug: String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'), icon_key: 'stethoscope', pastel_bg: '#EDE5FF', accent_color: '#7C3AED', is_active: 1 });
    saveDb(db);
    return { ok: true } as T;
  }
  const admSpec = pathname.match(/^\/api\/admin\/specializations\/([^/]+)$/);
  if (admSpec && method === 'PATCH') {
    const sp = db.specializations.find((x) => x.id === admSpec[1]);
    if (sp && body.isActive !== undefined) sp.is_active = body.isActive ? 1 : 0;
    saveDb(db);
    return { ok: true } as T;
  }
  const admTicket = pathname.match(/^\/api\/admin\/tickets\/([^/]+)$/);
  if (admTicket && method === 'PATCH') {
    const tk = db.tickets.find((x) => x.id === admTicket[1]);
    if (tk) tk.status = String(body.status || 'resolved');
    saveDb(db);
    return { ok: true } as T;
  }
  if (pathname.startsWith('/api/admin/')) return { ok: true } as T;

  return {} as T;
}
