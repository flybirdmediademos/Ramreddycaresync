import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Calendar,
  Clock,
  QrCode,
  Download,
  RefreshCw,
  XCircle,
  Video,
  Star,
  MapPin,
  FileText,
  Activity,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, EmptyState, Modal, Skeleton, useToast } from '../../components/ui/Primitives';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { downloadReceiptPdf } from '../../lib/pdf';

interface AppointmentRow {
  id: string;
  appointment_code: string;
  doctor_id: string;
  doctor_name: string;
  doctor_portrait: string;
  specialization_name: string;
  hospital_id: string;
  hospital_name: string;
  hospital_address: string;
  hospital_city: string;
  hospital_phone: string;
  patient_name: string;
  family_member_name: string | null;
  consultation_type: 'in_person' | 'online';
  slot_date: string;
  start_time: string;
  status: string;
  reason_for_visit: string;
  qr_token: string;
  consultation_fee: number;
  platform_fee: number;
  total_amount: number;
  payment_status: string;
  token_number: number | null;
  queue_status: string | null;
  estimated_wait_minutes: number | null;
  prescription_id: string | null;
  prescription_code: string | null;
}

const STEPS = [
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'checked_in', label: 'Checked In' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'in_consultation', label: 'In Consult' },
  { key: 'completed', label: 'Completed' },
];

