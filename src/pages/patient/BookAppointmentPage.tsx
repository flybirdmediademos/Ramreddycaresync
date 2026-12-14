import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Sun,
  Sunset,
  Moon,
  Video,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  AlertCircle,
  Download,
  Users,
  CalendarPlus,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, Skeleton, useToast } from '../../components/ui/Primitives';
import { ApiError, apiFetch, formatInr, formatTime12h } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { downloadReceiptPdf } from '../../lib/pdf';

interface SlotItem {
  slotDate: string;
  startTime: string;
  endTime: string;
  period: 'morning' | 'afternoon' | 'evening';
  state: 'available' | 'occupied' | 'reserved' | 'unavailable' | 'completed';
  reservedByMe?: boolean;
  reason?: string;
}

interface DoctorBookingInfo {
  id: string;
  fullName: string;
  specializationName: string;
  portraitUrl: string;
  qualificationsSummary: string;
  onlineConsultationEnabled: boolean;
  affiliations: Array<{
    hospital_id: string;
    hospital_name: string;
    city: string;
    area: string;
    consultation_fee: number;
    online_fee: number;
    slot_duration_minutes: number;
    is_primary: number;
  }>;
}

interface FamilyMember {
  id: string;
  full_name: string;
  relationship: string;
}

function getNext7Days(): Array<{ date: string; dayNum: string; weekday: string }> {
  const arr: Array<{ date: string; dayNum: string; weekday: string }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
    const dayNum = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: '2-digit' }).format(d);
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' })
      .format(d)
      .toUpperCase();
    arr.push({ date, dayNum, weekday });
  }
  return arr;
}

