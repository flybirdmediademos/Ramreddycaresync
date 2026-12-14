import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  Calendar,
  Video,
  FlaskConical,
  Pill,
  FileText,
  FolderHeart,
  Building2,
  Stethoscope,
  ArrowRight,
  Star,
  Heart,
  PhoneCall,
  AlertTriangle,
  Sparkles,
  Clock,
  CheckCircle2,
  Navigation,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import heroBannerImg from '../../assets/hero-consultation.jpg';
import { SpecializationIcon } from '../../components/illustrations/MedicalIllustrations';
import { Badge, Button, Skeleton } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

interface SpecializationRow {
  id: string;
  name: string;
  slug: string;
  icon_key: string;
  pastel_bg: string;
  accent_color: string;
  doctor_count: number;
}

interface DoctorItem {
  id: string;
  fullName: string;
  specializationName: string;
  pastelBg: string;
  accentColor: string;
  qualificationsSummary: string;
  experienceYears: number;
  portraitUrl: string;
  rating: number;
  reviewCount: number;
  primaryHospital: string;
  primaryCity: string;
  primaryArea: string;
  consultationFee: number;
  onlineConsultationEnabled: boolean;
  nextAvailableSlot: { date: string; startTime: string; hospitalId: string; hospitalName: string } | null;
}

interface HospitalItem {
  id: string;
  name: string;
  area: string;
  city: string;
  cover_image_url: string;
  rating: number;
  doctor_count: number;
  distanceKm: number | null;
  phone: string;
}

interface AppointmentItem {
  id: string;
  appointment_code: string;
  doctor_name: string;
  doctor_portrait: string;
  specialization_name: string;
  hospital_name: string;
  slot_date: string;
  start_time: string;
  status: string;
  consultation_type: string;
  token_number: number | null;
}

const CITIES = ['All Cities', 'Hyderabad', 'Visakhapatnam', 'Vijayawada', 'Guntur', 'Vizianagaram', 'Rajahmundry'];