export function PatientAppointmentsPage() {
  const { lastRealtimeTick } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'upcoming' | 'today' | 'completed' | 'cancelled' | 'rescheduled'>('upcoming');
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [detailApt, setDetailApt] = useState<AppointmentRow | null>(null);
  const [detailQr, setDetailQr] = useState('');
  const [queueSummary, setQueueSummary] = useState<{
    yourToken: number;
    currentlyConsultingToken: number | null;
    patientsAhead: number;
    estimatedWaitMinutes: number;
  } | null>(null);

  const [rescheduleApt, setRescheduleApt] = useState<AppointmentRow | null>(null);
  const [resDate, setResDate] = useState('');
  const [resSlots, setResSlots] = useState<Array<{ startTime: string; state: string }>>([]);
  const [resTime, setResTime] = useState('');

  const [reviewApt, setReviewApt] = useState<AppointmentRow | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  const loadAppointments = async () => {
    try {
      const res = await apiFetch<{ appointments: AppointmentRow[] }>('/api/appointments');
      setAppointments(res.appointments);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAppointments();
  }, [lastRealtimeTick]);

  const openDetails = async (apt: AppointmentRow) => {
    setDetailApt(apt);
    const [qrUrl, detRes] = await Promise.all([
      QRCode.toDataURL(apt.qr_token, { width: 200, margin: 1 }),
      apiFetch<{ queueSummary: typeof queueSummary }>(`/api/appointments/${apt.id}`),
    ]);
    setDetailQr(qrUrl);
    setQueueSummary(detRes.queueSummary);
  };

  const handleCancel = async (apt: AppointmentRow) => {
    try {
      await apiFetch(`/api/appointments/${apt.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by patient' }),
      });
      toast(`Cancelled ${apt.appointment_code} and released slot.`, 'success');
      await loadAppointments();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Cancel failed', 'error');
    }
  };

  const openReschedule = async (apt: AppointmentRow) => {
    setRescheduleApt(apt);
    const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(Date.now() + 86400000)
    );
    setResDate(tomorrow);
    setResTime('');
    const res = await apiFetch<{ slots: Array<{ startTime: string; state: string }> }>(
      `/api/doctors/${apt.doctor_id}/slots?hospitalId=${apt.hospital_id}&date=${tomorrow}`
    );
    setResSlots(res.slots);
  };

  const onRescheduleDateChange = async (nextDate: string) => {
    setResDate(nextDate);
    setResTime('');
    if (!rescheduleApt) return;
    const res = await apiFetch<{ slots: Array<{ startTime: string; state: string }> }>(
      `/api/doctors/${rescheduleApt.doctor_id}/slots?hospitalId=${rescheduleApt.hospital_id}&date=${nextDate}`
    );
    setResSlots(res.slots);
  };

  const confirmReschedule = async () => {
    if (!rescheduleApt || !resTime) return;
    try {
      await apiFetch(`/api/appointments/${rescheduleApt.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ slotDate: resDate, startTime: resTime }),
      });
      toast('Appointment rescheduled successfully!', 'success');
      setRescheduleApt(null);
      await loadAppointments();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Reschedule failed', 'error');
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewApt) return;
    try {
      await apiFetch('/api/clinical/reviews', {
        method: 'POST',
        body: JSON.stringify({ appointmentId: reviewApt.id, rating, comment }),
      });
      toast('Thank you for your verified review!', 'success');
      setReviewApt(null);
      setComment('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not submit review', 'error');
    }
  };

  const filtered = appointments.filter((a) => {
    if (tab === 'today') return a.slot_date === today && !['cancelled', 'rescheduled'].includes(a.status);
    if (tab === 'upcoming')
      return ['pending', 'confirmed', 'checked_in', 'waiting', 'in_consultation'].includes(a.status);
    return a.status === tab;
  });

  const statusTone = (s: string) => {
    if (s === 'completed') return 'green';
    if (s === 'cancelled' || s === 'no_show') return 'red';
    if (s === 'waiting' || s === 'in_consultation') return 'lavender';
    if (s === 'rescheduled') return 'amber';
    return 'blue';
  };

  return (
    <AppShell title="My Appointments" showBack>
      <div className="space-y-5">
        {/* Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto cs-no-scrollbar pb-1">
          {(['upcoming', 'today', 'completed', 'cancelled', 'rescheduled'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-2xl px-4 py-2 text-xs font-bold capitalize shrink-0 cursor-pointer transition-all ${
                tab === k ? 'bg-[#2E2A4A] text-white shadow-sm' : 'bg-white border border-[#E2D9F3] text-[#6B6085]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-6 w-6" />}
            title={`No ${tab} appointments`}
            description="Find a trusted RamReddy Caresync doctor and book your appointment in seconds."
            action={
              <Link to="/patient/doctors">
                <Button>Find Doctors</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((apt) => (
              <div key={apt.id} className="cs-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={apt.doctor_portrait}
                      alt={apt.doctor_name}
                      loading="lazy"
                      decoding="async"
                      className="h-14 w-14 rounded-2xl object-cover object-top border border-[#E2D9F3] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold text-[#6B6085]">{apt.appointment_code}</div>
                      <h3 className="text-base font-extrabold text-[#1F1738] truncate">{apt.doctor_name}</h3>
                      <p className="text-xs font-semibold text-[#7C3AED]">
                        {apt.specialization_name}
                        {apt.family_member_name ? ` · For ${apt.family_member_name}` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(apt.status)}>{apt.status.replace('_', ' ')}</Badge>
                </div>

                <div className="rounded-2xl bg-[#F7F3FC] p-3 text-xs space-y-1.5 border border-[#EFE9FA]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#1F1738]">{apt.hospital_name}</span>
                    <Badge tone={apt.consultation_type === 'online' ? 'lavender' : 'slate'}>
                      {apt.consultation_type === 'online' ? 'Video Consult' : 'In-Person'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[#6B6085]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1F1738]">
                      <Clock className="h-3.5 w-3.5 text-[#7C3AED]" /> {apt.slot_date} · {formatTime12h(apt.start_time)}
                    </span>
                    <span className="font-bold">{formatInr(apt.total_amount)}</span>
                  </div>
                </div>

                {apt.token_number && (
                  <div className="rounded-2xl bg-[#EDE5FF] border border-[#DDD6FE] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#5B21B6] inline-flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-[#7C3AED]" /> Live Token #{apt.token_number} ({apt.queue_status})
                    </span>
                    <span className="text-[#7C3AED] font-semibold">
                      Est. Wait: ~{apt.estimated_wait_minutes ?? 10}m
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button variant="navy" size="sm" onClick={() => openDetails(apt)}>
                    <QrCode className="h-3.5 w-3.5" /> View Details
                  </Button>
                  {apt.consultation_type === 'online' &&
                    ['confirmed', 'waiting', 'in_consultation'].includes(apt.status) && (
                      <Link to={`/patient/services?tab=video&apt=${apt.appointment_code}`}>
                        <Button variant="primary" size="sm">
                          <Video className="h-3.5 w-3.5" /> Join Video Room
                        </Button>
                      </Link>
                    )}
                  {['pending', 'confirmed'].includes(apt.status) && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openReschedule(apt)}>
                        <RefreshCw className="h-3.5 w-3.5" /> Reschedule
                      </Button>
                      <Button variant="ghost" size="sm" className="text-[#DC2626]" onClick={() => handleCancel(apt)}>
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    </>
                  )}
                  {apt.status === 'completed' && (
                    <>
                      {apt.prescription_id && (
                        <Link to="/patient/records?tab=prescriptions">
                          <Button variant="secondary" size="sm">
                            <FileText className="h-3.5 w-3.5" /> View Prescription
                          </Button>
                        </Link>
                      )}
                      <Button variant="outline" size="sm" onClick={() => setReviewApt(apt)}>
                        <Star className="h-3.5 w-3.5 text-[#F59E0B]" /> Review
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* DETAIL + LIVE QUEUE + TIMELINE MODAL */}
        <Modal
          open={Boolean(detailApt)}
          onClose={() => setDetailApt(null)}
          title={detailApt ? `Appointment ${detailApt.appointment_code}` : ''}
        >
          {detailApt && (
            <div className="space-y-5">
              {/* Live Queue Board */}
              {queueSummary && (
                <div className="rounded-2xl bg-[#2E2A4A] text-white p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/75">LIVE OPD QUEUE</span>
                    <Badge tone="amber">Estimated Wait</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="rounded-xl bg-white/10 p-2.5">
                      <div className="text-xl font-extrabold text-[#F6CF92]">#{queueSummary.yourToken}</div>
                      <div className="text-[10px] text-white/75">Your Token</div>
                    </div>
                    <div className="rounded-xl bg-white/10 p-2.5">
                      <div className="text-xl font-extrabold">
                        {queueSummary.currentlyConsultingToken ? `#${queueSummary.currentlyConsultingToken}` : '—'}
                      </div>
                      <div className="text-[10px] text-white/75">Now Consulting</div>
                    </div>
                    <div className="rounded-xl bg-white/10 p-2.5">
                      <div className="text-xl font-extrabold">{queueSummary.patientsAhead}</div>
                      <div className="text-[10px] text-white/75">
                        Ahead (~{queueSummary.estimatedWaitMinutes}m est.)
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Progress Timeline */}
              {!['cancelled', 'rescheduled', 'no_show'].includes(detailApt.status) && (
                <div>
                  <div className="text-xs font-bold text-[#6B6085] mb-2">Appointment Progress</div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {STEPS.map((st, idx) => {
                      const activeIdx = STEPS.findIndex((s) => s.key === detailApt.status);
                      const done = idx <= (activeIdx === -1 ? 1 : activeIdx);
                      return (
                        <div
                          key={st.key}
                          className={`rounded-xl p-2 text-center text-[10px] font-bold border ${
                            done
                              ? 'bg-[#ECFDF5] border-[#BBF7D0] text-[#16A34A]'
                              : 'bg-[#F7F3FC] border-[#E2D9F3] text-[#958AAD]'
                          }`}
                        >
                          {st.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* QR Check-in */}
              {detailQr && (
                <div className="text-center rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4">
                  <img src={detailQr} alt="Check-in QR" className="h-36 w-36 mx-auto" />
                  <div className="mt-1 font-mono text-[11px] font-bold text-[#6B6085]">{detailApt.qr_token}</div>
                </div>
              )}

              <div className="text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#6B6085]">Hospital</span>
                  <span className="font-bold text-[#1F1738]">{detailApt.hospital_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B6085]">Address</span>
                  <span className="font-semibold text-right">
                    {detailApt.hospital_address}, {detailApt.hospital_city}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B6085]">Payment Status</span>
                  <span className="font-bold text-[#16A34A] uppercase">{detailApt.payment_status}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => downloadReceiptPdf(detailApt)}
                >
                  <Download className="h-4 w-4" /> Receipt PDF
                </Button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${detailApt.hospital_name} ${detailApt.hospital_city}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1"
                >
                  <Button variant="primary" className="w-full">
                    <MapPin className="h-4 w-4" /> Directions
                  </Button>
                </a>
              </div>
            </div>
          )}
        </Modal>

        {/* RESCHEDULE MODAL */}
        <Modal
          open={Boolean(rescheduleApt)}
          onClose={() => setRescheduleApt(null)}
          title="Reschedule Appointment"
        >
          {rescheduleApt && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">Choose New Date</label>
                <input
                  type="date"
                  min={today}
                  value={resDate}
                  onChange={(e) => onRescheduleDateChange(e.target.value)}
                  className="w-full h-11 rounded-2xl border border-[#E2D9F3] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-2">Available Slots</label>
                <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {resSlots
                    .filter((s) => s.state === 'available')
                    .map((s) => (
                      <button
                        key={s.startTime}
                        type="button"
                        onClick={() => setResTime(s.startTime)}
                        className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                          resTime === s.startTime
                            ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                            : 'bg-white border-[#BBF7D0] text-[#1F1738]'
                        }`}
                      >
                        {formatTime12h(s.startTime)}
                      </button>
                    ))}
                </div>
              </div>
              <Button className="w-full" disabled={!resTime} onClick={confirmReschedule}>
                Confirm Reschedule
              </Button>
            </div>
          )}
        </Modal>

        {/* REVIEW MODAL */}
        <Modal open={Boolean(reviewApt)} onClose={() => setReviewApt(null)} title="Rate Consultation">
          <form onSubmit={submitReview} className="space-y-4">
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`h-8 w-8 ${
                      star <= rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#D2C5EC]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your consultation experience..."
              className="w-full rounded-2xl border border-[#E2D9F3] p-3 text-sm"
            />
            <Button type="submit" className="w-full">
              Submit Verified Review
            </Button>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
