export const HOSPITAL_PERMISSIONS = [
  'overview.view',
  'profile.manage',
  'doctors.manage',
  'departments.manage',
  'schedules.manage',
  'appointments.manage',
  'patients.manage',
  'walkin.book',
  'checkin.manage',
  'queue.manage',
  'billing.manage',
  'staff.manage',
  'branches.manage',
  'reports.view',
  'notifications.view',
  'settings.manage',
] as const;

export type HospitalPermission = (typeof HOSPITAL_PERMISSIONS)[number];

export type HospitalStaffRole = 'hospital_owner' | 'hospital_admin' | 'receptionist' | 'staff';

export const RECEPTION_DEFAULT_PERMISSIONS: HospitalPermission[] = [
  'overview.view',
  'appointments.manage',
  'patients.manage',
  'walkin.book',
  'checkin.manage',
  'queue.manage',
  'billing.manage',
  'notifications.view',
];

const LEGACY_PERMISSION_MAP: Record<string, HospitalPermission[]> = {
  checkin: ['checkin.manage', 'notifications.view'],
  queue: ['queue.manage'],
  walkin: ['walkin.book', 'appointments.manage', 'patients.manage'],
  payments: ['billing.manage'],
};

const VALID_PERM_SET = new Set<string>(HOSPITAL_PERMISSIONS);

export function normalizeHospitalStaffPermissions(
  staffRole: string | undefined,
  rawPermissionsJson: string | null | undefined,
  isHospitalOwner = false
): string[] {
  if (isHospitalOwner || staffRole === 'hospital_owner' || staffRole === 'hospital_admin') {
    return ['*'];
  }

  let parsed: unknown = [];
  if (rawPermissionsJson) {
    try {
      parsed = JSON.parse(rawPermissionsJson);
    } catch {
      parsed = [];
    }
  }

  if (!Array.isArray(parsed)) {
    return staffRole === 'receptionist' ? [...RECEPTION_DEFAULT_PERMISSIONS] : ['overview.view', 'notifications.view'];
  }

  const normalized = new Set<HospitalPermission>(['overview.view', 'notifications.view']);
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    if (item === '*') continue; // Restricted staff roles cannot inherit wildcard via raw JSON
    if (VALID_PERM_SET.has(item)) {
      normalized.add(item as HospitalPermission);
    } else if (LEGACY_PERMISSION_MAP[item]) {
      for (const mapped of LEGACY_PERMISSION_MAP[item]) {
        normalized.add(mapped);
      }
    }
  }

  // Ensure legacy reception accounts keep full reception desk capabilities without admin privileges
  if (staffRole === 'receptionist' && parsed.some((p) => p === 'checkin' || p === 'queue' || p === 'walkin' || p === 'payments')) {
    for (const p of RECEPTION_DEFAULT_PERMISSIONS) {
      normalized.add(p);
    }
  }

  return Array.from(normalized);
}

export function hasHospitalPermission(permissions: string[] | undefined, required: HospitalPermission): boolean {
  if (!permissions || permissions.length === 0) return false;
  if (permissions.includes('*')) return true;
  return permissions.includes(required);
}