export function BookAppointmentPage() {
  const { doctorId } = useParams();
  const [searchParams] = useSearchParams();
  const { lastRealtimeTick } = useAuth();
  const { toast } = useToast();

  const dates = useMemo(() => getNext7Days(), []);
  const [doctor, setDoctor] = useState<DoctorBookingInfo | null>(null);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [hospitalId, setHospitalId] = useState(searchParams.get('hospitalId') || '');
  const [consultationType, setConsultationType] = useState<'in_person' | 'online'>(
    searchParams.get('type') === 'online' ? 'online' : 'in_person'
  );
  const [selectedDate, setSelectedDate] = useState(dates[0].date);
  const [selectedPeriod, setSelectedPeriod] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [exceptionNote, setExceptionNote] = useState<string | undefined>();
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [familyMemberId, setFamilyMemberId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'pay_at_hospital'>('upi');
  const [alternatives, setAlternatives] = useState<SlotItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  const [confirmation, setConfirmation] = useState<{
    appointmentId: string;
    appointmentCode: string;
    qrToken: string;
    qrDataUrl: string;
    totalAmount: number;
    paymentStatus: string;
    slotDate: string;
    startTime: string;
  } | null>(null);

  useEffect(() => {
    if (!doctorId) return;
    Promise.all([
      apiFetch<{ doctor: DoctorBookingInfo }>(`/api/doctors/${doctorId}`),
      apiFetch<{ members: FamilyMember[] }>('/api/clinical/family').catch(() => ({ members: [] })),
    ])
      .then(([docRes, famRes]) => {
        setDoctor(docRes.doctor);
        setFamilyMembers(famRes.members);
        if (!hospitalId) {
          const primary = docRes.doctor.affiliations.find((a) => a.is_primary === 1) || docRes.doctor.affiliations[0];
          if (primary) setHospitalId(primary.hospital_id);
        }
      })
      .finally(() => setLoading(false));
  }, [doctorId, hospitalId]);

  const loadSlots = async () => {
    if (!doctorId || !hospitalId || !selectedDate) return;
    const res = await apiFetch<{ slots: SlotItem[]; exceptionNote?: string }>(
      `/api/doctors/${doctorId}/slots?hospitalId=${encodeURIComponent(hospitalId)}&date=${encodeURIComponent(selectedDate)}`
    );
    setSlots(res.slots);
    setExceptionNote(res.exceptionNote);
    if (selectedTime) {
      const stillFree = res.slots.find((s) => s.startTime === selectedTime && s.state === 'available');
      if (!stillFree) setSelectedTime('');
    }
  };

  useEffect(() => {
    loadSlots();
  }, [doctorId, hospitalId, selectedDate, lastRealtimeTick]);

  const handleSelectSlot = async (slot: SlotItem) => {
    if (slot.state !== 'available') return;
    setSelectedTime(slot.startTime);
    setAlternatives([]);
    try {
      await apiFetch('/api/appointments/reserve', {
        method: 'POST',
        body: JSON.stringify({
          doctorId,
          hospitalId,
          slotDate: selectedDate,
          startTime: slot.startTime,
        }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast(err.message, 'error');
        setAlternatives((err.data.alternatives as SlotItem[]) || []);
        setSelectedTime('');
        await loadSlots();
      }
    }
  };

  const handleConfirm = async () => {
    if (!selectedTime || !doctor || !hospitalId) {
      toast('Please choose an available time slot first.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = `bk-${doctor.id}-${selectedDate}-${selectedTime}-${Date.now()}`;
      if (paymentMethod !== 'pay_at_hospital') {
        const aff = doctor.affiliations.find((a) => a.hospital_id === hospitalId);
        const fee = consultationType === 'online' ? aff?.online_fee || 500 : aff?.consultation_fee || 500;
        await apiFetch('/api/ops/payments/razorpay/create-order', {
          method: 'POST',
          body: JSON.stringify({ amountInr: fee + (consultationType === 'online' ? 29 : 19) }),
        });
      }

      const res = await apiFetch<{
        appointmentId: string;
        appointmentCode: string;
        qrToken: string;
        totalAmount: number;
        paymentStatus: string;
      }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: doctor.id,
          hospitalId,
          consultationType,
          slotDate: selectedDate,
          startTime: selectedTime,
          familyMemberId: familyMemberId || null,
          reasonForVisit: reason || 'General Consultation',
          paymentMethod,
          idempotencyKey,
        }),
      });

      const qrDataUrl = await QRCode.toDataURL(res.qrToken, { width: 220, margin: 1 });
      setConfirmation({
        ...res,
        qrDataUrl,
        slotDate: selectedDate,
        startTime: selectedTime,
      });
      toast('Appointment confirmed!', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast(err.message, 'error');
        setAlternatives((err.data.alternatives as SlotItem[]) || []);
        await loadSlots();
      } else {
        toast(err instanceof Error ? err.message : 'Booking failed', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinWaitingList = async () => {
    await apiFetch('/api/appointments/waiting-list', {
      method: 'POST',
      body: JSON.stringify({ doctorId, hospitalId, preferredDate: selectedDate }),
    });
    toast('Added to priority waiting list for this date!', 'success');
  };

  if (loading || !doctor) {
    return (
      <AppShell title="Book Appointment" showBack>
        <Skeleton className="h-96" />
      </AppShell>
    );
  }

  const activeAff =
    doctor.affiliations.find((a) => a.hospital_id === hospitalId) || doctor.affiliations[0];
  const consultFee =
    consultationType === 'online' ? activeAff?.online_fee || 500 : activeAff?.consultation_fee || 500;
  const platformFee = consultationType === 'online' ? 29 : 19;
  const totalAmount = consultFee + platformFee;

  if (confirmation) {
    return (
      <AppShell title="Appointment Confirmed" showBack={false}>
        <div className="max-w-lg mx-auto cs-card p-6 sm:p-8 text-center space-y-5 cs-animate-in">
          <div className="mx-auto h-16 w-16 rounded-full bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <Badge tone="green">Booking Confirmed</Badge>
            <h1 className="mt-2 text-2xl font-extrabold text-[#1F1738]">{confirmation.appointmentCode}</h1>
            <p className="text-sm text-[#6B6085] mt-1">
              Show this QR code at {activeAff?.hospital_name} reception for instant token check-in.
            </p>
          </div>

          <div className="mx-auto w-fit rounded-3xl bg-[#F7F3FC] border border-[#E2D9F3] p-4">
            <img src={confirmation.qrDataUrl} alt="Appointment QR Check-in Code" className="h-44 w-44 mx-auto" />
            <div className="mt-2 font-mono text-[11px] font-bold text-[#6B6085]">{confirmation.qrToken}</div>
          </div>

          <div className="rounded-2xl bg-[#EDE5FF] p-4 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#6B6085]">Doctor</span>
              <span className="font-bold text-[#1F1738]">{doctor.fullName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B6085]">Hospital</span>
              <span className="font-bold text-[#1F1738]">{activeAff?.hospital_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B6085]">Date & Time</span>
              <span className="font-bold text-[#1F1738]">
                {confirmation.slotDate} · {formatTime12h(confirmation.startTime)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B6085]">Amount & Status</span>
              <span className="font-bold text-[#16A34A]">
                {formatInr(confirmation.totalAmount)} ({confirmation.paymentStatus.replace('_', ' ')})
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() =>
                downloadReceiptPdf({
                  appointment_code: confirmation.appointmentCode,
                  slot_date: confirmation.slotDate,
                  start_time: confirmation.startTime,
                  hospital_name: activeAff?.hospital_name || '',
                  doctor_name: doctor.fullName,
                  patient_name: 'Patient',
                  consultation_type: consultationType,
                  consultation_fee: consultFee,
                  platform_fee: platformFee,
                  total_amount: confirmation.totalAmount,
                  payment_status: confirmation.paymentStatus,
                })
              }
            >
              <Download className="h-4 w-4" /> Receipt PDF
            </Button>
            <Link to="/patient/appointments" className="flex-1">
              <Button variant="primary" className="w-full">
                View Appointment
              </Button>
            </Link>
          </div>
          <Link to="/patient/dashboard" className="inline-block text-xs font-bold text-[#7C3AED] hover:underline">
            Back to Home
          </Link>
        </div>
      </AppShell>
    );
  }

  const periodCounts = {
    morning: slots.filter((s) => s.period === 'morning' && s.state === 'available').length,
    afternoon: slots.filter((s) => s.period === 'afternoon' && s.state === 'available').length,
    evening: slots.filter((s) => s.period === 'evening' && s.state === 'available').length,
  };

  const displayedSlots =
    selectedPeriod === 'all' ? slots : slots.filter((s) => s.period === selectedPeriod);
  const allBooked = slots.length > 0 && slots.every((s) => s.state !== 'available');

  return (
    <AppShell title="Book Appointment" showBack>
      <div className="grid lg:grid-cols-12 gap-6 pb-24 md:pb-6">
        {/* LEFT / MAIN BOOKING COLUMN */}
        <div className="lg:col-span-7 space-y-5">
          {/* Doctor Mini Header */}
          <div className="cs-card p-4 flex items-center gap-4">
            <img
              src={doctor.portraitUrl}
              alt={doctor.fullName}
              decoding="async"
              className="h-16 w-16 rounded-2xl object-cover object-top border border-[#E2D9F3]"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-extrabold text-[#1F1738] truncate">{doctor.fullName}</h2>
              <p className="text-xs font-semibold text-[#7C3AED]">{doctor.specializationName}</p>
              <p className="text-xs text-[#6B6085] truncate">{doctor.qualificationsSummary}</p>
            </div>
          </div>

          {/* Hospital & Consultation Type */}
          <div className="cs-card p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#1F1738] mb-2">1. Select Hospital / Clinic</label>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {doctor.affiliations.map((aff) => (
                  <button
                    key={aff.hospital_id}
                    type="button"
                    onClick={() => setHospitalId(aff.hospital_id)}
                    className={`rounded-2xl border p-3 text-left text-xs transition-all cursor-pointer ${
                      hospitalId === aff.hospital_id
                        ? 'border-[#7C3AED] bg-[#EDE5FF] text-[#1F1738]'
                        : 'border-[#E2D9F3] bg-white text-[#6B6085]'
                    }`}
                  >
                    <div className="font-bold text-[#1F1738] flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-[#7C3AED]" /> {aff.hospital_name}
                    </div>
                    <div className="mt-0.5">
                      {aff.area}, {aff.city} · {formatInr(aff.consultation_fee)}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1738] mb-2">2. Consultation Mode</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConsultationType('in_person')}
                  className={`rounded-2xl border p-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    consultationType === 'in_person'
                      ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                      : 'bg-white text-[#1F1738] border-[#E2D9F3]'
                  }`}
                >
                  <Building2 className="h-4 w-4" /> In-Person Visit ({formatInr(activeAff?.consultation_fee || 0)})
                </button>
                <button
                  type="button"
                  disabled={!doctor.onlineConsultationEnabled}
                  onClick={() => setConsultationType('online')}
                  className={`rounded-2xl border p-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    consultationType === 'online'
                      ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                      : 'bg-[#F3E8FF]/60 text-[#6D28D9] border-[#E9D5FF]'
                  }`}
                >
                  <Video className="h-4 w-4" /> Online Video ({formatInr(activeAff?.online_fee || 0)})
                </button>
              </div>
            </div>
          </div>

          {/* Available Your Slots 3-Card Summary (Matching Reference Image Screen 3) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1F1738]">Available Your Slots</span>
              <button
                type="button"
                onClick={() => setSelectedPeriod('all')}
                className="text-xs font-bold text-[#7C3AED] cursor-pointer"
              >
                Show All
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { key: 'morning', label: 'Morning', sub: '8 AM - 12 PM', count: periodCounts.morning, icon: <Sun className="h-4 w-4 text-[#EA580C]" />, bg: 'bg-white' },
                { key: 'afternoon', label: 'Afternoon', sub: '12 PM - 5 PM', count: periodCounts.afternoon, icon: <Sunset className="h-4 w-4 text-[#7C3AED]" />, bg: 'bg-[#EDE5FF]/70' },
                { key: 'evening', label: 'Evening', sub: '5 PM - 9 PM', count: periodCounts.evening, icon: <Moon className="h-4 w-4 text-[#7C3AED]" />, bg: 'bg-[#F3E8FF]/70' },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setSelectedPeriod(selectedPeriod === p.key ? 'all' : (p.key as typeof selectedPeriod))}
                  className={`rounded-2xl border p-3 text-center transition-all cursor-pointer ${
                    selectedPeriod === p.key ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20' : 'border-[#E2D9F3]'
                  } ${p.bg}`}
                >
                  <div className="flex justify-center mb-1">{p.icon}</div>
                  <div className="text-xs font-bold text-[#1F1738]">{p.label}</div>
                  <div className="text-[10px] text-[#6B6085]">{p.sub}</div>
                  <div className="mt-1 text-[11px] font-extrabold text-[#16A34A]">{p.count} free</div>
                </button>
              ))}
            </div>
          </div>

          {/* SIGNATURE DARK #2E2A4A "FIXED YOUR SCHEDULE" CONTAINER (Reference Image Screen 3!) */}
          <div className="rounded-[28px] bg-[#2E2A4A] text-white p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Fixed Your Schedule</h3>
              <input
                type="date"
                value={selectedDate}
                min={dates[0].date}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-1 text-xs text-white"
              />
            </div>

            {/* Choose Date Horizontal Strip */}
            <div>
              <div className="text-xs font-semibold text-white/70 mb-2.5">Choose Date</div>
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {dates.map((d) => {
                  const active = selectedDate === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDate(d.date)}
                      className={`rounded-2xl py-2.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#1F1738] shadow-md scale-105'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      <span className="text-sm sm:text-base font-extrabold">{d.dayNum}</span>
                      <span className="text-[10px] font-semibold">{d.weekday}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Choose Time Slots */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold text-white/70">Choose Time</span>
                <div className="flex items-center gap-2 text-[10px] text-white/70">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Available
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-white/30" /> Occupied
                  </span>
                </div>
              </div>

              {exceptionNote ? (
                <div className="rounded-2xl bg-white/10 p-4 text-center text-xs text-white/85">
                  {exceptionNote}
                </div>
              ) : displayedSlots.length === 0 ? (
                <div className="rounded-2xl bg-white/10 p-4 text-center text-xs text-white/85">
                  No consulting slots in this window. Try another period or date.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {displayedSlots.map((slot) => {
                    const isSelected = selectedTime === slot.startTime;
                    const isAvailable = slot.state === 'available';
                    const isReserved = slot.state === 'reserved';
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleSelectSlot(slot)}
                        title={slot.reason || slot.state}
                        className={`rounded-2xl py-2.5 px-2 text-center transition-all text-xs font-bold border ${
                          isSelected
                            ? 'bg-[#7C3AED] text-white border-[#DDD6FE] shadow-lg'
                            : isAvailable
                              ? 'bg-white text-[#1F1738] border-[#BBF7D0] hover:bg-[#ECFDF5] cursor-pointer'
                              : isReserved
                                ? 'bg-[#FEF3C7]/20 text-[#FDE68A] border-[#F59E0B]/40 cursor-not-allowed'
                                : 'bg-white/10 text-white/35 border-transparent line-through cursor-not-allowed'
                        }`}
                      >
                        <div>{formatTime12h(slot.startTime)}</div>
                        <div className="text-[9px] font-medium opacity-75">
                          {isSelected
                            ? 'Selected'
                            : isAvailable
                              ? 'Available'
                              : slot.state === 'reserved'
                                ? 'Held'
                                : 'Occupied'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {allBooked && (
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/10 p-3 text-xs">
                  <span>All slots booked on {selectedDate}.</span>
                  <Button size="sm" variant="gold" onClick={handleJoinWaitingList}>
                    Join Waiting List
                  </Button>
                </div>
              )}

              {alternatives.length > 0 && (
                <div className="mt-3 rounded-2xl bg-[#FEF2F2]/15 border border-[#FECACA]/30 p-3 text-xs space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-[#FECACA]">
                    <AlertCircle className="h-4 w-4" /> Alternative available slots:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {alternatives.map((alt) => (
                      <button
                        key={`${alt.slotDate}-${alt.startTime}`}
                        type="button"
                        onClick={() => {
                          setSelectedDate(alt.slotDate);
                          setSelectedTime(alt.startTime);
                        }}
                        className="rounded-xl bg-white text-[#1F1738] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        {alt.slotDate} · {formatTime12h(alt.startTime)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT / PATIENT DETAILS & CHECKOUT */}
        <div className="lg:col-span-5 space-y-5">
          <div className="cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738]">Patient & Visit Details</h3>

            <div>
              <label className="block text-xs font-bold text-[#1F1738] mb-1.5">Booking For</label>
              <div className="relative">
                <Users className="h-4 w-4 text-[#6B6085] absolute left-3.5 top-3.5" />
                <select
                  value={familyMemberId}
                  onChange={(e) => setFamilyMemberId(e.target.value)}
                  className="w-full h-11 pl-10 pr-3 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm font-semibold"
                >
                  <option value="">Myself (Primary Account)</option>
                  {familyMembers.map((fm) => (
                    <option key={fm.id} value={fm.id}>
                      {fm.full_name} ({fm.relationship})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1738] mb-1.5">Reason for Visit / Symptoms</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe your symptoms or reason for consultation..."
                className="w-full rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] p-3 text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1738] mb-2">Payment Method</label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { id: 'upi', label: 'UPI (Test Mode)' },
                  { id: 'card', label: 'Debit / Credit Card' },
                  { id: 'netbanking', label: 'Net Banking' },
                  { id: 'pay_at_hospital', label: 'Pay at Hospital' },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id as typeof paymentMethod)}
                    className={`rounded-2xl border p-3 font-bold flex items-center gap-2 cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'border-[#7C3AED] bg-[#EDE5FF] text-[#7C3AED]'
                        : 'border-[#E2D9F3] bg-white text-[#6B6085]'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" /> {pm.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[#6B6085] flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                Simulated Razorpay Test Checkout (no real card charged or stored).
              </p>
            </div>

            <div className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B6085]">Selected Slot</span>
                <span className="font-bold text-[#1F1738]">
                  {selectedTime ? `${selectedDate} · ${formatTime12h(selectedTime)}` : 'Not selected'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6085]">Consultation Fee</span>
                <span className="font-semibold">{formatInr(consultFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6085]">RamReddy Caresync Platform Fee</span>
                <span className="font-semibold">{formatInr(platformFee)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E2D9F3] text-sm font-extrabold text-[#1F1738]">
                <span>Total Payable</span>
                <span>{formatInr(totalAmount)}</span>
              </div>
            </div>

            <Button
              variant="gold"
              size="lg"
              className="w-full"
              disabled={!selectedTime || submitting}
              onClick={handleConfirm}
            >
              <CalendarPlus className="h-4 w-4" />
              {submitting ? 'Confirming Booking...' : `Confirm Appointment · ${formatInr(totalAmount)}`}
            </Button>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Confirm Bar */}
      <div className="md:hidden fixed bottom-20 inset-x-4 z-30">
        <Button
          variant="gold"
          size="lg"
          className="w-full shadow-xl"
          disabled={!selectedTime || submitting}
          onClick={handleConfirm}
        >
          <Clock className="h-4 w-4" />
          {selectedTime
            ? `Confirm ${formatTime12h(selectedTime)} · ${formatInr(totalAmount)}`
            : 'Select a Time Slot Above'}
        </Button>
      </div>
    </AppShell>
  );
}
