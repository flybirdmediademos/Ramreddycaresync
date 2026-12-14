export interface HospitalProfile {
  id: string;
  name: string;
  tagline: string | null;
  phone: string;
  emergency_phone: string | null;
  email: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  is_emergency_available: number;
  working_hours_json: string;
}

export interface HospitalBranch {
  id: string;
  name: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  is_main_branch: number;
  is_active: number;
}

export interface HospitalDepartment {
  id: string;
  name: string;
  floor: string;
  specialization_id: string | null;
  specialization_name: string | null;
  doctor_count: number;
  is_active: number;
}

export interface HospitalDoctor {
  id: string;
  affiliation_id: string;
  full_name: string;
  email: string;
  qualifications_summary: string;
  specialization_name: string;
  department_id: string | null;
  department_name: string | null;
  consultation_fee: number;
  online_fee: number;
  slot_duration_minutes: number;
  travel_buffer_minutes: number;
  rating: number;
  is_verified: number;
  affiliation_active: number;
}

export interface AvailablePlatformDoctor {
  id: string;
  full_name: string;
  specialization_name: string;
  qualifications_summary: string;
}

export interface HospitalScheduleRow {
  id: string;
  affiliation_id: string;
  doctor_id: string;
  doctor_name: string;
  specialization_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  break_start: string | null;
  break_end: string | null;
  consultation_mode: string;
  is_active: number;
}

export interface HospitalScheduleException {
  id: string;
  doctor_id: string;
  doctor_name: string;
  exception_date: string;
  exception_type: string;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
}

export interface HospitalStaffRow {
  id: string;
  user_id: string;
  hospital_id: string;
  branch_id: string | null;
  branch_name: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  staff_role: 'hospital_owner' | 'hospital_admin' | 'receptionist' | 'staff';
  permissions: string[];
  is_active: number;
}

export interface HospitalPaymentRow {
  id: string;
  transaction_ref: string;
  appointment_id: string | null;
  appointment_code: string | null;
  slot_date: string | null;
  start_time: string | null;
  patient_name: string;
  amount: number;
  payment_method: string;
  status: string;
  paid_at: string | null;
}

export interface HospitalInvoiceRow {
  id: string;
  invoice_number: string;
  transaction_ref: string;
  payment_method: string;
  payment_status: string;
  appointment_code: string | null;
  slot_date: string | null;
  start_time: string | null;
  consultation_type: string | null;
  patient_name: string;
  patient_code: string;
  doctor_name: string | null;
  hospital_name: string;
  subtotal: number;
  platform_fee: number;
  discount: number;
  total: number;
  issued_at: string;
}

export interface HospitalOverviewData {
  hospital: HospitalProfile;
  branches: HospitalBranch[];
  departments: HospitalDepartment[];
  doctors: HospitalDoctor[];
  availableDoctors: AvailablePlatformDoctor[];
  schedules: HospitalScheduleRow[];
  exceptions: HospitalScheduleException[];
  staff: HospitalStaffRow[];
  metrics: {
    today_appointments: number;
    walk_in_today: number;
    online_today: number;
    waiting_now: number;
    completed_total: number;
    cancelled_total: number;
    no_show_total: number;
    daily_revenue: number;
    monthly_revenue: number;
  };
  deptStats: Array<{
    department: string;
    appointments: number;
    revenue: number;
  }>;
  analytics: {
    dailyTrend: Array<{
      date: string;
      appointments: number;
      walk_ins: number;
      online: number;
      revenue: number;
    }>;
    statusBreakdown: Array<{
      status: string;
      count: number;
    }>;
  };
  payments: HospitalPaymentRow[];
  invoices: HospitalInvoiceRow[];
  settings: {
    defaultSlotDurationMinutes?: number;
    autoConfirmBookings?: boolean;
    defaultWalkInPayment?: string;
    estimatedConsultationMinutes?: number;
    smsRemindersEnabled?: boolean;
    whatsappRemindersEnabled?: boolean;
    cancellationNoticeHours?: number;
  };
  permissions: string[];
  staffRole: string;
}

export interface HospitalAppointmentRow {
  id: string;
  appointment_code: string;
  patient_id: string;
  patient_name: string;
  patient_code: string;
  doctor_id: string;
  doctor_name: string;
  specialization_name: string;
  hospital_id: string;
  hospital_name: string;
  consultation_type: 'in_person' | 'online';
  booking_source: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  status: string;
  reason_for_visit: string | null;
  qr_token: string;
  consultation_fee: number;
  platform_fee: number;
  total_amount: number;
  payment_status: string;
  token_number: number | null;
  queue_status: string | null;
}

export interface HospitalQueueRow {
  id: string;
  appointment_id: string;
  doctor_id: string;
  token_number: number;
  queue_status: string;
  estimated_wait_minutes: number;
  appointment_code: string;
  start_time: string;
  appointment_status: string;
  doctor_name: string;
  specialization_name: string;
  patient_name: string;
  patient_code: string;
}

export interface HospitalPatientRow {
  id: string;
  patient_code: string;
  full_name: string;
  phone: string | null;
  email: string;
  gender: string | null;
  blood_group: string | null;
  city: string | null;
  date_of_birth: string | null;
  hospital_visits?: number;
  last_visit?: string | null;
}

export interface HospitalWorkspaceData {
  hospitalId: string;
  today: string;
  appointments: HospitalAppointmentRow[];
  queue: HospitalQueueRow[];
  doctors: Array<{
    id: string;
    full_name: string;
    specialization_name: string;
    consultation_fee: number;
    online_fee: number;
    slot_duration_minutes: number;
  }>;
  patients: HospitalPatientRow[];
}

export const PERMISSION_LABELS: Array<{ key: string; label: string; group: string }> = [
  { key: 'appointments.manage', label: 'Appointments, Reschedule & No-Show', group: 'Front Desk' },
  { key: 'patients.manage', label: 'Patient Registration & Search', group: 'Front Desk' },
  { key: 'walkin.book', label: 'Walk-in Appointment Booking', group: 'Front Desk' },
  { key: 'checkin.manage', label: 'QR / Manual Check-in & Tokens', group: 'Front Desk' },
  { key: 'queue.manage', label: 'Live Patient Queue Management', group: 'Front Desk' },
  { key: 'billing.manage', label: 'Billing, Payments & Invoices', group: 'Finance' },
  { key: 'doctors.manage', label: 'Doctors & Fees Management', group: 'Admin' },
  { key: 'schedules.manage', label: 'Doctor Schedules & Leave', group: 'Admin' },
  { key: 'departments.manage', label: 'Departments Management', group: 'Admin' },
  { key: 'staff.manage', label: 'Staff & Permissions', group: 'Admin' },
  { key: 'branches.manage', label: 'Hospital Branches', group: 'Admin' },
  { key: 'reports.view', label: 'Reports & CSV Exports', group: 'Admin' },
  { key: 'profile.manage', label: 'Hospital Profile', group: 'Admin' },
  { key: 'settings.manage', label: 'Hospital Settings', group: 'Admin' },
];
