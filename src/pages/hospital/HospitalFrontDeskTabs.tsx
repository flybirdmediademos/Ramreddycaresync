import React, { useEffect, useState } from 'react';
import {
  QrCode,
  UserPlus,
  CalendarPlus,
  Search,
  Megaphone,
  SkipForward,
  CheckCircle2,
  Banknote,
  Printer,
  CalendarClock,
  XCircle,
  UserX,
  Play,
  Clock,
} from 'lucide-react';
import { Badge, Button, Modal, useToast } from '../../components/ui/Primitives';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';
import type {
  HospitalAppointmentRow,
  HospitalPatientRow,
  HospitalWorkspaceData,
} from './hospitalTypes';

interface FrontDeskProps {
  tab: string;
  workspace: HospitalWorkspaceData;
  allAppointments: HospitalAppointmentRow[];
  canCheckIn: boolean;
  canQueue: boolean;
  canWalkIn: boolean;
  canPatients: boolean;
  canAppointments: boolean;
  canBilling: boolean;
  onRefresh: () => Promise<void>;
  onSwitchTab: (tab: string) => void;
}

export function HospitalFrontDeskTabs({
  tab,
  workspace,
  allAppointments,
  canCheckIn,
  canQueue,
  canWalkIn,
  canPatients,
  canAppointments,
  canBilling,
  onRefresh,
  onSwitchTab,
}: FrontDeskProps) {
  const { toast } = useToast();

  // Appointments filters & modals
  const [aptSearch, setAptSearch] = useState('');
  const [aptScope, setAptScope] = useState<'today' | 'all'>('today');
  const [aptStatusFilter, setAptStatusFilter] = useState('all');
  const [aptSourceFilter, setAptSourceFilter] = useState('all');

  // Reschedule modal
  const [rescheduleApt, setRescheduleApt] = useState<HospitalAppointmentRow | null>(null);
  const [reschedDate, setReschedDate] = useState(workspace.today);
  const [reschedSlots, setReschedSlots] = useState<Array<{ startTime: string; state: string }>>([]);
  const [reschedTime, setReschedTime] = useState('');

  // QR Check-in & generated token confirmation
  const [qrInput, setQrInput] = useState('');
  const [generatedToken, setGeneratedToken] = useState<{
    tokenNumber: number;
    appointmentCode: string;
    patientName: string;
    doctorName: string;
    estWait: number;
  } | null>(null);

  // Queue filter & wait adjustment
  const [queueDoctorFilter, setQueueDoctorFilter] = useState('all');

  // Patient search & registration
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<HospitalPatientRow[]>(workspace.patients);
  const [newPatOpen, setNewPatOpen] = useState(false);
  const [newPat, setNewPat] = useState({
    fullName: '',
    phone: '',
    email: '',
    gender: 'Female',
    bloodGroup: 'O+',
    city: 'Hyderabad',
    dateOfBirth: '',
    address: '',
  });

  // Walk-in booking state
  const [walkIn, setWalkIn] = useState({
    patientId: workspace.patients[0]?.id || '',
    doctorId: workspace.doctors[0]?.id || '',
    slotDate: workspace.today,
    consultationType: 'in_person' as 'in_person' | 'online',
    slotTime: '',
    reason: 'Walk-in OPD Consultation',
    paymentMethod: 'cash' as 'cash' | 'pay_at_hospital' | 'upi' | 'card',
  });
  const [docSlots, setDocSlots] = useState<Array<{ startTime: string; state: string }>>([]);

  useEffect(() => {
    setPatientResults(workspace.patients);
  }, [workspace.patients]);

  useEffect(() => {
    if (!walkIn.patientId && workspace.patients[0]) {
      setWalkIn((w) => ({ ...w, patientId: workspace.patients[0].id }));
    }
    if (!walkIn.doctorId && workspace.doctors[0]) {
      setWalkIn((w) => ({ ...w, doctorId: workspace.doctors[0].id }));
    }
  }, [workspace.patients, workspace.doctors, walkIn.patientId, walkIn.doctorId]);

  useEffect(() => {
    if (!walkIn.doctorId || !workspace.hospitalId) return;
    apiFetch<{ slots: Array<{ startTime: string; state: string }> }>(
      `/api/doctors/${walkIn.doctorId}/slots?hospitalId=${workspace.hospitalId}&date=${walkIn.slotDate}`
    )
      .then((res) => setDocSlots(res.slots))
      .catch(() => setDocSlots([]));
  }, [workspace.hospitalId, walkIn.doctorId, walkIn.slotDate]);

  useEffect(() => {
    if (!rescheduleApt) return;
    apiFetch<{ slots: Array<{ startTime: string; state: string }> }>(
      `/api/doctors/${rescheduleApt.doctor_id}/slots?hospitalId=${rescheduleApt.hospital_id}&date=${reschedDate}`
    )
      .then((res) => setReschedSlots(res.slots))
      .catch(() => setReschedSlots([]));
  }, [rescheduleApt, reschedDate]);

  const handleCheckIn = async (payload: {
    appointmentId?: string;
    qrToken?: string;
    meta?: { appointmentCode: string; patientName: string; doctorName: string };
  }) => {
    try {
      const val = payload.qrToken?.trim();
      const res = await apiFetch<{
        tokenNumber: number;
        estimatedWaitMinutes?: number;
        alreadyCheckedIn?: boolean;
      }>('/api/ops/queue/check-in', {
        method: 'POST',
        body: JSON.stringify(
          payload.appointmentId
            ? { appointmentId: payload.appointmentId }
            : { qrToken: val, appointmentCode: val }
        ),
      });
      toast(
        res.alreadyCheckedIn
          ? `Already checked in — Token #${res.tokenNumber}`
          : `Checked in! Generated Token #${res.tokenNumber}`,
        'success'
      );
      setGeneratedToken({
        tokenNumber: res.tokenNumber,
        appointmentCode: payload.meta?.appointmentCode || val || 'Check-In',
        patientName: payload.meta?.patientName || 'Checked-In Patient',
        doctorName: payload.meta?.doctorName || 'Assigned Doctor',
        estWait: res.estimatedWaitMinutes || 12,
      });
      setQrInput('');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Check-in failed', 'error');
    }
  };

  const handleQueueAction = async (queueId: string, action: string, estimatedWaitMinutes?: number) => {
    try {
      await apiFetch(`/api/ops/queue/${queueId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, estimatedWaitMinutes }),
      });
      toast(`Queue updated (${action.replace('_', ' ')})`, 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update queue', 'error');
    }
  };

  const collectPayment = async (appointmentId: string, paymentMethod = 'cash') => {
    try {
      await apiFetch('/api/ops/payments/collect', {
        method: 'POST',
        body: JSON.stringify({ appointmentId, paymentMethod }),
      });
      toast('Payment recorded!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Payment recording failed', 'error');
    }
  };

  const handleCancelApt = async (apt: HospitalAppointmentRow) => {
    try {
      await apiFetch(`/api/appointments/${apt.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by Hospital Desk' }),
      });
      toast(`Appointment ${apt.appointment_code} cancelled`, 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Cancel failed', 'error');
    }
  };

  const handleMarkNoShow = async (appointmentId: string) => {
    try {
      await apiFetch(`/api/appointments/${appointmentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'no_show', note: 'Patient did not arrive at scheduled slot' }),
      });
      toast('Marked as No-Show and released slot', 'info');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const submitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleApt || !reschedTime) return;
    try {
      await apiFetch(`/api/appointments/${rescheduleApt.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ slotDate: reschedDate, startTime: reschedTime }),
      });
      toast(`Rescheduled ${rescheduleApt.appointment_code} to ${reschedDate} ${reschedTime}`, 'success');
      setRescheduleApt(null);
      setReschedTime('');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Reschedule failed', 'error');
    }
  };

  const handlePatientSearch = async (q: string) => {
    setPatientQuery(q);
    try {
      const res = await apiFetch<{ patients: HospitalPatientRow[] }>(
        `/api/ops/hospital/patients?hospitalId=${workspace.hospitalId}&q=${encodeURIComponent(q)}`
      );
      setPatientResults(res.patients);
    } catch {
      // fallback local filter
    }
  };

  const registerPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ patientId: string; patientCode: string; fullName: string }>(
        '/api/ops/hospital/patients',
        {
          method: 'POST',
          body: JSON.stringify(newPat),
        }
      );
      toast(`Registered ${res.fullName} (${res.patientCode})`, 'success');
      setNewPatOpen(false);
      setNewPat({
        fullName: '',
        phone: '',
        email: '',
        gender: 'Female',
        bloodGroup: 'O+',
        city: 'Hyderabad',
        dateOfBirth: '',
        address: '',
      });
      setWalkIn((w) => ({ ...w, patientId: res.patientId }));
      await onRefresh();
      await handlePatientSearch('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registration failed', 'error');
    }
  };

  const bookWalkInSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkIn.slotTime) {
      toast('Select an available slot first.', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ appointmentCode: string }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: walkIn.patientId,
          doctorId: walkIn.doctorId,
          hospitalId: workspace.hospitalId,
          consultationType: walkIn.consultationType,
          slotDate: walkIn.slotDate,
          startTime: walkIn.slotTime,
          reasonForVisit: walkIn.reason,
          paymentMethod: walkIn.paymentMethod,
        }),
      });
      toast(`Walk-in booked: ${res.appointmentCode}`, 'success');
      setWalkIn((w) => ({ ...w, slotTime: '' }));
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Walk-in booking conflict', 'error');
    }
  };

  const baseList = aptScope === 'today' ? workspace.appointments : allAppointments;
  const filteredApts = baseList.filter((a) => {
    if (aptStatusFilter !== 'all' && a.status !== aptStatusFilter) return false;
    if (aptSourceFilter !== 'all' && a.booking_source !== aptSourceFilter) return false;
    if (!aptSearch.trim()) return true;
    return `${a.appointment_code} ${a.patient_name} ${a.doctor_name} ${a.patient_code}`
      .toLowerCase()
      .includes(aptSearch.toLowerCase());
  });

  const filteredQueue = workspace.queue.filter(
    (q) => queueDoctorFilter === 'all' || q.doctor_id === queueDoctorFilter
  );

  return (
    <div className="space-y-6">
      {/* QR CHECK-IN & TOKEN GENERATION */}
      {(tab === 'checkin' || (tab === 'appointments' && canCheckIn)) && canCheckIn && (
        <div className="space-y-4">
          <div className="cs-card p-5 bg-gradient-to-r from-[#EDE5FF] to-[#F3E8FF] border-[#DDD6FE] flex flex-col sm:flex-row gap-3 items-center">
            <div className="h-11 w-11 rounded-2xl bg-[#2E2A4A] text-white flex items-center justify-center shrink-0">
              <QrCode className="h-5 w-5" />
            </div>
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan QR token or enter Appointment Code (e.g., CS-APT-1001)..."
              className="flex-1 w-full h-11 rounded-2xl bg-white border border-[#E2D9F3] px-4 text-sm focus:outline-none focus:border-[#7C3AED]"
            />
            <Button variant="navy" onClick={() => handleCheckIn({ qrToken: qrInput })}>
              Check In & Generate Token
            </Button>
          </div>

          {generatedToken && (
            <div className="cs-card p-5 border-[#DDD6FE] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 cs-animate-in">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-[#7C3AED] text-white font-extrabold text-xl flex items-center justify-center shadow-md">
                  #{generatedToken.tokenNumber}
                </div>
                <div>
                  <div className="text-xs font-bold text-[#7C3AED] uppercase tracking-wider">
                    Live OPD Token Issued
                  </div>
                  <div className="text-base font-extrabold text-[#1F1738]">
                    {generatedToken.patientName} · {generatedToken.appointmentCode}
                  </div>
                  <div className="text-xs text-[#6B6085]">
                    {generatedToken.doctorName} · Estimated Wait: ~{generatedToken.estWait} mins
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print Token
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onSwitchTab('queue')}>
                  Open Live Queue
                </Button>
              </div>
            </div>
          )}

          {tab === 'checkin' && (
            <div className="cs-card p-5 space-y-3">
              <h3 className="text-base font-extrabold text-[#1F1738]">
                Pending Arrivals Today ({workspace.today})
              </h3>
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                {workspace.appointments
                  .filter((a) => !a.token_number && !['cancelled', 'rescheduled', 'completed', 'no_show'].includes(a.status))
                  .map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-mono font-bold text-[#7C3AED]">{a.appointment_code}</div>
                        <div className="font-bold text-sm text-[#1F1738]">{a.patient_name}</div>
                        <div className="text-[#6B6085]">
                          {a.doctor_name} · {formatTime12h(a.start_time)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() =>
                          handleCheckIn({
                            appointmentId: a.id,
                            meta: {
                              appointmentCode: a.appointment_code,
                              patientName: a.patient_name,
                              doctorName: a.doctor_name,
                            },
                          })
                        }
                      >
                        Issue Token
                      </Button>
                    </div>
                  ))}
                {workspace.appointments.filter(
                  (a) => !a.token_number && !['cancelled', 'rescheduled', 'completed', 'no_show'].includes(a.status)
                ).length === 0 && (
                  <p className="text-xs text-[#6B6085]">All scheduled patients for today are already checked in or completed.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* APPOINTMENTS MANAGEMENT (Cancel, Reschedule, No-show, Check-in, Collect) */}
      {tab === 'appointments' && canAppointments && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-[#1F1738]">
                Appointments Management ({filteredApts.length})
              </h2>
              <div className="inline-flex rounded-xl bg-[#EFE9FA] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAptScope('today')}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    aptScope === 'today' ? 'bg-white text-[#1F1738] shadow-xs' : 'text-[#6B6085]'
                  }`}
                >
                  Today ({workspace.today})
                </button>
                <button
                  type="button"
                  onClick={() => setAptScope('all')}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    aptScope === 'all' ? 'bg-white text-[#1F1738] shadow-xs' : 'text-[#6B6085]'
                  }`}
                >
                  All History ({allAppointments.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="h-4 w-4 text-[#6B6085] absolute left-3 top-2.5" />
                <input
                  value={aptSearch}
                  onChange={(e) => setAptSearch(e.target.value)}
                  placeholder="Search code, patient, doctor..."
                  className="h-9 pl-9 pr-3 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] text-xs"
                />
              </div>
              <select
                value={aptStatusFilter}
                onChange={(e) => setAptStatusFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-2.5 text-xs font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="waiting">Waiting</option>
                <option value="in_consultation">In Consultation</option>
                <option value="completed">Completed</option>
                <option value="no_show">No-Show</option>
                <option value="cancelled">Cancelled</option>
                <option value="rescheduled">Rescheduled</option>
              </select>
              <select
                value={aptSourceFilter}
                onChange={(e) => setAptSourceFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-2.5 text-xs font-semibold"
              >
                <option value="all">Online & Walk-In</option>
                <option value="online">Online Only</option>
                <option value="walk_in">Walk-In Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                  <th className="py-2.5 pr-3">Code</th>
                  <th className="py-2.5 pr-3">Patient</th>
                  <th className="py-2.5 pr-3">Doctor</th>
                  <th className="py-2.5 pr-3">Date & Slot</th>
                  <th className="py-2.5 pr-3">Status / Token</th>
                  <th className="py-2.5 pr-3">Payment</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9FA]">
                {filteredApts.map((a) => {
                  const isTerminal = ['cancelled', 'rescheduled', 'completed', 'no_show'].includes(a.status);
                  return (
                    <tr key={a.id}>
                      <td className="py-3 pr-3">
                        <div className="font-mono font-bold">{a.appointment_code}</div>
                        <div className="text-[11px] text-[#6B6085] uppercase">{a.booking_source}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-bold text-[#1F1738]">{a.patient_name}</div>
                        <div className="text-[#6B6085]">{a.patient_code}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#1F1738]">{a.doctor_name}</div>
                        <div className="text-[#6B6085]">{a.specialization_name}</div>
                      </td>
                      <td className="py-3 pr-3 font-semibold">
                        <div>{a.slot_date}</div>
                        <div className="text-[#7C3AED]">{formatTime12h(a.start_time)}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            tone={
                              a.status === 'completed'
                                ? 'green'
                                : a.status === 'cancelled' || a.status === 'no_show'
                                  ? 'red'
                                  : a.status === 'waiting'
                                    ? 'amber'
                                    : 'lavender'
                            }
                          >
                            {a.status}
                          </Badge>
                          {a.token_number && <Badge tone="navy">#{a.token_number}</Badge>}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge tone={a.payment_status === 'paid' ? 'green' : 'amber'}>
                          {formatInr(a.total_amount)} · {a.payment_status}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {canCheckIn && !a.token_number && !isTerminal && (
                            <Button
                              size="sm"
                              onClick={() =>
                                handleCheckIn({
                                  appointmentId: a.id,
                                  meta: {
                                    appointmentCode: a.appointment_code,
                                    patientName: a.patient_name,
                                    doctorName: a.doctor_name,
                                  },
                                })
                              }
                            >
                              Check In
                            </Button>
                          )}
                          {canBilling && a.payment_status !== 'paid' && !['cancelled', 'rescheduled'].includes(a.status) && (
                            <Button size="sm" variant="secondary" onClick={() => collectPayment(a.id)}>
                              <Banknote className="h-3.5 w-3.5" /> Collect
                            </Button>
                          )}
                          {!isTerminal && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRescheduleApt(a);
                                  setReschedDate(a.slot_date);
                                  setReschedTime('');
                                }}
                              >
                                <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleMarkNoShow(a.id)}>
                                <UserX className="h-3.5 w-3.5" /> No-Show
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => handleCancelApt(a)}>
                                <XCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WALK-IN BOOKING (Uses Shared Atomic Slot Engine) */}
      {tab === 'walkin' && canWalkIn && (
        <div className="cs-card p-6 max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <CalendarPlus className="h-4 w-4 text-[#7C3AED]" /> Walk-In Appointment (Real-Time Slot Engine)
              </h2>
              <p className="text-xs text-[#6B6085] mt-0.5">
                Walk-in bookings share the same atomic slot lock as online patients — occupied slots cannot be double-booked.
              </p>
            </div>
            {canPatients && (
              <Button size="sm" variant="secondary" onClick={() => setNewPatOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" /> Register New Patient
              </Button>
            )}
          </div>

          <form onSubmit={bookWalkInSlot} className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Select Patient</label>
                <select
                  value={walkIn.patientId}
                  onChange={(e) => setWalkIn({ ...walkIn, patientId: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  {workspace.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.patient_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Select Doctor</label>
                <select
                  value={walkIn.doctorId}
                  onChange={(e) => setWalkIn({ ...walkIn, doctorId: e.target.value, slotTime: '' })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  {workspace.doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.specialization_name}) · {formatInr(d.consultation_fee)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">Appointment Date</label>
                <input
                  type="date"
                  value={walkIn.slotDate}
                  min={workspace.today}
                  onChange={(e) => setWalkIn({ ...walkIn, slotDate: e.target.value, slotTime: '' })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Consultation Mode</label>
                <select
                  value={walkIn.consultationType}
                  onChange={(e) =>
                    setWalkIn({ ...walkIn, consultationType: e.target.value as 'in_person' | 'online' })
                  }
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  <option value="in_person">In-Person OPD</option>
                  <option value="online">Online Video</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Payment Method</label>
                <select
                  value={walkIn.paymentMethod}
                  onChange={(e) =>
                    setWalkIn({
                      ...walkIn,
                      paymentMethod: e.target.value as 'cash' | 'pay_at_hospital' | 'upi' | 'card',
                    })
                  }
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  <option value="cash">Cash Collected at Desk</option>
                  <option value="upi">UPI Collected at Desk</option>
                  <option value="card">Card Collected at Desk</option>
                  <option value="pay_at_hospital">Pay at Hospital Later</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Reason for Visit</label>
              <input
                value={walkIn.reason}
                onChange={(e) => setWalkIn({ ...walkIn, reason: e.target.value })}
                className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
              />
            </div>

            <div>
              <label className="block font-bold mb-2">
                Available Slots on {walkIn.slotDate} ({docSlots.filter((s) => s.state === 'available').length} open)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {docSlots.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    disabled={s.state !== 'available'}
                    onClick={() => setWalkIn({ ...walkIn, slotTime: s.startTime })}
                    className={`rounded-xl py-2 text-xs font-bold border ${
                      walkIn.slotTime === s.startTime
                        ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                        : s.state === 'available'
                          ? 'bg-white border-[#BBF7D0] text-[#1F1738] cursor-pointer hover:border-[#7C3AED]'
                          : 'bg-[#EFE9FA] text-[#958AAD] border-transparent line-through cursor-not-allowed'
                    }`}
                  >
                    {formatTime12h(s.startTime)}
                  </button>
                ))}
                {docSlots.length === 0 && (
                  <p className="col-span-full text-xs text-[#6B6085]">
                    No consulting hours configured for this doctor on {walkIn.slotDate}.
                  </p>
                )}
              </div>
            </div>

            <Button type="submit" disabled={!walkIn.slotTime}>
              Confirm Walk-In Appointment
            </Button>
          </form>
        </div>
      )}

      {/* LIVE PATIENT QUEUE CONSOLE */}
      {tab === 'queue' && canQueue && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#1F1738]">Live Patient Queue Console</h2>
              <p className="text-xs text-[#6B6085]">Real-time token management synchronized with Doctors & Patients</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={queueDoctorFilter}
                onChange={(e) => setQueueDoctorFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3 text-xs font-semibold"
              >
                <option value="all">All Doctors</option>
                {workspace.doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
              <Badge tone="amber">Wait Times Are Estimates</Badge>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredQueue.length === 0 ? (
              <p className="text-xs text-[#6B6085] py-4">
                No patients checked into the queue yet today. Check in an appointment to assign a token.
              </p>
            ) : (
              filteredQueue.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-2xl bg-[#2E2A4A] text-white font-extrabold flex items-center justify-center text-base shrink-0">
                      #{q.token_number}
                    </div>
                    <div>
                      <div className="font-extrabold text-sm text-[#1F1738]">
                        {q.patient_name} · {q.appointment_code}
                      </div>
                      <div className="text-xs text-[#6B6085]">
                        {q.doctor_name} ({q.specialization_name}) · Est. wait: ~{q.estimated_wait_minutes} mins
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        q.queue_status === 'in_consultation'
                          ? 'lavender'
                          : q.queue_status === 'completed'
                            ? 'green'
                            : q.queue_status === 'absent'
                              ? 'red'
                              : 'blue'
                      }
                    >
                      {q.queue_status}
                    </Badge>
                    {q.queue_status === 'waiting' && (
                      <Button size="sm" onClick={() => handleQueueAction(q.id, 'call_next')}>
                        <Megaphone className="h-3.5 w-3.5" /> Call Next
                      </Button>
                    )}
                    {['waiting', 'called'].includes(q.queue_status) && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => handleQueueAction(q.id, 'start_consultation')}>
                          <Play className="h-3.5 w-3.5" /> Start Consult
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleQueueAction(q.id, 'skip')}>
                          <SkipForward className="h-3.5 w-3.5" /> Skip
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleMarkNoShow(q.appointment_id)}>
                          <UserX className="h-3.5 w-3.5" /> No-Show
                        </Button>
                      </>
                    )}
                    {q.queue_status === 'in_consultation' && (
                      <Button size="sm" variant="navy" onClick={() => handleQueueAction(q.id, 'complete')}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                      </Button>
                    )}
                    {['waiting', 'called'].includes(q.queue_status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleQueueAction(q.id, 'update_wait', q.estimated_wait_minutes + 10)}
                      >
                        <Clock className="h-3.5 w-3.5" /> +10m
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PATIENTS DIRECTORY, SEARCH & REGISTRATION */}
      {tab === 'patients' && canPatients && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#1F1738]">Patient Registration & Search</h2>
              <p className="text-xs text-[#6B6085]">
                Search registered patients or register walk-ins. Private clinical notes & prescriptions remain restricted to authorized doctors.
              </p>
            </div>
            <Button size="sm" onClick={() => setNewPatOpen(true)}>
              <UserPlus className="h-4 w-4" /> Register Patient
            </Button>
          </div>

          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-[#6B6085] absolute left-3 top-3" />
            <input
              value={patientQuery}
              onChange={(e) => handlePatientSearch(e.target.value)}
              placeholder="Search by name, CS-PAT code, phone or email..."
              className="w-full h-10 pl-9 pr-4 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] text-xs"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                  <th className="py-2.5 pr-3">Patient Code</th>
                  <th className="py-2.5 pr-3">Full Name</th>
                  <th className="py-2.5 pr-3">Contact</th>
                  <th className="py-2.5 pr-3">Profile</th>
                  <th className="py-2.5 pr-3">Hospital Visits</th>
                  <th className="py-2.5">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9FA]">
                {patientResults.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3 font-mono font-bold text-[#7C3AED]">{p.patient_code}</td>
                    <td className="py-3 pr-3 font-bold text-[#1F1738]">{p.full_name}</td>
                    <td className="py-3 pr-3">
                      <div>{p.phone || '—'}</div>
                      <div className="text-[#6B6085]">{p.email}</div>
                    </td>
                    <td className="py-3 pr-3 text-[#6B6085]">
                      {p.gender || '—'} · {p.blood_group || 'BG N/A'} · {p.city || '—'}
                    </td>
                    <td className="py-3 pr-3 font-bold">{p.hospital_visits ?? 0} visits</td>
                    <td className="py-3">
                      {canWalkIn && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setWalkIn((w) => ({ ...w, patientId: p.id }));
                            onSwitchTab('walkin');
                          }}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" /> Book Walk-In
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Patient Registration Modal */}
      <Modal open={newPatOpen} onClose={() => setNewPatOpen(false)} title="Patient Registration">
        <form onSubmit={registerPatient} className="space-y-3 text-xs">
          <input
            required
            placeholder="Patient Full Name"
            value={newPat.fullName}
            onChange={(e) => setNewPat({ ...newPat, fullName: e.target.value })}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Mobile Number"
              value={newPat.phone}
              onChange={(e) => setNewPat({ ...newPat, phone: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={newPat.email}
              onChange={(e) => setNewPat({ ...newPat, email: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <select
              value={newPat.gender}
              onChange={(e) => setNewPat({ ...newPat, gender: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            >
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
            <input
              placeholder="Blood Group"
              value={newPat.bloodGroup}
              onChange={(e) => setNewPat({ ...newPat, bloodGroup: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <input
              placeholder="City"
              value={newPat.city}
              onChange={(e) => setNewPat({ ...newPat, city: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>
          <input
            placeholder="Street Address (optional)"
            value={newPat.address}
            onChange={(e) => setNewPat({ ...newPat, address: e.target.value })}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <Button type="submit" className="w-full">
            Register Patient
          </Button>
        </form>
      </Modal>

      {/* Reschedule Appointment Modal */}
      <Modal
        open={Boolean(rescheduleApt)}
        onClose={() => setRescheduleApt(null)}
        title={`Reschedule ${rescheduleApt?.appointment_code || ''}`}
      >
        {rescheduleApt && (
          <form onSubmit={submitReschedule} className="space-y-4 text-xs">
            <div className="rounded-2xl bg-[#F7F3FC] p-3">
              <div className="font-bold text-[#1F1738]">{rescheduleApt.patient_name}</div>
              <div className="text-[#6B6085]">
                {rescheduleApt.doctor_name} · Currently {rescheduleApt.slot_date} at {formatTime12h(rescheduleApt.start_time)}
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">New Date</label>
              <input
                type="date"
                required
                min={workspace.today}
                value={reschedDate}
                onChange={(e) => {
                  setReschedDate(e.target.value);
                  setReschedTime('');
                }}
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Available Slots</label>
              <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                {reschedSlots.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    disabled={s.state !== 'available'}
                    onClick={() => setReschedTime(s.startTime)}
                    className={`rounded-xl py-2 text-xs font-bold border ${
                      reschedTime === s.startTime
                        ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                        : s.state === 'available'
                          ? 'bg-white border-[#BBF7D0] text-[#1F1738] cursor-pointer'
                          : 'bg-[#EFE9FA] text-[#958AAD] border-transparent line-through cursor-not-allowed'
                    }`}
                  >
                    {formatTime12h(s.startTime)}
                  </button>
                ))}
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={!reschedTime}>
              Confirm Reschedule
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
