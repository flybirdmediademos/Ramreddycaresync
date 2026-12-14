import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Users,
  Clock,
  CheckCircle2,
  IndianRupee,
  FileText,
  Plus,
  Trash2,
  Download,
  Play,
  Megaphone,
  CalendarOff,
  Building2,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, Modal, Skeleton, useToast } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';
import { downloadPrescriptionPdf, type PrescriptionPdfData } from '../../lib/pdf';

interface DoctorOverview {
  stats: {
    today_count: number;
    upcoming_count: number;
    waiting_count: number;
    completed_count: number;
    cancelled_count: number;
    total_patients: number;
    total_earnings: number;
    follow_up_count: number;
  };
  affiliations: Array<{
    id: string;
    hospital_id: string;
    hospital_name: string;
    city: string;
    consultation_fee: number;
    online_fee: number;
    slot_duration_minutes: number;
  }>;
  schedules: Array<{
    id: string;
    hospital_id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
  }>;
  exceptions: Array<{
    id: string;
    exception_date: string;
    exception_type: string;
    reason: string | null;
  }>;
  queue: Array<{
    id: string;
    appointment_id: string;
    appointment_code: string;
    patient_id: string;
    patient_name: string;
    patient_code: string;
    token_number: number;
    queue_status: string;
    start_time: string;
    reason_for_visit: string;
    hospital_name: string;
  }>;
  patients: Array<{
    id: string;
    patient_code: string;
    full_name: string;
    gender: string;
    blood_group: string;
    city: string;
    last_visit: string;
  }>;
}

interface DoctorAppointment {
  id: string;
  appointment_code: string;
  patient_id: string;
  patient_name: string;
  patient_code: string;
  hospital_name: string;
  slot_date: string;
  start_time: string;
  consultation_type: string;
  status: string;
  reason_for_visit: string;
  token_number: number | null;
}

