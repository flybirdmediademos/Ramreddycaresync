import React, { useEffect, useState } from 'react';
import {
  Download,
  Plus,
  Building2,
  Receipt,
  Banknote,
  ShieldCheck,
  Users,
  Settings as SettingsIcon,
  Save,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Badge, Button, Modal, useToast } from '../../components/ui/Primitives';
import { apiFetch, formatInr } from '../../lib/api';
import { downloadReceiptPdf } from '../../lib/pdf';
import {
  PERMISSION_LABELS,
  type HospitalAppointmentRow,
  type HospitalOverviewData,
  type HospitalStaffRow,
} from './hospitalTypes';

interface FinanceAdminProps {
  tab: string;
  data: HospitalOverviewData;
  allAppointments: HospitalAppointmentRow[];
  canBilling: boolean;
  canReports: boolean;
  canStaff: boolean;
  canBranches: boolean;
  canProfile: boolean;
  canSettings: boolean;
  onRefresh: () => Promise<void>;
}

export function HospitalFinanceAdminTabs({
  tab,
  data,
  allAppointments,
  canBilling,
  canReports,
  canStaff,
  canBranches,
  canProfile,
  canSettings,
  onRefresh,
}: FinanceAdminProps) {
  const { toast } = useToast();

  // Branch modal
  const [branchOpen, setBranchOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({
    name: '',
    address: '',
    area: '',
    city: data.hospital.city || 'Hyderabad',
    pincode: '500032',
    phone: '',
  });

  // Staff create & edit modals
  const [staffOpen, setStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: 'Staff@123',
    staffRole: 'receptionist' as 'hospital_admin' | 'receptionist' | 'staff',
    branchId: data.branches[0]?.id || '',
    permissions: [
      'appointments.manage',
      'patients.manage',
      'walkin.book',
      'checkin.manage',
      'queue.manage',
      'billing.manage',
    ] as string[],
  });
  const [editingStaff, setEditingStaff] = useState<HospitalStaffRow | null>(null);
  const [editStaffRole, setEditStaffRole] = useState<'hospital_admin' | 'receptionist' | 'staff'>('receptionist');
  const [editStaffPerms, setEditStaffPerms] = useState<string[]>([]);

  // Hospital Profile & Settings state
  const [profileForm, setProfileForm] = useState({
    name: data.hospital.name,
    tagline: data.hospital.tagline || '',
    phone: data.hospital.phone,
    emergencyPhone: data.hospital.emergency_phone || '',
    email: data.hospital.email,
    address: data.hospital.address,
    area: data.hospital.area,
    city: data.hospital.city,
    state: data.hospital.state,
    pincode: data.hospital.pincode,
    isEmergencyAvailable: data.hospital.is_emergency_available === 1,
  });

  const [settingsForm, setSettingsForm] = useState({
    defaultSlotDurationMinutes: data.settings?.defaultSlotDurationMinutes ?? 15,
    autoConfirmBookings: data.settings?.autoConfirmBookings ?? true,
    defaultWalkInPayment: data.settings?.defaultWalkInPayment ?? 'cash',
    estimatedConsultationMinutes: data.settings?.estimatedConsultationMinutes ?? 12,
    smsRemindersEnabled: data.settings?.smsRemindersEnabled ?? true,
    whatsappRemindersEnabled: data.settings?.whatsappRemindersEnabled ?? false,
    cancellationNoticeHours: data.settings?.cancellationNoticeHours ?? 2,
  });

  useEffect(() => {
    setProfileForm({
      name: data.hospital.name,
      tagline: data.hospital.tagline || '',
      phone: data.hospital.phone,
      emergencyPhone: data.hospital.emergency_phone || '',
      email: data.hospital.email,
      address: data.hospital.address,
      area: data.hospital.area,
      city: data.hospital.city,
      state: data.hospital.state,
      pincode: data.hospital.pincode,
      isEmergencyAvailable: data.hospital.is_emergency_available === 1,
    });
    setSettingsForm({
      defaultSlotDurationMinutes: data.settings?.defaultSlotDurationMinutes ?? 15,
      autoConfirmBookings: data.settings?.autoConfirmBookings ?? true,
      defaultWalkInPayment: data.settings?.defaultWalkInPayment ?? 'cash',
      estimatedConsultationMinutes: data.settings?.estimatedConsultationMinutes ?? 12,
      smsRemindersEnabled: data.settings?.smsRemindersEnabled ?? true,
      whatsappRemindersEnabled: data.settings?.whatsappRemindersEnabled ?? false,
      cancellationNoticeHours: data.settings?.cancellationNoticeHours ?? 2,
    });
  }, [data.hospital, data.settings]);

  const collectPayment = async (appointmentId: string, paymentMethod: string) => {
    try {
      await apiFetch('/api/ops/payments/collect', {
        method: 'POST',
        body: JSON.stringify({ appointmentId, paymentMethod }),
      });
      toast('Payment recorded & invoice updated!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Payment collection failed', 'error');
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ops/hospital/branches', {
        method: 'POST',
        body: JSON.stringify({ hospitalId: data.hospital.id, ...branchForm }),
      });
      toast('Hospital branch added!', 'success');
      setBranchOpen(false);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to create branch', 'error');
    }
  };

  const toggleBranch = async (branchId: string, nextActive: boolean) => {
    try {
      await apiFetch(`/api/ops/hospital/branches/${branchId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast('Branch status updated', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update branch', 'error');
    }
  };

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ops/hospital/staff', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: data.hospital.id,
          ...staffForm,
        }),
      });
      toast('Staff account created under Hospital role!', 'success');
      setStaffOpen(false);
      setStaffForm({
        fullName: '',
        email: '',
        phone: '',
        password: 'Staff@123',
        staffRole: 'receptionist',
        branchId: data.branches[0]?.id || '',
        permissions: [
          'appointments.manage',
          'patients.manage',
          'walkin.book',
          'checkin.manage',
          'queue.manage',
          'billing.manage',
        ],
      });
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add staff', 'error');
    }
  };

  const saveEditStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    try {
      await apiFetch(`/api/ops/hospital/staff/${editingStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          staffRole: editStaffRole,
          permissions: editStaffPerms,
        }),
      });
      toast('Staff permissions updated!', 'success');
      setEditingStaff(null);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update permissions', 'error');
    }
  };

  const toggleStaffActive = async (st: HospitalStaffRow) => {
    try {
      await apiFetch(`/api/ops/hospital/staff/${st.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: st.is_active !== 1 }),
      });
      toast(`Staff account ${st.is_active === 1 ? 'deactivated' : 'reactivated'}`, 'info');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ops/hospital/profile', {
        method: 'PATCH',
        body: JSON.stringify({ hospitalId: data.hospital.id, ...profileForm }),
      });
      toast('Hospital profile updated!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Profile update failed', 'error');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ops/hospital/settings', {
        method: 'PUT',
        body: JSON.stringify({ hospitalId: data.hospital.id, settings: settingsForm }),
      });
      toast('Hospital settings saved!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Settings update failed', 'error');
    }
  };

  const pendingCollections = allAppointments.filter(
    (a) => a.payment_status !== 'paid' && !['cancelled', 'rescheduled', 'refunded'].includes(a.status)
  );

  return (
    <div className="space-y-6">
      {/* BILLING, PAYMENTS, RECEIPTS & INVOICES */}
      {tab === 'billing' && canBilling && (
        <div className="space-y-6">
          {/* Pending Collections */}
          <div className="cs-card p-5 space-y-3">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Banknote className="h-4 w-4 text-[#7C3AED]" /> Pending Front-Desk Collections ({pendingCollections.length})
            </h3>
            {pendingCollections.length === 0 ? (
              <p className="text-xs text-[#6B6085]">All active appointments have been settled.</p>
            ) : (
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                {pendingCollections.slice(0, 8).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono font-bold text-[#7C3AED]">{a.appointment_code}</div>
                      <div className="font-bold text-[#1F1738]">{a.patient_name}</div>
                      <div className="text-[#6B6085]">
                        {a.doctor_name} · {formatInr(a.total_amount)}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" onClick={() => collectPayment(a.id, 'cash')}>
                        Cash
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => collectPayment(a.id, 'upi')}>
                        UPI
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Receipts & Invoices */}
          <div className="cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#7C3AED]" /> Receipts & Invoices ({data.invoices.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Transaction Ref</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Doctor</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Receipt PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9FA]">
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#7C3AED]">{inv.invoice_number}</td>
                      <td className="py-2.5 pr-3 font-mono">{inv.transaction_ref}</td>
                      <td className="py-2.5 pr-3 font-semibold">{inv.patient_name}</td>
                      <td className="py-2.5 pr-3">{inv.doctor_name || '—'}</td>
                      <td className="py-2.5 pr-3 font-extrabold">{formatInr(inv.total)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={inv.payment_status === 'paid' ? 'green' : 'amber'}>
                          {inv.payment_status} ({inv.payment_method})
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadReceiptPdf({
                              invoice_number: inv.invoice_number,
                              transaction_ref: inv.transaction_ref,
                              appointment_code: inv.appointment_code || inv.invoice_number,
                              slot_date: inv.slot_date || inv.issued_at.slice(0, 10),
                              start_time: inv.start_time || 'OPD',
                              hospital_name: inv.hospital_name,
                              doctor_name: inv.doctor_name || 'RamReddy Caresync Specialist',
                              patient_name: inv.patient_name,
                              consultation_type: inv.consultation_type || 'in_person',
                              consultation_fee: inv.subtotal,
                              platform_fee: inv.platform_fee,
                              total_amount: inv.total,
                              payment_status: inv.payment_status,
                            })
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> Receipt PDF
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Transactions */}
          <div className="cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738]">Payment Transactions Ledger</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                    <th className="py-2 pr-3">Transaction Ref</th>
                    <th className="py-2 pr-3">Appointment</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9FA]">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{p.transaction_ref}</td>
                      <td className="py-2.5 pr-3">{p.appointment_code || '—'}</td>
                      <td className="py-2.5 pr-3 font-semibold">{p.patient_name}</td>
                      <td className="py-2.5 pr-3 uppercase">{p.payment_method}</td>
                      <td className="py-2.5 pr-3 font-extrabold">{formatInr(p.amount)}</td>
                      <td className="py-2.5">
                        <Badge tone={p.status === 'paid' ? 'green' : 'amber'}>{p.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* REPORTS & ANALYTICS */}
      {tab === 'reports' && canReports && (
        <div className="space-y-6">
          <div className="cs-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#1F1738]">Hospital Reports & Performance Analytics</h3>
              <p className="text-xs text-[#6B6085]">
                Daily bookings, online vs walk-in mix, completion rate, and exportable CSV ledger.
              </p>
            </div>
            <a href={`/api/ops/hospital/export-csv?hospitalId=${data.hospital.id}`}>
              <Button size="sm" variant="navy">
                <Download className="h-4 w-4" /> Export CSV Report
              </Button>
            </a>
          </div>

          <div className="grid sm:grid-cols-4 gap-4">
            <div className="cs-card p-4">
              <div className="text-xs text-[#6B6085]">Daily Revenue</div>
              <div className="mt-1 text-xl font-extrabold text-[#16A34A]">
                {formatInr(data.metrics.daily_revenue || 0)}
              </div>
            </div>
            <div className="cs-card p-4">
              <div className="text-xs text-[#6B6085]">Completed Visits</div>
              <div className="mt-1 text-xl font-extrabold text-[#1F1738]">{data.metrics.completed_total || 0}</div>
            </div>
            <div className="cs-card p-4">
              <div className="text-xs text-[#6B6085]">Cancelled</div>
              <div className="mt-1 text-xl font-extrabold text-[#EA580C]">{data.metrics.cancelled_total || 0}</div>
            </div>
            <div className="cs-card p-4">
              <div className="text-xs text-[#6B6085]">No-Shows</div>
              <div className="mt-1 text-xl font-extrabold text-[#DC2626]">{data.metrics.no_show_total || 0}</div>
            </div>
          </div>

          <div className="cs-card p-5">
            <h3 className="text-base font-extrabold text-[#1F1738] mb-4">14-Day Bookings & Revenue Trend</h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.analytics.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2D9F3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="appointments" stroke="#7C3AED" fill="#EDE5FF" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* STAFF MANAGEMENT & GRANULAR PERMISSIONS */}
      {tab === 'staff' && canStaff && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7C3AED]" /> Hospital Staff & Module Permissions ({data.staff.length})
              </h3>
              <p className="text-xs text-[#6B6085]">
                All staff authenticate under the unified Hospital role with scoped module permissions. Private clinical notes and prescriptions are strictly clinician-only.
              </p>
            </div>
            <Button size="sm" onClick={() => setStaffOpen(true)}>
              <Plus className="h-4 w-4" /> Add Hospital Staff
            </Button>
          </div>

          <div className="space-y-3 text-xs">
            {data.staff.map((st) => (
              <div
                key={st.id}
                className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm text-[#1F1738]">{st.full_name}</span>
                    <Badge tone={st.staff_role === 'hospital_owner' ? 'navy' : st.staff_role === 'hospital_admin' ? 'green' : 'lavender'}>
                      {st.staff_role.replace('_', ' ')}
                    </Badge>
                    <Badge tone={st.is_active === 1 ? 'green' : 'red'}>
                      {st.is_active === 1 ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="text-[#6B6085]">
                    {st.email} {st.phone ? `· ${st.phone}` : ''} {st.branch_name ? `· ${st.branch_name}` : ''}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {st.permissions.includes('*') ? (
                      <Badge tone="blue">Full Hospital Operations (*)</Badge>
                    ) : (
                      st.permissions.map((p) => (
                        <span
                          key={p}
                          className="rounded-full bg-white border border-[#E2D9F3] px-2 py-0.5 text-[11px] font-semibold text-[#53486E]"
                        >
                          {p}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                {st.staff_role !== 'hospital_owner' && (
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingStaff(st);
                        setEditStaffRole(
                          st.staff_role === 'hospital_admin' || st.staff_role === 'staff'
                            ? st.staff_role
                            : 'receptionist'
                        );
                        setEditStaffPerms(st.permissions);
                      }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Edit Permissions
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => toggleStaffActive(st)}>
                      {st.is_active === 1 ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HOSPITAL BRANCHES */}
      {tab === 'branches' && canBranches && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#7C3AED]" /> Hospital Branches ({data.branches.length})
            </h3>
            <Button size="sm" onClick={() => setBranchOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Branch
            </Button>
          </div>
          <div className="grid md:grid-cols-2 gap-3 text-xs">
            {data.branches.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex justify-between items-center gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#1F1738]">{b.name}</span>
                    {b.is_main_branch === 1 && <Badge tone="blue">Main</Badge>}
                  </div>
                  <div className="text-[#6B6085] mt-0.5">
                    {b.address}, {b.area}, {b.city} · {b.phone}
                  </div>
                </div>
                {b.is_main_branch !== 1 && (
                  <Button size="sm" variant="outline" onClick={() => toggleBranch(b.id, b.is_active !== 1)}>
                    {b.is_active === 1 ? 'Active' : 'Paused'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HOSPITAL PROFILE & SETTINGS */}
      {tab === 'settings' && (canProfile || canSettings) && (
        <div className="grid lg:grid-cols-2 gap-6">
          {canProfile && (
            <form onSubmit={saveProfile} className="cs-card p-5 space-y-3 text-xs">
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#7C3AED]" /> Hospital Profile
              </h3>
              <div>
                <label className="block font-bold mb-1">Hospital Name</label>
                <input
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Tagline</label>
                <input
                  value={profileForm.tagline}
                  onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Primary Phone</label>
                  <input
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Emergency Phone</label>
                  <input
                    value={profileForm.emergencyPhone}
                    onChange={(e) => setProfileForm({ ...profileForm, emergencyPhone: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Address</label>
                <input
                  required
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={profileForm.area}
                  onChange={(e) => setProfileForm({ ...profileForm, area: e.target.value })}
                  placeholder="Area"
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
                <input
                  required
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  placeholder="City"
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
                <input
                  required
                  value={profileForm.pincode}
                  onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                  placeholder="Pincode"
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold pt-1">
                <input
                  type="checkbox"
                  checked={profileForm.isEmergencyAvailable}
                  onChange={(e) => setProfileForm({ ...profileForm, isEmergencyAvailable: e.target.checked })}
                  className="h-4 w-4 accent-[#7C3AED]"
                />
                24x7 Emergency & Trauma Care Available
              </label>
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Hospital Profile
              </Button>
            </form>
          )}

          {canSettings && (
            <form onSubmit={saveSettings} className="cs-card p-5 space-y-3 text-xs">
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <SettingsIcon className="h-4 w-4 text-[#7C3AED]" /> Operational Settings
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Default Slot Duration</label>
                  <select
                    value={settingsForm.defaultSlotDurationMinutes}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, defaultSlotDurationMinutes: Number(e.target.value) })
                    }
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  >
                    <option value={10}>10 mins</option>
                    <option value={15}>15 mins</option>
                    <option value={20}>20 mins</option>
                    <option value={30}>30 mins</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Est. Mins per Queue Token</label>
                  <input
                    type="number"
                    min={5}
                    max={45}
                    value={settingsForm.estimatedConsultationMinutes}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, estimatedConsultationMinutes: Number(e.target.value) })
                    }
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Default Walk-In Payment</label>
                  <select
                    value={settingsForm.defaultWalkInPayment}
                    onChange={(e) => setSettingsForm({ ...settingsForm, defaultWalkInPayment: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  >
                    <option value="cash">Cash at Counter</option>
                    <option value="upi">UPI QR</option>
                    <option value="pay_at_hospital">Pay Later</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Cancellation Window (hrs)</label>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={settingsForm.cancellationNoticeHours}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, cancellationNoticeHours: Number(e.target.value) })
                    }
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  />
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsForm.autoConfirmBookings}
                    onChange={(e) => setSettingsForm({ ...settingsForm, autoConfirmBookings: e.target.checked })}
                    className="h-4 w-4 accent-[#7C3AED]"
                  />
                  Auto-confirm online & walk-in slot bookings
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsForm.smsRemindersEnabled}
                    onChange={(e) => setSettingsForm({ ...settingsForm, smsRemindersEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#7C3AED]"
                  />
                  Enable SMS token & appointment reminders
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsForm.whatsappRemindersEnabled}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsappRemindersEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#7C3AED]"
                  />
                  Enable WhatsApp queue updates
                </label>
              </div>
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Settings
              </Button>
            </form>
          )}
        </div>
      )}

      {/* Add Branch Modal */}
      <Modal open={branchOpen} onClose={() => setBranchOpen(false)} title="Add Hospital Branch">
        <form onSubmit={addBranch} className="space-y-3 text-xs">
          <input
            required
            placeholder="Branch Name"
            value={branchForm.name}
            onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <input
            required
            placeholder="Street Address"
            value={branchForm.address}
            onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Area"
              value={branchForm.area}
              onChange={(e) => setBranchForm({ ...branchForm, area: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <input
              required
              placeholder="Phone"
              value={branchForm.phone}
              onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>
          <Button type="submit" className="w-full">
            Create Branch
          </Button>
        </form>
      </Modal>

      {/* Add Staff Modal */}
      <Modal open={staffOpen} onClose={() => setStaffOpen(false)} title="Add Hospital Staff Account">
        <form onSubmit={createStaff} className="space-y-3 text-xs">
          <input
            required
            placeholder="Full Name"
            value={staffForm.fullName}
            onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              type="email"
              placeholder="Work Email"
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <input
              required
              placeholder="Mobile Number"
              value={staffForm.phone}
              onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={staffForm.staffRole}
              onChange={(e) =>
                setStaffForm({
                  ...staffForm,
                  staffRole: e.target.value as 'hospital_admin' | 'receptionist' | 'staff',
                })
              }
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            >
              <option value="receptionist">Reception Staff (Front Desk)</option>
              <option value="staff">Custom Hospital Staff</option>
              <option value="hospital_admin">Hospital Administrator (Full)</option>
            </select>
            <input
              type="password"
              required
              minLength={8}
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              placeholder="Temp Password"
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>

          {staffForm.staffRole !== 'hospital_admin' && (
            <div className="space-y-1.5 rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-3">
              <div className="font-bold text-[#1F1738]">Module Permissions</div>
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
                {PERMISSION_LABELS.map((perm) => (
                  <label key={perm.key} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={staffForm.permissions.includes(perm.key)}
                      onChange={(e) =>
                        setStaffForm((prev) => ({
                          ...prev,
                          permissions: e.target.checked
                            ? [...prev.permissions, perm.key]
                            : prev.permissions.filter((p) => p !== perm.key),
                        }))
                      }
                      className="accent-[#7C3AED]"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <Button type="submit" className="w-full">
            Create Staff Account
          </Button>
        </form>
      </Modal>

      {/* Edit Staff Permissions Modal */}
      <Modal
        open={Boolean(editingStaff)}
        onClose={() => setEditingStaff(null)}
        title={`Edit Permissions · ${editingStaff?.full_name || ''}`}
      >
        {editingStaff && (
          <form onSubmit={saveEditStaff} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Staff Role</label>
              <select
                value={editStaffRole}
                onChange={(e) =>
                  setEditStaffRole(e.target.value as 'hospital_admin' | 'receptionist' | 'staff')
                }
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                <option value="receptionist">Reception Staff</option>
                <option value="staff">Custom Hospital Staff</option>
                <option value="hospital_admin">Hospital Administrator (Full)</option>
              </select>
            </div>
            {editStaffRole !== 'hospital_admin' && (
              <div className="space-y-1.5 rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-3">
                <div className="font-bold text-[#1F1738]">Assigned Modules</div>
                <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto">
                  {PERMISSION_LABELS.map((perm) => (
                    <label key={perm.key} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editStaffPerms.includes(perm.key)}
                        onChange={(e) =>
                          setEditStaffPerms((prev) =>
                            e.target.checked ? [...prev, perm.key] : prev.filter((p) => p !== perm.key)
                          )
                        }
                        className="accent-[#7C3AED]"
                      />
                      <span>{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Button type="submit" className="w-full">
              Save Staff Permissions
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
