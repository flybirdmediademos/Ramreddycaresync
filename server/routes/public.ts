import { Router } from 'express';
import { getDb } from '../db/schema.js';
import { computeDoctorSlots, getLocalTodayDate, getPeriod } from '../services/availability.js';

export const publicRouter = Router();

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

publicRouter.get('/specializations', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, COUNT(DISTINCT d.id) as doctor_count
       FROM specializations s
       LEFT JOIN doctors d ON d.specialization_id = s.id AND d.is_verified = 1
       WHERE s.is_active = 1
       GROUP BY s.id
       ORDER BY s.display_order ASC, s.name ASC`
    )
    .all();
  res.json({ specializations: rows });
});

publicRouter.get('/symptoms', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const db = getDb();
  const symptoms = db
    .prepare(
      `SELECT sym.*,
        GROUP_CONCAT(sp.id || '::' || sp.name, '||') as mapped_specs
       FROM symptoms sym
       LEFT JOIN symptom_specialization_mappings ssm ON ssm.symptom_id = sym.id
       LEFT JOIN specializations sp ON sp.id = ssm.specialization_id AND sp.is_active = 1
       WHERE (? = '' OR lower(sym.name) LIKE '%' || ? || '%' OR lower(sym.category) LIKE '%' || ? || '%')
       GROUP BY sym.id
       ORDER BY sym.is_urgent DESC, sym.name ASC`
    )
    .all(q, q, q) as Array<{
    id: string;
    name: string;
    category: string;
    is_urgent: number;
    emergency_guidance: string | null;
    mapped_specs: string | null;
  }>;

  res.json({
    symptoms: symptoms.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      isUrgent: s.is_urgent === 1,
      emergencyGuidance: s.emergency_guidance,
      specializations: s.mapped_specs
        ? s.mapped_specs.split('||').map((item) => {
            const [id, name] = item.split('::');
            return { id, name };
          })
        : [],
    })),
  });
});

publicRouter.get('/locations', (_req, res) => {
  const db = getDb();
  const cities = db
    .prepare(
      `SELECT DISTINCT city, state, COUNT(*) as hospital_count
       FROM hospitals
       WHERE verification_status = 'approved'
       GROUP BY city, state
       ORDER BY city ASC`
    )
    .all();
  res.json({ cities });
});

publicRouter.get('/hospitals', (req, res) => {
  const city = String(req.query.city || '').trim();
  const area = String(req.query.area || '').trim();
  const pincode = String(req.query.pincode || '').trim();
  const emergencyOnly = req.query.emergency === 'true';
  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT h.*,
        (SELECT COUNT(DISTINCT dha.doctor_id) FROM doctor_hospital_affiliations dha WHERE dha.hospital_id = h.id AND dha.is_active = 1) as doctor_count,
        (SELECT COUNT(*) FROM departments dep WHERE dep.hospital_id = h.id AND dep.is_active = 1) as department_count
       FROM hospitals h
       WHERE h.verification_status = 'approved'
         AND (? = '' OR lower(h.city) = lower(?))
         AND (? = '' OR lower(h.area) LIKE '%' || lower(?) || '%')
         AND (? = '' OR h.pincode = ?)
         AND (? = 0 OR h.is_emergency_available = 1)
       ORDER BY h.rating DESC, h.name ASC`
    )
    .all(city, city, area, area, pincode, pincode, emergencyOnly ? 1 : 0) as Array<Record<string, unknown>>;

  const branches = db.prepare('SELECT * FROM hospital_branches WHERE is_active = 1').all() as Array<
    Record<string, unknown>
  >;

  const result = rows.map((h) => {
    const distanceKm =
      lat !== null && lng !== null && typeof h.latitude === 'number' && typeof h.longitude === 'number'
        ? haversineKm(lat, lng, h.latitude, h.longitude)
        : null;
    return {
      ...h,
      working_hours: JSON.parse(String(h.working_hours_json || '{}')),
      branches: branches.filter((b) => b.hospital_id === h.id),
      distanceKm,
    };
  });

  if (lat !== null && lng !== null) {
    result.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  res.json({ hospitals: result });
});

