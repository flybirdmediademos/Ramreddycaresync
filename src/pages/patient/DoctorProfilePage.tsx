import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Phone,
  MessageSquare,
  BriefcaseMedical,
  GraduationCap,
  Award,
  Smile,
  Star,
  MessageCircle,
  Wallet,
  Clock,
  CheckCircle2,
  MapPin,
  Video,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, Skeleton } from '../../components/ui/Primitives';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';

interface DoctorDetail {
  id: string;
  fullName: string;
  specializationName: string;
  registrationNumber: string;
  registrationCouncil: string;
  bio: string;
  experienceYears: number;
  qualificationsSummary: string;
  languages: string[];
  services: string[];
  portraitUrl: string;
  rating: number;
  reviewCount: number;
  successRate: number;
  awardsCount: number;
  isVerified: boolean;
  onlineConsultationEnabled: boolean;
  affiliations: Array<{
    id: string;
    hospital_id: string;
    hospital_name: string;
    address: string;
    area: string;
    city: string;
    pincode: string;
    hospital_phone: string;
    consultation_fee: number;
    online_fee: number;
    slot_duration_minutes: number;
    is_primary: number;
  }>;
  schedules: Array<{
    hospital_id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
  }>;
  reviews: Array<{
    id: string;
    rating: number;
    comment: string;
    patient_name: string;
    hospital_name: string;
    created_at: string;
  }>;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DoctorProfilePage() {
  const { id } = useParams();
  const [doctor, setDoctor] = useState<DoctorDetail | null>(null);
  const [selectedHospId, setSelectedHospId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    apiFetch<{ doctor: DoctorDetail }>(`/api/doctors/${id}`)
      .then((res) => {
        setDoctor(res.doctor);
        const primary = res.doctor.affiliations.find((a) => a.is_primary === 1) || res.doctor.affiliations[0];
        if (primary) setSelectedHospId(primary.hospital_id);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <AppShell title="Doctor Details" showBack>
        <div className="space-y-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-32" />
          <Skeleton className="h-48" />
        </div>
      </AppShell>
    );
  }

  if (!doctor) {
    return (
      <AppShell title="Doctor Details" showBack>
        <div className="cs-card p-8 text-center">Doctor profile not found.</div>
      </AppShell>
    );
  }

  const activeAff =
    doctor.affiliations.find((a) => a.hospital_id === selectedHospId) || doctor.affiliations[0];
  const activeSchedules = doctor.schedules.filter((s) => s.hospital_id === activeAff?.hospital_id);

  return (
    <AppShell title="Doctor Details" showBack>
      <div className="space-y-6 pb-20 md:pb-4">
        {/* SPLIT HERO (Reference Image Screen 1 Style) */}
        <section className="cs-card p-5 sm:p-8 bg-gradient-to-br from-[#F7F3FC] via-[#FFFFFF] to-[#F3E8FF]/50">
          <div className="grid sm:grid-cols-12 gap-6 items-center">
            <div className="sm:col-span-5 flex justify-center">
              <div className="relative">
                <div className="absolute -inset-3 rounded-[32px] bg-[#F3E8FF]/80 -z-0" />
                <img
                  src={doctor.portraitUrl}
                  alt={doctor.fullName}
                  decoding="async"
                  className="relative z-10 h-56 w-48 sm:h-64 sm:w-56 rounded-[28px] object-cover object-top shadow-lg border-2 border-white"
                />
              </div>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="lavender">{doctor.specializationName}</Badge>
                {doctor.isVerified && (
                  <Badge tone="blue">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified · {doctor.registrationNumber}
                  </Badge>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1738]">{doctor.fullName}</h1>
              <p className="text-sm font-medium text-[#6B6085]">{doctor.qualificationsSummary}</p>
              <p className="text-xs text-[#6B6085]">
                Languages: <span className="font-semibold text-[#1F1738]">{doctor.languages.join(', ')}</span> ·{' '}
                {doctor.registrationCouncil}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {activeAff && (
                  <a
                    href={`tel:${activeAff.hospital_phone}`}
                    className="h-11 w-11 rounded-full bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center hover:bg-[#E9D5FF]"
                    title="Call Hospital Desk"
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                )}
                <Link
                  to={`/patient/book/${doctor.id}?hospitalId=${activeAff?.hospital_id || ''}&type=online`}
                  className="h-11 w-11 rounded-full bg-[#EDE5FF] text-[#7C3AED] flex items-center justify-center hover:bg-[#DDD6FE]"
                  title="Book Online Consultation"
                >
                  <MessageSquare className="h-4 w-4" />
                </Link>
                <Link to={`/patient/book/${doctor.id}?hospitalId=${activeAff?.hospital_id || ''}`}>
                  <Button variant="navy">
                    Book Appointment <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* DOCTOR INFORMATION STAT CARDS (Reference Image Screen 1) */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-[#1F1738]">Doctor Information</h2>
          <div className="grid grid-cols-3 gap-3">
            <div className="cs-card p-4 text-center">
              <div className="mx-auto mb-2 h-9 w-9 rounded-xl bg-[#F3E8FF] flex items-center justify-center text-[#6D28D9]">
                <BriefcaseMedical className="h-4 w-4" />
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#1F1738]">{doctor.experienceYears} Years</div>
              <div className="text-[11px] text-[#6B6085]">Experience</div>
            </div>
            <div className="cs-card p-4 text-center">
              <div className="mx-auto mb-2 h-9 w-9 rounded-xl bg-[#EDE5FF] flex items-center justify-center text-[#7C3AED]">
                <GraduationCap className="h-4 w-4" />
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#1F1738]">MD / DM</div>
              <div className="text-[11px] text-[#6B6085]">Verified Degree</div>
            </div>
            <div className="cs-card p-4 text-center">
              <div className="mx-auto mb-2 h-9 w-9 rounded-xl bg-[#FFF1E6] flex items-center justify-center text-[#EA580C]">
                <Award className="h-4 w-4" />
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#1F1738]">{doctor.awardsCount}+</div>
              <div className="text-[11px] text-[#6B6085]">Recognitions</div>
            </div>
          </div>

          {/* Light Blue Metric Banner */}
          <div className="rounded-[22px] bg-[#EDE5FF] border border-[#DDD6FE] px-4 py-4 grid grid-cols-3 divide-x divide-[#C4B5FD] text-center">
            <div>
              <div className="inline-flex items-center gap-1 text-base font-extrabold text-[#1F1738]">
                <Smile className="h-4 w-4 text-[#7C3AED]" /> {doctor.successRate}%
              </div>
              <div className="text-xs text-[#6B6085]">Patient Satisfaction</div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-base font-extrabold text-[#1F1738]">
                <Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" /> {doctor.rating}
              </div>
              <div className="text-xs text-[#6B6085]">Ratings</div>
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-base font-extrabold text-[#1F1738]">
                <MessageCircle className="h-4 w-4 text-[#7C3AED]" /> {doctor.reviewCount}+
              </div>
              <div className="text-xs text-[#6B6085]">Reviews</div>
            </div>
          </div>

          {/* Fee & Avg Session */}
          {activeAff && (
            <div className="grid grid-cols-2 gap-3">
              <div className="cs-card p-4 flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] text-[#16A34A] flex items-center justify-center">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-extrabold text-[#1F1738]">{formatInr(activeAff.consultation_fee)}</div>
                  <div className="text-xs text-[#6B6085]">In-Person Fee (Video {formatInr(activeAff.online_fee)})</div>
                </div>
              </div>
              <div className="cs-card p-4 flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#F3E8FF] text-[#7C3AED] flex items-center justify-center">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-extrabold text-[#1F1738]">{activeAff.slot_duration_minutes} Mins</div>
                  <div className="text-xs text-[#6B6085]">Avg. Consultation</div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* BIOGRAPHY & SERVICES */}
        <section className="cs-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#1F1738]">About {doctor.fullName}</h3>
            <p className="mt-1.5 text-sm text-[#6B6085] leading-relaxed">{doctor.bio}</p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B6085] mb-2">Medical Services</h4>
            <div className="flex flex-wrap gap-2">
              {doctor.services.map((srv) => (
                <Badge key={srv} tone="slate">
                  {srv}
                </Badge>
              ))}
              {doctor.onlineConsultationEnabled && (
                <Badge tone="green">
                  <Video className="h-3 w-3" /> Video Consultation Available
                </Badge>
              )}
            </div>
          </div>
        </section>

        {/* MULTI-HOSPITAL AFFILIATIONS & SCHEDULES */}
        <section className="cs-card p-5 space-y-4">
          <h3 className="text-base font-extrabold text-[#1F1738]">
            Hospital Affiliations & Consulting Schedules ({doctor.affiliations.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {doctor.affiliations.map((aff) => (
              <button
                key={aff.id}
                type="button"
                onClick={() => setSelectedHospId(aff.hospital_id)}
                className={`rounded-2xl px-4 py-2.5 text-left text-xs font-bold border transition-all cursor-pointer ${
                  activeAff?.hospital_id === aff.hospital_id
                    ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                    : 'bg-[#F7F3FC] text-[#1F1738] border-[#E2D9F3]'
                }`}
              >
                <div>{aff.hospital_name}</div>
                <div className="text-[11px] opacity-75 font-normal">
                  {aff.city} · Clinic {formatInr(aff.consultation_fee)} / Video {formatInr(aff.online_fee)}
                </div>
              </button>
            ))}
          </div>

          {activeAff && (
            <div className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#1F1738]">{activeAff.hospital_name}</div>
                  <div className="text-xs text-[#6B6085] flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3.5 w-3.5 text-[#7C3AED]" />
                    {activeAff.address}, {activeAff.area}, {activeAff.city} - {activeAff.pincode}
                  </div>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${activeAff.hospital_name} ${activeAff.city}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] hover:underline"
                >
                  Get Directions <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {activeSchedules.map((sc, i) => (
                  <div key={i} className="rounded-xl bg-white border border-[#E2D9F3] px-3 py-2 text-xs">
                    <div className="font-bold text-[#1F1738]">{DAYS[sc.day_of_week]}</div>
                    <div className="text-[#6B6085]">
                      {formatTime12h(sc.start_time)} – {formatTime12h(sc.end_time)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* PATIENT REVIEWS */}
        <section className="cs-card p-5 space-y-3">
          <h3 className="text-base font-extrabold text-[#1F1738]">Verified Patient Reviews</h3>
          {doctor.reviews.length === 0 ? (
            <p className="text-xs text-[#6B6085]">Verified reviews from completed consultations appear here.</p>
          ) : (
            <div className="space-y-3">
              {doctor.reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl bg-[#F7F3FC] p-4 border border-[#EFE9FA]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1F1738]">{rev.patient_name}</span>
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-[#1F1738]">
                      <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" /> {rev.rating}.0
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-[#6B6085] leading-relaxed">{rev.comment}</p>
                  <div className="mt-2 text-[11px] text-[#958AAD]">
                    Verified Consultation · {rev.hospital_name}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* STICKY MOBILE BOOKING CTA */}
      <div className="md:hidden fixed bottom-20 inset-x-4 z-30">
        <Link to={`/patient/book/${doctor.id}?hospitalId=${activeAff?.hospital_id || ''}`}>
          <Button variant="primary" size="lg" className="w-full shadow-xl">
            Book Appointment ({activeAff ? formatInr(activeAff.consultation_fee) : ''}) <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </AppShell>
  );
}
