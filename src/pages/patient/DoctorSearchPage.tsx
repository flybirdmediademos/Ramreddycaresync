import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  MapPin,
  Star,
  CheckCircle2,
  Heart,
  AlertTriangle,
  Sparkles,
  X,
  RotateCcw,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, EmptyState, Modal, Skeleton } from '../../components/ui/Primitives';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';

interface DoctorSearchItem {
  id: string;
  fullName: string;
  specializationName: string;
  specializationSlug: string;
  qualificationsSummary: string;
  experienceYears: number;
  gender: string;
  languages: string[];
  portraitUrl: string;
  rating: number;
  reviewCount: number;
  primaryHospital: string;
  primaryCity: string;
  primaryArea: string;
  consultationFee: number;
  onlineConsultationEnabled: boolean;
  distanceKm: number | null;
  nextAvailableSlot: { date: string; startTime: string; hospitalId: string; hospitalName: string } | null;
}

interface SymptomItem {
  id: string;
  name: string;
  isUrgent: boolean;
  emergencyGuidance: string | null;
}

interface SpecializationItem {
  id: string;
  name: string;
  slug: string;
}

export function DoctorSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [symptom, setSymptom] = useState(searchParams.get('symptom') || '');
  const [specialization, setSpecialization] = useState(searchParams.get('specialization') || '');
  const [hospitalId, setHospitalId] = useState(searchParams.get('hospitalId') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [availability, setAvailability] = useState(searchParams.get('availability') || '');
  const [customDate, setCustomDate] = useState('');
  const [period, setPeriod] = useState('');
  const [consultationType, setConsultationType] = useState(searchParams.get('consultationType') || '');
  const [gender, setGender] = useState('');
  const [language, setLanguage] = useState('');
  const [maxFee, setMaxFee] = useState('');
  const [minExp, setMinExp] = useState('');
  const [minRating, setMinRating] = useState('');
  const [sort, setSort] = useState('earliest');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [filterOpen, setFilterOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [doctors, setDoctors] = useState<DoctorSearchItem[]>([]);
  const [urgentWarning, setUrgentWarning] = useState<string | null>(null);
  const [symptomsList, setSymptomsList] = useState<SymptomItem[]>([]);
  const [specsList, setSpecsList] = useState<SpecializationItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(['Cardiology', 'Fever', 'Hyderabad']);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});

  useEffect(() => {
    Promise.all([
      apiFetch<{ symptoms: SymptomItem[] }>('/api/symptoms'),
      apiFetch<{ specializations: SpecializationItem[] }>('/api/specializations'),
    ]).then(([symRes, spRes]) => {
      setSymptomsList(symRes.symptoms);
      setSpecsList(spRes.specializations);
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (symptom) params.set('symptom', symptom);
    if (specialization) params.set('specialization', specialization);
    if (hospitalId) params.set('hospitalId', hospitalId);
    if (city) params.set('city', city);
    if (area) params.set('area', area);
    if (pincode) params.set('pincode', pincode);
    if (availability) params.set('availability', availability);
    if (availability === 'custom' && customDate) params.set('date', customDate);
    if (period) params.set('period', period);
    if (consultationType) params.set('consultationType', consultationType);
    if (gender) params.set('gender', gender);
    if (language) params.set('language', language);
    if (maxFee) params.set('maxFee', maxFee);
    if (minExp) params.set('minExperience', minExp);
    if (minRating) params.set('minRating', minRating);
    if (sort) params.set('sort', sort);
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lng', String(coords.lng));
    }

    apiFetch<{ doctors: DoctorSearchItem[]; urgentWarning: string | null }>(`/api/doctors?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setDoctors(res.doctors);
        setUrgentWarning(res.urgentWarning);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    q,
    symptom,
    specialization,
    hospitalId,
    city,
    area,
    pincode,
    availability,
    customDate,
    period,
    consultationType,
    gender,
    language,
    maxFee,
    minExp,
    minRating,
    sort,
    coords,
  ]);

  const clearFilters = () => {
    setQ('');
    setSymptom('');
    setSpecialization('');
    setHospitalId('');
    setCity('');
    setArea('');
    setPincode('');
    setAvailability('');
    setCustomDate('');
    setPeriod('');
    setConsultationType('');
    setGender('');
    setLanguage('');
    setMaxFee('');
    setMinExp('');
    setMinRating('');
    setSort('earliest');
    setSearchParams({});
  };

  const useGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setSort('nearest');
    });
  };

  const applySearch = (term: string) => {
    setQ(term);
    if (term.trim() && !recentSearches.includes(term.trim())) {
      setRecentSearches((prev) => [term.trim(), ...prev.slice(0, 4)]);
    }
  };

  return (
    <AppShell title="Explore Doctors" showBack>
      <div className="space-y-5">
        {/* Heading inspired by reference image */}
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1F1738] tracking-tight inline-flex items-center gap-2">
            The right Doctor, for your needs. <Sparkles className="h-6 w-6 text-[#F59E0B]" />
          </h2>
          <p className="text-sm text-[#6B6085] mt-1">
            Filter by symptom, specialization, hospital, city, timing, and fee across Reddy Hospital Management.
          </p>
        </div>

        {/* Search bar + GPS Pin */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#6B6085] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => applySearch(e.target.value)}
              placeholder="Search by doctor name, symptom, hospital, city..."
              className="w-full h-12 pl-11 pr-4 rounded-2xl bg-white border border-[#E2D9F3] text-sm font-medium focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          <button
            type="button"
            onClick={useGps}
            title="Sort by Nearest GPS Distance"
            className="h-12 w-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center hover:bg-[#E9D5FF] cursor-pointer shrink-0"
          >
            <MapPin className="h-5 w-5" />
          </button>
        </div>

        {/* Horizontal Filter Chips (Reference Image Style) */}
        <div className="flex items-center gap-2 overflow-x-auto cs-no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#FFF1E6] border border-[#FED7AA] px-3.5 h-10 text-xs font-bold text-[#C2410C] shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" /> All Filters
          </button>

          <button
            type="button"
            onClick={() => setAvailability(availability === 'today' ? '' : 'today')}
            className={`rounded-2xl px-3.5 h-10 text-xs font-bold shrink-0 border cursor-pointer transition-all ${
              availability === 'today'
                ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                : 'bg-[#FFF1E6]/70 text-[#1F1738] border-[#E2D9F3]'
            }`}
          >
            Available Today
          </button>

          <button
            type="button"
            onClick={() => setConsultationType(consultationType === 'online' ? '' : 'online')}
            className={`rounded-2xl px-3.5 h-10 text-xs font-bold shrink-0 border cursor-pointer transition-all ${
              consultationType === 'online'
                ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                : 'bg-white text-[#1F1738] border-[#E2D9F3]'
            }`}
          >
            Online Video Consult
          </button>

          {['Hyderabad', 'Visakhapatnam', 'Vijayawada', 'Guntur'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(city === c ? '' : c)}
              className={`rounded-2xl px-3.5 h-10 text-xs font-bold shrink-0 border cursor-pointer ${
                city === c
                  ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                  : 'bg-white text-[#6B6085] border-[#E2D9F3]'
              }`}
            >
              {c}
            </button>
          ))}

          {(q || symptom || specialization || city || availability || consultationType || hospitalId || maxFee) && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-2xl bg-[#FEF2F2] px-3 h-10 text-xs font-bold text-[#DC2626] shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>

        {/* Symptom selector + Recent searches */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#6B6085]">By Symptom:</span>
            <select
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-3 text-xs font-semibold text-[#1F1738]"
            >
              <option value="">Any symptom</option>
              {symptomsList.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name} {s.isUrgent ? '(Urgent)' : ''}
                </option>
              ))}
            </select>
            <div className="hidden sm:flex items-center gap-1.5">
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQ(term)}
                  className="rounded-full bg-[#EFE9FA] px-2.5 py-1 text-[11px] font-semibold text-[#53486E] hover:bg-[#E2D9F3] cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#6B6085]">{doctors.length} matching doctors</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort Doctors"
              className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-3 text-xs font-bold text-[#1F1738]"
            >
              <option value="earliest">Earliest Available</option>
              <option value="nearest">Nearest Doctor</option>
              <option value="highest_rated">Highest Rated</option>
              <option value="lowest_fee">Lowest Fee</option>
              <option value="most_experienced">Most Experienced</option>
            </select>
          </div>
        </div>

        {/* Urgent Symptom Guidance Banner */}
        {urgentWarning && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#991B1B] font-semibold">{urgentWarning}</div>
          </div>
        )}

        {/* Doctor Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-60" />
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No matching doctors found"
            description="Try clearing some filters or choosing another city or date."
            action={<Button onClick={clearFilters}>Clear All Filters</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {doctors.map((doc) => (
              <div key={doc.id} className="cs-card p-5 flex flex-col justify-between hover:shadow-xl transition-all">
                <div>
                  <div className="flex items-start gap-3.5">
                    <div className="relative shrink-0">
                      <img
                        src={doc.portraitUrl}
                        alt={doc.fullName}
                        loading="lazy"
                        decoding="async"
                        className="h-20 w-20 rounded-2xl object-cover object-top border border-[#E2D9F3]"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <h3 className="text-base font-extrabold text-[#1F1738] truncate">{doc.fullName}</h3>
                            <CheckCircle2 className="h-4 w-4 text-[#7C3AED] shrink-0" />
                          </div>
                          <p className="text-xs font-bold text-[#7C3AED]">{doc.specializationName}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFavorites((f) => ({ ...f, [doc.id]: !f[doc.id] }))}
                          className="h-8 w-8 rounded-full bg-[#F7F3FC] flex items-center justify-center cursor-pointer"
                        >
                          <Heart
                            className={`h-4 w-4 ${favorites[doc.id] ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#958AAD]'}`}
                          />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#6B6085] line-clamp-1">{doc.qualificationsSummary}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#1F1738] inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" /> {doc.rating} ({doc.reviewCount})
                        </span>
                        <span className="text-[#D2C5EC]">•</span>
                        <span className="text-[#6B6085] font-semibold">{doc.experienceYears} yrs exp</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl bg-[#F7F3FC] border border-[#EFE9FA] p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1F1738] truncate">{doc.primaryHospital}</span>
                      <span className="font-extrabold text-[#1F1738]">{formatInr(doc.consultationFee)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[#6B6085]">
                      <span>
                        {doc.primaryArea}, {doc.primaryCity}
                        {doc.distanceKm !== null ? ` (${doc.distanceKm} km)` : ''}
                      </span>
                      {doc.onlineConsultationEnabled && <Badge tone="lavender">Video Ready</Badge>}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#EFE9FA] space-y-3">
                  {doc.nextAvailableSlot && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#6B6085]">Next Available</span>
                      <Badge tone="green">
                        {doc.nextAvailableSlot.date} · {formatTime12h(doc.nextAvailableSlot.startTime)}
                      </Badge>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Link to={`/patient/doctors/${doc.id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        View Profile
                      </Button>
                    </Link>
                    <Link to={`/patient/book/${doc.id}`} className="flex-1">
                      <Button variant="primary" size="sm" className="w-full">
                        Book Now
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Advanced Filter Modal / Bottom Sheet */}
        <Modal open={filterOpen} onClose={() => setFilterOpen(false)} title="Advanced Doctor Filters">
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Specialization</label>
                <select
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">All Specializations</option>
                  {specsList.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">All Cities</option>
                  <option>Hyderabad</option>
                  <option>Visakhapatnam</option>
                  <option>Vijayawada</option>
                  <option>Guntur</option>
                  <option>Vizianagaram</option>
                  <option>Rajahmundry</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Area</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g., Banjara Hills"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Pincode</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="e.g., 500034"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Availability Date</label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">Any Date</option>
                  <option value="today">Available Today</option>
                  <option value="tomorrow">Available Tomorrow</option>
                  <option value="custom">Custom Date</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Time of Day</label>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">Any Time</option>
                  <option value="morning">Morning (Before 12 PM)</option>
                  <option value="afternoon">Afternoon (12 PM – 5 PM)</option>
                  <option value="evening">Evening (After 5 PM)</option>
                </select>
              </div>
            </div>

            {availability === 'custom' && (
              <div>
                <label className="block font-bold mb-1">Pick Custom Date</label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">Max Fee (INR)</label>
                <input
                  type="number"
                  value={maxFee}
                  onChange={(e) => setMaxFee(e.target.value)}
                  placeholder="900"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Min Exp (Yrs)</label>
                <input
                  type="number"
                  value={minExp}
                  onChange={(e) => setMinExp(e.target.value)}
                  placeholder="10"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Min Rating</label>
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">Any</option>
                  <option value="4.5">4.5+</option>
                  <option value="4.8">4.8+</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Doctor Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">Any</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Language Spoken</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                >
                  <option value="">Any Language</option>
                  <option value="English">English</option>
                  <option value="Telugu">Telugu</option>
                  <option value="Hindi">Hindi</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-3">
              <Button variant="outline" className="flex-1" onClick={clearFilters}>
                <X className="h-4 w-4" /> Reset
              </Button>
              <Button variant="navy" className="flex-1" onClick={() => setFilterOpen(false)}>
                Apply Filters ({doctors.length})
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