publicRouter.get('/doctors', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const symptom = String(req.query.symptom || '').trim().toLowerCase();
  const specializationId = String(req.query.specializationId || '').trim();
  const specializationSlug = String(req.query.specialization || '').trim();
  const hospitalId = String(req.query.hospitalId || '').trim();
  const hospitalName = String(req.query.hospitalName || '').trim().toLowerCase();
  const department = String(req.query.department || '').trim().toLowerCase();
  const state = String(req.query.state || '').trim().toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();
  const area = String(req.query.area || '').trim().toLowerCase();
  const pincode = String(req.query.pincode || '').trim();
  const minFee = req.query.minFee ? Number(req.query.minFee) : null;
  const maxFee = req.query.maxFee ? Number(req.query.maxFee) : null;
  const minExperience = req.query.minExperience ? Number(req.query.minExperience) : null;
  const gender = String(req.query.gender || '').trim();
  const language = String(req.query.language || '').trim().toLowerCase();
  const minRating = req.query.minRating ? Number(req.query.minRating) : null;
  const consultationType = String(req.query.consultationType || '').trim(); // in_person | online
  const availability = String(req.query.availability || '').trim(); // today | tomorrow | custom
  const customDate = String(req.query.date || '').trim();
  const slotPeriod = String(req.query.period || '').trim(); // morning | afternoon | evening
  const sort = String(req.query.sort || 'earliest').trim();
  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;
  const maxDistanceKm = req.query.maxDistanceKm ? Number(req.query.maxDistanceKm) : null;

  const db = getDb();

  // Resolve symptom -> matching specialization IDs and urgent guidance
  const symptomSpecIds: string[] = [];
  let urgentWarning: string | null = null;
  if (symptom) {
    const symRows = db
      .prepare(
        `SELECT sym.is_urgent, sym.emergency_guidance, ssm.specialization_id
         FROM symptoms sym
         LEFT JOIN symptom_specialization_mappings ssm ON ssm.symptom_id = sym.id
         WHERE lower(sym.name) LIKE '%' || ? || '%'`
      )
      .all(symptom) as Array<{
      is_urgent: number;
      emergency_guidance: string | null;
      specialization_id: string | null;
    }>;
    for (const r of symRows) {
      if (r.specialization_id) symptomSpecIds.push(r.specialization_id);
      if (r.is_urgent === 1 && r.emergency_guidance) {
        urgentWarning = r.emergency_guidance;
      }
    }
  }

  const rawDoctors = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone,
        sp.name as specialization_name, sp.slug as specialization_slug, sp.pastel_bg, sp.accent_color
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       WHERE d.is_verified = 1 AND u.is_active = 1`
    )
    .all() as Array<Record<string, unknown>>;

  interface AffiliationRow {
    id: string;
    doctor_id: string;
    hospital_id: string;
    hospital_name: string;
    city: string;
    state: string;
    area: string;
    pincode: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
    department_name: string | null;
    consultation_fee: number;
    online_fee: number;
    is_primary: number;
  }

  const affiliations = db
    .prepare(
      `SELECT dha.*, h.name as hospital_name, h.city, h.state, h.area, h.pincode, h.address, h.latitude, h.longitude,
        dep.name as department_name
       FROM doctor_hospital_affiliations dha
       JOIN hospitals h ON h.id = dha.hospital_id
       LEFT JOIN departments dep ON dep.id = dha.department_id
       WHERE dha.is_active = 1 AND h.verification_status = 'approved'`
    )
    .all() as unknown as AffiliationRow[];

  const today = getLocalTodayDate();
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(Date.now() + 86400000)
  );

  const targetDate =
    availability === 'today'
      ? today
      : availability === 'tomorrow'
        ? tomorrow
        : availability === 'custom' && customDate
          ? customDate
          : null;

  const enriched = rawDoctors
    .map((doc) => {
      const docAffs = affiliations
        .filter((a) => a.doctor_id === doc.id)
        .map((a) => {
          const dist =
            lat !== null && lng !== null && typeof a.latitude === 'number' && typeof a.longitude === 'number'
              ? haversineKm(lat, lng, a.latitude, a.longitude)
              : null;
          return { ...a, distanceKm: dist };
        });

      const primaryAff = docAffs.find((a) => a.is_primary === 1) || docAffs[0];
      const languages: string[] = JSON.parse(String(doc.languages_json || '[]'));
      const services: string[] = JSON.parse(String(doc.services_json || '[]'));

      // Find next available slot across primary affiliation (or matching hospital)
      const checkAff = hospitalId
        ? docAffs.find((a) => a.hospital_id === hospitalId) || primaryAff
        : primaryAff;

      let nextAvailableSlot: { date: string; startTime: string; hospitalId: string; hospitalName: string } | null = null;
      let matchesAvailabilityFilter = true;

      if (checkAff) {
        if (targetDate) {
          const { slots } = computeDoctorSlots({
            doctorId: String(doc.id),
            hospitalId: String(checkAff.hospital_id),
            date: targetDate,
          });
          const free = slots.filter(
            (s) => s.state === 'available' && (!slotPeriod || getPeriod(s.startTime) === slotPeriod)
          );
          if (free.length === 0) {
            matchesAvailabilityFilter = false;
          } else {
            nextAvailableSlot = {
              date: targetDate,
              startTime: free[0].startTime,
              hospitalId: String(checkAff.hospital_id),
              hospitalName: String(checkAff.hospital_name),
            };
          }
        } else {
          // Find earliest in next 4 days
          for (let i = 0; i < 4 && !nextAvailableSlot; i++) {
            const dStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
              new Date(Date.now() + i * 86400000)
            );
            const { slots } = computeDoctorSlots({
              doctorId: String(doc.id),
              hospitalId: String(checkAff.hospital_id),
              date: dStr,
            });
            const free = slots.filter(
              (s) => s.state === 'available' && (!slotPeriod || getPeriod(s.startTime) === slotPeriod)
            );
            if (free.length > 0) {
              nextAvailableSlot = {
                date: dStr,
                startTime: free[0].startTime,
                hospitalId: String(checkAff.hospital_id),
                hospitalName: String(checkAff.hospital_name),
              };
            }
          }
          if (slotPeriod && !nextAvailableSlot) {
            matchesAvailabilityFilter = false;
          }
        }
      } else {
        matchesAvailabilityFilter = false;
      }

      const minDocFee = docAffs.length > 0 ? Math.min(...docAffs.map((a) => Number(a.consultation_fee))) : 0;
      const minDistKm =
        docAffs.some((a) => a.distanceKm !== null)
          ? Math.min(...docAffs.map((a) => a.distanceKm ?? 9999))
          : null;

      return {
        id: String(doc.id),
        userId: String(doc.user_id),
        fullName: String(doc.full_name),
        specializationId: String(doc.specialization_id),
        specializationName: String(doc.specialization_name),
        specializationSlug: String(doc.specialization_slug),
        pastelBg: String(doc.pastel_bg),
        accentColor: String(doc.accent_color),
        registrationNumber: String(doc.registration_number),
        bio: String(doc.bio),
        experienceYears: Number(doc.experience_years),
        qualificationsSummary: String(doc.qualifications_summary),
        gender: String(doc.gender),
        languages,
        services,
        portraitUrl: String(doc.portrait_url),
        rating: Number(doc.rating),
        reviewCount: Number(doc.review_count),
        successRate: Number(doc.success_rate),
        awardsCount: Number(doc.awards_count),
        isVerified: doc.is_verified === 1,
        onlineConsultationEnabled: doc.online_consultation_enabled === 1,
        affiliations: docAffs,
        primaryHospital: primaryAff ? String(primaryAff.hospital_name) : '',
        primaryCity: primaryAff ? String(primaryAff.city) : '',
        primaryArea: primaryAff ? String(primaryAff.area) : '',
        consultationFee: checkAff ? Number(checkAff.consultation_fee) : minDocFee,
        onlineFee: checkAff ? Number(checkAff.online_fee) : minDocFee,
        nextAvailableSlot,
        distanceKm: minDistKm,
        matchesAvailabilityFilter,
      };
    })
    .filter((doc) => {
      if (!doc.matchesAvailabilityFilter) return false;
      if (q) {
        const hay = [
          doc.fullName,
          doc.specializationName,
          doc.qualificationsSummary,
          doc.bio,
          ...doc.affiliations.map((a) => `${a.hospital_name} ${a.city} ${a.area} ${a.department_name || ''}`),
          ...doc.services,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q) && !symptomSpecIds.includes(doc.specializationId)) {
          return false;
        }
      }
      if (symptom && symptomSpecIds.length > 0 && !symptomSpecIds.includes(doc.specializationId)) {
        return false;
      }
      if (specializationId && doc.specializationId !== specializationId) return false;
      if (specializationSlug && doc.specializationSlug !== specializationSlug) return false;
      if (hospitalId && !doc.affiliations.some((a) => a.hospital_id === hospitalId)) return false;
      if (hospitalName && !doc.affiliations.some((a) => String(a.hospital_name).toLowerCase().includes(hospitalName)))
        return false;
      if (
        department &&
        !doc.affiliations.some((a) => String(a.department_name || doc.specializationName).toLowerCase().includes(department))
      )
        return false;
      if (state && !doc.affiliations.some((a) => String(a.state).toLowerCase() === state)) return false;
      if (city && !doc.affiliations.some((a) => String(a.city).toLowerCase() === city)) return false;
      if (area && !doc.affiliations.some((a) => String(a.area).toLowerCase().includes(area))) return false;
      if (pincode && !doc.affiliations.some((a) => String(a.pincode) === pincode)) return false;
      if (minFee !== null && doc.consultationFee < minFee) return false;
      if (maxFee !== null && doc.consultationFee > maxFee) return false;
      if (minExperience !== null && doc.experienceYears < minExperience) return false;
      if (gender && doc.gender.toLowerCase() !== gender.toLowerCase()) return false;
      if (language && !doc.languages.some((l) => l.toLowerCase().includes(language))) return false;
      if (minRating !== null && doc.rating < minRating) return false;
      if (consultationType === 'online' && !doc.onlineConsultationEnabled) return false;
      if (maxDistanceKm !== null && doc.distanceKm !== null && doc.distanceKm > maxDistanceKm) return false;
      return true;
    });

  // Sort results
  enriched.sort((a, b) => {
    switch (sort) {
      case 'nearest':
        return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
      case 'highest_rated':
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      case 'lowest_fee':
        return a.consultationFee - b.consultationFee;
      case 'most_experienced':
        return b.experienceYears - a.experienceYears;
      case 'earliest':
      default: {
        const aKey = a.nextAvailableSlot ? `${a.nextAvailableSlot.date} ${a.nextAvailableSlot.startTime}` : '9999';
        const bKey = b.nextAvailableSlot ? `${b.nextAvailableSlot.date} ${b.nextAvailableSlot.startTime}` : '9999';
        return aKey.localeCompare(bKey);
      }
    }
  });

  res.json({
    doctors: enriched,
    total: enriched.length,
    urgentWarning,
  });
});

publicRouter.get('/doctors/:id', (req, res) => {
  const db = getDb();
  const doc = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone,
        sp.name as specialization_name, sp.slug as specialization_slug, sp.pastel_bg, sp.accent_color
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN specializations sp ON sp.id = d.specialization_id
       WHERE d.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Doctor not found' });
    return;
  }

  const qualifications = db
    .prepare('SELECT * FROM doctor_qualifications WHERE doctor_id = ? ORDER BY year_completed DESC')
    .all(req.params.id);

  const affiliations = db
    .prepare(
      `SELECT dha.*, h.name as hospital_name, h.address, h.area, h.city, h.state, h.pincode, h.phone as hospital_phone,
        h.latitude, h.longitude, dep.name as department_name
       FROM doctor_hospital_affiliations dha
       JOIN hospitals h ON h.id = dha.hospital_id
       LEFT JOIN departments dep ON dep.id = dha.department_id
       WHERE dha.doctor_id = ? AND dha.is_active = 1`
    )
    .all(req.params.id);

  const schedules = db
    .prepare(
      `SELECT * FROM doctor_schedules WHERE doctor_id = ? AND is_active = 1 ORDER BY day_of_week ASC, start_time ASC`
    )
    .all(req.params.id);

  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.is_verified_consultation, r.created_at,
        u.full_name as patient_name, h.name as hospital_name
       FROM reviews r
       JOIN patients p ON p.id = r.patient_id
       JOIN users u ON u.id = p.user_id
       JOIN hospitals h ON h.id = r.hospital_id
       WHERE r.doctor_id = ? AND r.moderation_status = 'published'
       ORDER BY r.created_at DESC LIMIT 20`
    )
    .all(req.params.id);

  res.json({
    doctor: {
      id: doc.id,
      fullName: doc.full_name,
      specializationId: doc.specialization_id,
      specializationName: doc.specialization_name,
      specializationSlug: doc.specialization_slug,
      pastelBg: doc.pastel_bg,
      accentColor: doc.accent_color,
      registrationNumber: doc.registration_number,
      registrationCouncil: doc.registration_council,
      bio: doc.bio,
      experienceYears: doc.experience_years,
      qualificationsSummary: doc.qualifications_summary,
      gender: doc.gender,
      languages: JSON.parse(String(doc.languages_json || '[]')),
      services: JSON.parse(String(doc.services_json || '[]')),
      portraitUrl: doc.portrait_url,
      rating: doc.rating,
      reviewCount: doc.review_count,
      successRate: doc.success_rate,
      awardsCount: doc.awards_count,
      isVerified: doc.is_verified === 1,
      onlineConsultationEnabled: doc.online_consultation_enabled === 1,
      qualifications,
      affiliations,
      schedules,
      reviews,
    },
  });
});

publicRouter.get('/doctors/:id/slots', (req, res) => {
  const hospitalId = String(req.query.hospitalId || '');
  const date = String(req.query.date || getLocalTodayDate());
  if (!hospitalId) {
    res.status(400).json({ error: 'hospitalId query parameter is required.' });
    return;
  }
  const result = computeDoctorSlots({
    doctorId: req.params.id,
    hospitalId,
    date,
    patientId: req.authUser?.patientId,
  });
  res.json(result);
});