export function PatientHomePage() {
  const { user, lastRealtimeTick } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [city, setCity] = useState('All Cities');
  const [searchText, setSearchText] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [specializations, setSpecializations] = useState<SpecializationRow[]>([]);
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const cityParam = city === 'All Cities' ? '' : `&city=${encodeURIComponent(city)}`;
        const geoParam = coords ? `&lat=${coords.lat}&lng=${coords.lng}` : '';
        const [specRes, docRes, hospRes, aptRes] = await Promise.all([
          apiFetch<{ specializations: SpecializationRow[] }>('/api/specializations'),
          apiFetch<{ doctors: DoctorItem[] }>(`/api/doctors?sort=earliest${cityParam}${geoParam}`),
          apiFetch<{ hospitals: HospitalItem[] }>(`/api/hospitals?${cityParam.replace('&', '')}${geoParam}`),
          apiFetch<{ appointments: AppointmentItem[] }>('/api/appointments'),
        ]);
        if (!active) return;
        setSpecializations(specRes.specializations);
        setDoctors(docRes.doctors);
        setHospitals(hospRes.hospitals);
        setAppointments(aptRes.appointments);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [city, coords, lastRealtimeTick]);

  const requestGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => undefined
    );
  };

  const firstName = user?.fullName?.split(' ')[0] || 'Ananya';
  const upcoming = appointments.find((a) =>
    ['confirmed', 'checked_in', 'waiting', 'in_consultation', 'pending'].includes(a.status)
  );
  const featuredDoc = doctors[0];

  const quickActions = [
    { label: 'Find a Doctor', to: '/patient/doctors', bg: 'bg-[#EDE5FF]', icon: <Stethoscope className="h-5 w-5 text-[#7C3AED]" /> },
    { label: 'Book Appointment', to: '/patient/doctors', bg: 'bg-[#F3E8FF]', icon: <Calendar className="h-5 w-5 text-[#7C3AED]" /> },
    { label: 'Video Consult', to: '/patient/doctors?consultationType=online', bg: 'bg-[#ECFDF5]', icon: <Video className="h-5 w-5 text-[#16A34A]" /> },
    { label: 'Lab Tests', to: '/patient/services?tab=labs', bg: 'bg-[#FFF1E6]', icon: <FlaskConical className="h-5 w-5 text-[#EA580C]" /> },
    { label: 'Medicines', to: '/patient/services?tab=pharmacy', bg: 'bg-[#EDE5FF]', icon: <Pill className="h-5 w-5 text-[#7C3AED]" /> },
    { label: 'Prescriptions', to: '/patient/records?tab=prescriptions', bg: 'bg-[#F3E8FF]', icon: <FileText className="h-5 w-5 text-[#9333EA]" /> },
    { label: 'Health Records', to: '/patient/records', bg: 'bg-[#ECFDF5]', icon: <FolderHeart className="h-5 w-5 text-[#059669]" /> },
    { label: 'Nearby Hospitals', to: '/patient/doctors?view=hospitals', bg: 'bg-[#FFF1E6]', icon: <Building2 className="h-5 w-5 text-[#D97706]" /> },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/patient/doctors?q=${encodeURIComponent(searchText)}${city !== 'All Cities' ? `&city=${encodeURIComponent(city)}` : ''}`);
  };

  return (
    <AppShell>
      <div className="space-y-7">
        {/* GREETING & LOCATION HEADER */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#7C3AED] text-white font-extrabold flex items-center justify-center shadow-md">
              {firstName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F1738]">
                {t('goodMorning')}, {firstName}!
              </h1>
              <p className="text-xs sm:text-sm text-[#6B6085]">{t('homeSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-2xl bg-white border border-[#E2D9F3] px-3 h-10 shadow-xs">
              <MapPin className="h-4 w-4 text-[#7C3AED]" />
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Select City"
                className="text-xs sm:text-sm font-semibold text-[#1F1738] bg-transparent focus:outline-none cursor-pointer"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={requestGps}
              title="Use Current GPS Location"
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9] hover:bg-[#E9D5FF] cursor-pointer"
            >
              <Navigation className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* LARGE SEARCH BAR */}
        <form onSubmit={handleSearch} className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-5 w-5 text-[#6B6085] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full h-13 pl-12 pr-4 rounded-2xl bg-white border border-[#E2D9F3] shadow-xs text-sm font-medium focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          <Button type="submit" variant="navy" className="h-13 px-5">
            Search
          </Button>
        </form>

        {/* PREMIUM HERO BANNER */}
        <section className="rounded-[28px] bg-gradient-to-br from-[#EDE5FF] via-[#FFFFFF] to-[#F3E8FF] border border-[#DDD6FE] p-6 sm:p-8 shadow-sm overflow-hidden">
          <div className="grid md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-7 space-y-3.5">
              <Badge tone="blue">
                <Sparkles className="h-3.5 w-3.5" /> Reddy Hospital Management · RamReddy Caresync
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1F1738] leading-tight">
                {t('heroTitle')}
              </h2>
              <p className="text-sm sm:text-base text-[#6B6085] max-w-lg">{t('heroDesc')}</p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link to="/patient/doctors">
                  <Button variant="primary">
                    {t('bookAppointment')} <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/patient/appointments">
                  <Button variant="outline">My Appointments</Button>
                </Link>
              </div>
            </div>
            <div className="md:col-span-5">
              <img
                src={heroBannerImg}
                alt="RamReddy Caresync Doctor Consultation"
                decoding="async"
                className="w-full h-44 sm:h-52 object-cover object-top rounded-3xl border border-white shadow-md"
              />
            </div>
          </div>
        </section>

        {/* UPCOMING APPOINTMENT CARD (IF ANY) */}
        {upcoming && (
          <section className="cs-card p-5 bg-gradient-to-r from-[#2E2A4A] to-[#43326E] text-white border-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={upcoming.doctor_portrait}
                  alt={upcoming.doctor_name}
                  decoding="async"
                  className="h-14 w-14 rounded-2xl object-cover object-top border-2 border-white/25"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#F6CF92]">
                      {t('upcomingApt')}
                    </span>
                    {upcoming.token_number && (
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                        Token #{upcoming.token_number}
                      </span>
                    )}
                  </div>
                  <div className="text-base font-bold">{upcoming.doctor_name}</div>
                  <div className="text-xs text-white/75">
                    {upcoming.specialization_name} · {upcoming.hospital_name}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-2 text-xs text-[#DDD6FE] font-semibold">
                    <Clock className="h-3.5 w-3.5" /> {upcoming.slot_date} at {formatTime12h(upcoming.start_time)}
                  </div>
                </div>
              </div>
              <Link to="/patient/appointments">
                <Button variant="gold" size="sm">
                  View Ticket & Queue <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </section>
        )}

        {/* 8 QUICK HEALTHCARE ACTION CARDS */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-lg font-extrabold text-[#1F1738]">{t('quickServices')}</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {quickActions.map((qa) => (
              <Link
                key={qa.label}
                to={qa.to}
                className="cs-card p-3.5 flex flex-col items-center text-center gap-2.5 hover:-translate-y-0.5 transition-all hover:border-[#7C3AED]/40"
              >
                <div className={`h-11 w-11 rounded-2xl ${qa.bg} flex items-center justify-center`}>
                  {qa.icon}
                </div>
                <span className="text-xs font-bold text-[#1F1738] leading-snug">{qa.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* FEATURED DOCTOR HERO CARD (Reference Image Style!) */}
        {featuredDoc && (
          <section className="grid lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 rounded-[26px] bg-gradient-to-br from-[#F3E8FF] via-[#EDE5FF] to-[#FFF1E6] border border-[#E9D5FF] p-5 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div>
                  <Badge tone="lavender">Top Specialist</Badge>
                  <h3 className="mt-2 text-xl font-extrabold text-[#1F1738]">{featuredDoc.fullName}</h3>
                  <p className="text-xs font-semibold text-[#6B6085]">{featuredDoc.specializationName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFavorites((f) => ({ ...f, [featuredDoc.id]: !f[featuredDoc.id] }))}
                  aria-label="Favourite doctor"
                  className="h-9 w-9 rounded-full bg-white/90 flex items-center justify-center shadow-xs cursor-pointer"
                >
                  <Heart
                    className={`h-4 w-4 ${favorites[featuredDoc.id] ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#6B6085]'}`}
                  />
                </button>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="space-y-2.5">
                  {featuredDoc.nextAvailableSlot && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-bold text-[#2E2A4A]">
                      <Calendar className="h-3.5 w-3.5 text-[#7C3AED]" />
                      {featuredDoc.nextAvailableSlot.date} · {formatTime12h(featuredDoc.nextAvailableSlot.startTime)}
                    </div>
                  )}
                  <div className="text-sm font-bold text-[#1F1738]">{featuredDoc.primaryHospital}</div>
                  <Link
                    to={`/patient/book/${featuredDoc.id}`}
                    className="inline-flex items-center gap-2 rounded-2xl bg-white/90 backdrop-blur px-4 py-2.5 text-xs font-bold text-[#1F1738] shadow-sm hover:bg-white"
                  >
                    Book An Appointment <ArrowRight className="h-3.5 w-3.5 text-[#7C3AED]" />
                  </Link>
                </div>
                <img
                  src={featuredDoc.portraitUrl}
                  alt={featuredDoc.fullName}
                  decoding="async"
                  className="h-36 w-28 sm:h-40 sm:w-32 rounded-2xl object-cover object-top shadow-md border-2 border-white shrink-0"
                />
              </div>
            </div>

            {/* SPECIALIZATIONS ("Complete Health Solutions") */}
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-extrabold text-[#1F1738]">{t('popularSpecs')}</h2>
                <Link to="/patient/doctors" className="text-xs font-bold text-[#7C3AED] hover:underline">
                  View all 17
                </Link>
              </div>
              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <Skeleton key={i} className="h-28" />
                  ))}
                </div>
              ) : (
                <div className="flex md:grid md:grid-cols-3 gap-3 overflow-x-auto cs-no-scrollbar pb-1">
                  {specializations.slice(0, 6).map((sp) => (
                    <Link
                      key={sp.id}
                      to={`/patient/doctors?specialization=${sp.slug}`}
                      className="min-w-[155px] md:min-w-0 cs-card p-4 flex flex-col justify-between hover:-translate-y-0.5 transition-all"
                    >
                      <div
                        className="h-11 w-11 rounded-2xl flex items-center justify-center"
                        style={{ backgroundColor: sp.pastel_bg }}
                      >
                        <SpecializationIcon iconKey={sp.icon_key} accentColor={sp.accent_color} className="h-5 w-5" />
                      </div>
                      <div className="mt-3">
                        <div className="text-sm font-bold text-[#1F1738] truncate">{sp.name}</div>
                        <div className="text-xs text-[#6B6085]">{sp.doctor_count} doctors available</div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* AVAILABLE DOCTORS TODAY */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-lg font-extrabold text-[#1F1738]">{t('availableToday')}</h2>
            <Link to="/patient/doctors?availability=today" className="text-xs font-bold text-[#7C3AED] hover:underline">
              See all ({doctors.length})
            </Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-64" />
              ))}
            </div>
          ) : (
            <div className="flex md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 overflow-x-auto cs-no-scrollbar pb-2">
              {doctors.slice(0, 8).map((doc) => (
                <div
                  key={doc.id}
                  className="min-w-[265px] md:min-w-0 cs-card p-4 flex flex-col justify-between hover:shadow-lg transition-all"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <img
                        src={doc.portraitUrl}
                        alt={doc.fullName}
                        loading="lazy"
                        decoding="async"
                        className="h-16 w-16 rounded-2xl object-cover object-top border border-[#E2D9F3] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-extrabold text-[#1F1738] truncate">{doc.fullName}</span>
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#7C3AED] shrink-0" />
                        </div>
                        <p className="text-xs font-semibold text-[#7C3AED] truncate">{doc.specializationName}</p>
                        <p className="text-[11px] text-[#6B6085] truncate">{doc.experienceYears} yrs exp</p>
                        <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#1F1738]">
                          <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" /> {doc.rating}
                          <span className="text-[#6B6085] font-normal">({doc.reviewCount})</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-2xl bg-[#F7F3FC] p-2.5 text-xs">
                      <div className="font-semibold text-[#1F1738] truncate">{doc.primaryHospital}</div>
                      <div className="text-[#6B6085] flex items-center justify-between mt-1">
                        <span>{doc.primaryCity}</span>
                        <span className="font-bold text-[#1F1738]">{formatInr(doc.consultationFee)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <Link to={`/patient/doctors/${doc.id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        Profile
                      </Button>
                    </Link>
                    <Link to={`/patient/book/${doc.id}`} className="flex-1">
                      <Button variant="primary" size="sm" className="w-full">
                        Book Now
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* NEARBY HOSPITALS */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-lg font-extrabold text-[#1F1738]">{t('nearbyHospitals')}</h2>
          </div>
          <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto cs-no-scrollbar pb-2">
            {hospitals.map((h) => (
              <div key={h.id} className="min-w-[280px] md:min-w-0 cs-card overflow-hidden flex flex-col">
                <img
                  src={h.cover_image_url}
                  alt={h.name}
                  loading="lazy"
                  decoding="async"
                  className="h-32 w-full object-cover"
                />
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="green">Open 24x7 ER</Badge>
                      <span className="inline-flex items-center gap-1 text-xs font-bold">
                        <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" /> {h.rating}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-[#1F1738]">{h.name}</h3>
                    <p className="text-xs text-[#6B6085] mt-0.5">
                      {h.area}, {h.city} {h.distanceKm !== null ? `· ${h.distanceKm} km away` : ''}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between pt-3 border-t border-[#EFE9FA]">
                    <span className="text-xs font-semibold text-[#7C3AED]">{h.doctor_count} Specialists</span>
                    <Link
                      to={`/patient/doctors?hospitalId=${h.id}`}
                      className="text-xs font-bold text-[#1F1738] hover:text-[#7C3AED] inline-flex items-center gap-1"
                    >
                      View Doctors <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* EMERGENCY ASSISTANCE BANNER */}
        <section className="rounded-[24px] bg-[#FEF2F2] border border-[#FECACA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#991B1B]">{t('emergencyTitle')}</h3>
              <p className="text-xs text-[#7F1D1D] mt-1 max-w-2xl leading-relaxed">
                {t('emergencyDisclaimer')}
              </p>
            </div>
          </div>
          <a href="tel:108">
            <Button variant="danger" size="sm">
              <PhoneCall className="h-4 w-4" /> Call Ambulance (108)
            </Button>
          </a>
        </section>
      </div>
    </AppShell>
  );
}