interface RxMedicineInput {
  medicineName: string;
  strength: string;
  dosage: string;
  frequency: string;
  morningDose: boolean;
  afternoonDose: boolean;
  nightDose: boolean;
  foodTiming: 'before_food' | 'after_food' | 'with_food' | 'anytime';
  durationDays: number;
  quantity: string;
  instructions: string;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function DoctorDashboardPage() {
  const { user, lastRealtimeTick } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const tab = searchParams.get('tab') || 'overview';
  const [overview, setOverview] = useState<DoctorOverview | null>(null);
  const [appointments, setAppointments] = useState<DoctorAppointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionPdfData[]>([]);
  const [loading, setLoading] = useState(true);

  // Consultation + Rx Modal
  const [consultApt, setConsultApt] = useState<DoctorAppointment | null>(null);
  const [patientRecords, setPatientRecords] = useState<Array<{ id: string; title: string; record_date: string; category: string }>>([]);
  const [rxForm, setRxForm] = useState({
    complaints: '',
    observations: '',
    diagnosis: '',
    recommendedLabTests: '',
    generalAdvice: '',
    followUpDate: '',
  });
  const [medicines, setMedicines] = useState<RxMedicineInput[]>([
    {
      medicineName: '',
      strength: '500 mg',
      dosage: '1 Tablet',
      frequency: 'Twice Daily',
      morningDose: true,
      afternoonDose: false,
      nightDose: true,
      foodTiming: 'after_food',
      durationDays: 5,
      quantity: '10 Tablets',
      instructions: '',
    },
  ]);

  // Schedule & Exception forms
  const [leaveForm, setLeaveForm] = useState({
    exceptionDate: '',
    exceptionType: 'emergency_leave',
    reason: '',
  });
  const [schedForm, setSchedForm] = useState({
    affiliationId: '',
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '13:00',
    slotDurationMinutes: 15,
  });

  const loadData = async () => {
    try {
      const [ov, apts, rxs] = await Promise.all([
        apiFetch<DoctorOverview>('/api/ops/doctor/overview'),
        apiFetch<{ appointments: DoctorAppointment[] }>('/api/appointments'),
        apiFetch<{ prescriptions: PrescriptionPdfData[] }>('/api/clinical/prescriptions'),
      ]);
      setOverview(ov);
      setAppointments(apts.appointments);
      setPrescriptions(rxs.prescriptions);
      if (ov.affiliations[0] && !schedForm.affiliationId) {
        setSchedForm((s) => ({ ...s, affiliationId: ov.affiliations[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lastRealtimeTick]);

  const queueAction = async (queueId: string, action: string) => {
    await apiFetch(`/api/ops/queue/${queueId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    toast(`Queue updated (${action.replace('_', ' ')})`, 'success');
    await loadData();
  };

  const updateAptStatus = async (aptId: string, status: string) => {
    try {
      await apiFetch(`/api/appointments/${aptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Appointment marked ${status.replace('_', ' ')}`, 'success');
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const openConsultation = async (apt: DoctorAppointment) => {
    setConsultApt(apt);
    setRxForm({
      complaints: apt.reason_for_visit || '',
      observations: '',
      diagnosis: '',
      recommendedLabTests: '',
      generalAdvice: '',
      followUpDate: '',
    });
    if (apt.status === 'confirmed' || apt.status === 'waiting' || apt.status === 'checked_in') {
      await apiFetch(`/api/appointments/${apt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'in_consultation' }),
      }).catch(() => undefined);
    }
    const recRes = await apiFetch<{ records: typeof patientRecords }>(
      `/api/clinical/records?patientId=${apt.patient_id}`
    ).catch(() => ({ records: [] }));
    setPatientRecords(recRes.records);
  };

  const submitPrescription = async (status: 'draft' | 'finalized') => {
    if (!consultApt) return;
    const validMeds = medicines.filter((m) => m.medicineName.trim());
    if (!rxForm.diagnosis.trim() || validMeds.length === 0) {
      toast('Please enter a diagnosis and at least one medicine.', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ prescriptionCode: string }>('/api/clinical/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          appointmentId: consultApt.id,
          status,
          complaints: rxForm.complaints,
          observations: rxForm.observations,
          diagnosis: rxForm.diagnosis,
          recommendedLabTests: rxForm.recommendedLabTests
            ? rxForm.recommendedLabTests.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          generalAdvice: rxForm.generalAdvice,
          followUpDate: rxForm.followUpDate || undefined,
          medicines: validMeds,
        }),
      });
      toast(`Prescription ${res.prescriptionCode} (${status}) saved!`, 'success');
      setConsultApt(null);
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to issue prescription', 'error');
    }
  };

  const addLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/ops/doctor/exceptions', {
      method: 'POST',
      body: JSON.stringify(leaveForm),
    });
    toast('Leave added & affected patients notified!', 'success');
    setLeaveForm({ exceptionDate: '', exceptionType: 'emergency_leave', reason: '' });
    await loadData();
  };

  const addSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/ops/doctor/schedule', {
      method: 'POST',
      body: JSON.stringify(schedForm),
    });
    toast('Consulting hours updated!', 'success');
    await loadData();
  };

  if (loading || !overview) {
    return (
      <AppShell title="Doctor Workspace">
        <Skeleton className="h-96" />
      </AppShell>
    );
  }

  return (
    <AppShell title="Doctor Workspace">
      <div className="space-y-6">
        {/* Header + Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[#1F1738]">Welcome, {user?.fullName}</h2>
            <p className="text-sm text-[#6B6085]">Manage your OPD queue, consultations, digital prescriptions & schedules.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'overview', label: 'Overview & Queue' },
              { id: 'schedule', label: 'Availability & Leaves' },
              { id: 'patients', label: 'My Patients' },
              { id: 'prescriptions', label: 'Prescriptions' },
            ].map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setSearchParams(tItem.id === 'overview' ? {} : { tab: tItem.id })}
                className={`rounded-2xl px-4 py-2 text-xs font-bold cursor-pointer ${
                  tab === tItem.id
                    ? 'bg-[#2E2A4A] text-white'
                    : 'bg-white border border-[#E2D9F3] text-[#6B6085]'
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>
        </div>

        {/* OVERVIEW + LIVE QUEUE + TODAY APPOINTMENTS */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Today's Appointments", val: overview.stats.today_count || 0, icon: <Calendar className="h-5 w-5 text-[#7C3AED]" />, bg: 'bg-[#EDE5FF]' },
                { label: 'Patients Waiting', val: overview.stats.waiting_count || 0, icon: <Clock className="h-5 w-5 text-[#EA580C]" />, bg: 'bg-[#FFF1E6]' },
                { label: 'Completed Consults', val: overview.stats.completed_count || 0, icon: <CheckCircle2 className="h-5 w-5 text-[#16A34A]" />, bg: 'bg-[#ECFDF5]' },
                { label: 'Consultation Earnings', val: formatInr(overview.stats.total_earnings || 0), icon: <IndianRupee className="h-5 w-5 text-[#7C3AED]" />, bg: 'bg-[#F3E8FF]' },
              ].map((kpi) => (
                <div key={kpi.label} className="cs-card p-5 flex items-center gap-3.5">
                  <div className={`h-12 w-12 rounded-2xl ${kpi.bg} flex items-center justify-center shrink-0`}>
                    {kpi.icon}
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-[#1F1738]">{kpi.val}</div>
                    <div className="text-xs text-[#6B6085]">{kpi.label}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* LIVE PATIENT QUEUE */}
            <div className="cs-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#1F1738]">Live Patient Queue (Today)</h3>
                <Badge tone="green">Real-Time Sync Active</Badge>
              </div>
              {overview.queue.length === 0 ? (
                <p className="text-xs text-[#6B6085]">No checked-in patients in queue right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {overview.queue.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-2xl bg-[#2E2A4A] text-white font-extrabold flex items-center justify-center">
                          #{q.token_number}
                        </div>
                        <div>
                          <div className="text-sm font-extrabold text-[#1F1738]">
                            {q.patient_name} <span className="text-xs font-normal text-[#6B6085]">({q.patient_code})</span>
                          </div>
                          <div className="text-xs text-[#6B6085]">
                            {q.appointment_code} · {formatTime12h(q.start_time)} · {q.reason_for_visit}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={q.queue_status === 'in_consultation' ? 'lavender' : q.queue_status === 'completed' ? 'green' : 'amber'}>
                          {q.queue_status.replace('_', ' ')}
                        </Badge>
                        {q.queue_status === 'waiting' && (
                          <Button size="sm" variant="secondary" onClick={() => queueAction(q.id, 'call_next')}>
                            <Megaphone className="h-3.5 w-3.5" /> Call
                          </Button>
                        )}
                        {['waiting', 'called'].includes(q.queue_status) && (
                          <Button
                            size="sm"
                            onClick={() => {
                              const aptObj = appointments.find((a) => a.id === q.appointment_id);
                              if (aptObj) openConsultation(aptObj);
                            }}
                          >
                            <Play className="h-3.5 w-3.5" /> Start Consult & Rx
                          </Button>
                        )}
                        {q.queue_status === 'in_consultation' && (
                          <Button
                            size="sm"
                            variant="navy"
                            onClick={() => {
                              const aptObj = appointments.find((a) => a.id === q.appointment_id);
                              if (aptObj) openConsultation(aptObj);
                            }}
                          >
                            Write Rx & Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ALL APPOINTMENTS TABLE */}
            <div className="cs-card p-5 space-y-4">
              <h3 className="text-base font-extrabold text-[#1F1738]">Upcoming & Today's Schedule</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                      <th className="py-2.5 pr-4">Code</th>
                      <th className="py-2.5 pr-4">Patient</th>
                      <th className="py-2.5 pr-4">Hospital</th>
                      <th className="py-2.5 pr-4">Date & Time</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9FA]">
                    {appointments.slice(0, 20).map((apt) => (
                      <tr key={apt.id}>
                        <td className="py-3 pr-4 font-mono font-bold">{apt.appointment_code}</td>
                        <td className="py-3 pr-4 font-bold text-[#1F1738]">{apt.patient_name}</td>
                        <td className="py-3 pr-4 text-[#6B6085]">{apt.hospital_name}</td>
                        <td className="py-3 pr-4">
                          {apt.slot_date} · {formatTime12h(apt.start_time)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={apt.status === 'completed' ? 'green' : apt.status === 'cancelled' ? 'red' : 'blue'}>
                            {apt.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 flex flex-wrap gap-1.5">
                          {['confirmed', 'waiting', 'checked_in', 'in_consultation'].includes(apt.status) && (
                            <>
                              <Button size="sm" variant="primary" onClick={() => openConsultation(apt)}>
                                Consult / Rx
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => updateAptStatus(apt.id, 'completed')}>
                                Complete
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SCHEDULE & LEAVES */}
        {tab === 'schedule' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 cs-card p-5 space-y-4">
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#7C3AED]" /> Multi-Hospital Consulting Hours
              </h3>
              <form onSubmit={addSchedule} className="grid sm:grid-cols-2 gap-3 text-xs bg-[#F7F3FC] p-4 rounded-2xl border border-[#E2D9F3]">
                <select
                  value={schedForm.affiliationId}
                  onChange={(e) => setSchedForm({ ...schedForm, affiliationId: e.target.value })}
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-white px-3 sm:col-span-2"
                >
                  {overview.affiliations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.hospital_name} ({a.city}) — {a.slot_duration_minutes}m slots
                    </option>
                  ))}
                </select>
                <select
                  value={schedForm.dayOfWeek}
                  onChange={(e) => setSchedForm({ ...schedForm, dayOfWeek: Number(e.target.value) })}
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-white px-3"
                >
                  {DAYS.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={schedForm.slotDurationMinutes}
                  onChange={(e) => setSchedForm({ ...schedForm, slotDurationMinutes: Number(e.target.value) })}
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-white px-3"
                >
                  <option value={10}>10 min slots</option>
                  <option value={15}>15 min slots</option>
                  <option value={20}>20 min slots</option>
                  <option value={30}>30 min slots</option>
                </select>
                <input
                  type="time"
                  value={schedForm.startTime}
                  onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })}
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-white px-3"
                />
                <input
                  type="time"
                  value={schedForm.endTime}
                  onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })}
                  className="h-10 rounded-xl border border-[#E2D9F3] bg-white px-3"
                />
                <Button type="submit" size="sm" className="sm:col-span-2">
                  Add Consulting Window
                </Button>
              </form>

              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                {overview.schedules.slice(0, 14).map((sc) => (
                  <div key={sc.id} className="rounded-xl border border-[#E2D9F3] p-3 flex justify-between">
                    <span className="font-bold">{DAYS[sc.day_of_week]}</span>
                    <span className="text-[#6B6085]">
                      {formatTime12h(sc.start_time)} – {formatTime12h(sc.end_time)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 cs-card p-5 space-y-4">
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <CalendarOff className="h-4 w-4 text-[#DC2626]" /> Block Date / Emergency Leave
              </h3>
              <form onSubmit={addLeave} className="space-y-3 text-xs">
                <input
                  type="date"
                  required
                  value={leaveForm.exceptionDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, exceptionDate: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
                <select
                  value={leaveForm.exceptionType}
                  onChange={(e) => setLeaveForm({ ...leaveForm, exceptionType: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="emergency_leave">Emergency Leave</option>
                  <option value="holiday">Holiday</option>
                  <option value="blocked">Blocked Date</option>
                </select>
                <input
                  placeholder="Reason (patients with bookings will be notified)"
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
                <Button type="submit" variant="danger" size="sm" className="w-full">
                  Block Date & Notify Patients
                </Button>
              </form>

              <div className="space-y-2 pt-2">
                {overview.exceptions.map((ex) => (
                  <div key={ex.id} className="rounded-xl bg-[#FEF2F2] p-3 text-xs flex justify-between">
                    <div>
                      <div className="font-bold text-[#991B1B]">{ex.exception_date}</div>
                      <div className="text-[#7F1D1D]">{ex.reason || ex.exception_type}</div>
                    </div>
                    <Badge tone="red">{ex.exception_type.replace('_', ' ')}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MY PATIENTS */}
        {tab === 'patients' && (
          <div className="cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#7C3AED]" /> My Patients ({overview.patients.length})
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {overview.patients.map((p) => (
                <div key={p.id} className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 text-xs space-y-1">
                  <div className="font-extrabold text-sm text-[#1F1738]">{p.full_name}</div>
                  <div className="text-[#7C3AED] font-mono font-bold">{p.patient_code}</div>
                  <div className="text-[#6B6085]">
                    {p.gender} · Blood: {p.blood_group || 'N/A'} · {p.city}
                  </div>
                  <div className="text-[#6B6085]">Last visit: {p.last_visit}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DIGITAL PRESCRIPTIONS */}
        {tab === 'prescriptions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {prescriptions.map((rx) => (
              <div key={rx.prescription_code} className="cs-card p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <Badge tone="lavender">{rx.prescription_code}</Badge>
                    <h3 className="mt-1.5 text-base font-extrabold text-[#1F1738]">{rx.patient_name}</h3>
                    <p className="text-xs text-[#6B6085]">{rx.diagnosis}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => downloadPrescriptionPdf(rx)}>
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                </div>
                <div className="text-xs text-[#6B6085]">
                  {rx.medicines.length} medicine(s) · Issued {String(rx.issued_at).slice(0, 10)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CONSULTATION WORKSPACE & DIGITAL PRESCRIPTION MODAL */}
        <Modal
          open={Boolean(consultApt)}
          onClose={() => setConsultApt(null)}
          title={consultApt ? `Consultation — ${consultApt.patient_name} (${consultApt.appointment_code})` : ''}
          maxWidth="max-w-3xl"
        >
          {consultApt && (
            <div className="space-y-4 text-xs">
              {patientRecords.length > 0 && (
                <div className="rounded-2xl bg-[#EDE5FF] p-3">
                  <div className="font-bold text-[#5B21B6] mb-1">Authorized Patient Health Records</div>
                  <div className="flex flex-wrap gap-2">
                    {patientRecords.map((r) => (
                      <Badge key={r.id} tone="blue">
                        <FileText className="h-3 w-3" /> {r.title} ({r.record_date})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Patient Complaints</label>
                  <input
                    value={rxForm.complaints}
                    onChange={(e) => setRxForm({ ...rxForm, complaints: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Clinical Observations / Vitals</label>
                  <input
                    value={rxForm.observations}
                    onChange={(e) => setRxForm({ ...rxForm, observations: e.target.value })}
                    placeholder="BP 120/80, Pulse 72 bpm, SpO2 99%"
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Diagnosis *</label>
                <input
                  required
                  value={rxForm.diagnosis}
                  onChange={(e) => setRxForm({ ...rxForm, diagnosis: e.target.value })}
                  placeholder="Primary clinical diagnosis"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>

              {/* Dynamic Medicines */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">Prescribed Medicines</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setMedicines((prev) => [
                        ...prev,
                        {
                          medicineName: '',
                          strength: '500 mg',
                          dosage: '1 Tablet',
                          frequency: 'Once Daily',
                          morningDose: true,
                          afternoonDose: false,
                          nightDose: false,
                          foodTiming: 'after_food',
                          durationDays: 5,
                          quantity: '5 Tablets',
                          instructions: '',
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Medicine
                  </Button>
                </div>

                {medicines.map((med, idx) => (
                  <div key={idx} className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-3 space-y-2">
                    <div className="grid sm:grid-cols-4 gap-2">
                      <input
                        placeholder="Medicine name *"
                        value={med.medicineName}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].medicineName = e.target.value;
                          setMedicines(next);
                        }}
                        className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-2.5 sm:col-span-2"
                      />
                      <input
                        placeholder="Strength (e.g. 500 mg)"
                        value={med.strength}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].strength = e.target.value;
                          setMedicines(next);
                        }}
                        className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-2.5"
                      />
                      <input
                        placeholder="Dosage (1 Tablet)"
                        value={med.dosage}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].dosage = e.target.value;
                          setMedicines(next);
                        }}
                        className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-2.5"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={med.morningDose}
                          onChange={(e) => {
                            const next = [...medicines];
                            next[idx].morningDose = e.target.checked;
                            setMedicines(next);
                          }}
                        />{' '}
                        Morning
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={med.afternoonDose}
                          onChange={(e) => {
                            const next = [...medicines];
                            next[idx].afternoonDose = e.target.checked;
                            setMedicines(next);
                          }}
                        />{' '}
                        Afternoon
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={med.nightDose}
                          onChange={(e) => {
                            const next = [...medicines];
                            next[idx].nightDose = e.target.checked;
                            setMedicines(next);
                          }}
                        />{' '}
                        Night
                      </label>
                      <select
                        value={med.foodTiming}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].foodTiming = e.target.value as RxMedicineInput['foodTiming'];
                          setMedicines(next);
                        }}
                        className="h-8 rounded-lg border border-[#E2D9F3] bg-white px-2"
                      >
                        <option value="after_food">After Food</option>
                        <option value="before_food">Before Food</option>
                        <option value="with_food">With Food</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={med.durationDays}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].durationDays = Number(e.target.value);
                          setMedicines(next);
                        }}
                        className="w-16 h-8 rounded-lg border border-[#E2D9F3] bg-white px-2"
                      />
                      <span>days</span>
                      {medicines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMedicines((prev) => prev.filter((_, i) => i !== idx))}
                          className="ml-auto text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Recommended Lab Tests (comma-separated)</label>
                  <input
                    value={rxForm.recommendedLabTests}
                    onChange={(e) => setRxForm({ ...rxForm, recommendedLabTests: e.target.value })}
                    placeholder="CBC, Lipid Profile, HbA1c"
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Follow-up Date</label>
                  <input
                    type="date"
                    value={rxForm.followUpDate}
                    onChange={(e) => setRxForm({ ...rxForm, followUpDate: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">General Advice</label>
                <textarea
                  rows={2}
                  value={rxForm.generalAdvice}
                  onChange={(e) => setRxForm({ ...rxForm, generalAdvice: e.target.value })}
                  className="w-full rounded-xl border border-[#E2D9F3] p-2.5"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <Button variant="outline" className="flex-1" onClick={() => submitPrescription('draft')}>
                  Save Draft
                </Button>
                <Button variant="primary" className="flex-1" onClick={() => submitPrescription('finalized')}>
                  Finalize Rx & Complete Consultation
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AppShell>
  );
}
