-- CareSync (Reddy Hospital Management) — Unify Hospital Admin & Receptionist into unified 'hospital' role
-- Preserves all existing receptionist staff accounts, appointments, payments, tokens, and audit logs.

BEGIN;

-- 1. Expand hospital_staff.staff_role to support hospital_owner alongside hospital_admin, receptionist, staff
ALTER TABLE hospital_staff
  DROP CONSTRAINT IF EXISTS hospital_staff_staff_role_check;

ALTER TABLE hospital_staff
  ADD CONSTRAINT hospital_staff_staff_role_check
  CHECK (staff_role IN ('hospital_owner', 'hospital_admin', 'receptionist', 'staff'));

-- 2. Normalize existing receptionist permissions to explicit restricted staff permissions (never '*')
UPDATE hospital_staff
SET permissions_json = '["overview.view","appointments.manage","patients.manage","walkin.book","checkin.manage","queue.manage","billing.manage","notifications.view"]'::jsonb
WHERE staff_role = 'receptionist';

-- Upgrade hospital owners (hospitals.admin_user_id) to hospital_owner
UPDATE hospital_staff hs
SET staff_role = 'hospital_owner',
    permissions_json = '["*"]'::jsonb
FROM hospitals h
WHERE hs.hospital_id = h.id
  AND hs.user_id = h.admin_user_id
  AND hs.staff_role = 'hospital_admin';

-- 3. Update primary roles table & users.role_code cleanly
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_code_fkey;

ALTER TABLE roles
  DROP CONSTRAINT IF EXISTS roles_code_check;

UPDATE roles
SET code = 'hospital',
    name = 'Hospital',
    description = 'Unified hospital operations, appointments, queues, billing, staff and doctors'
WHERE code = 'hospital_admin';

DELETE FROM role_permissions
WHERE role_id IN (SELECT id FROM roles WHERE code = 'receptionist');

DELETE FROM roles
WHERE code = 'receptionist';

ALTER TABLE roles
  ADD CONSTRAINT roles_code_check
  CHECK (code IN ('patient', 'doctor', 'hospital', 'super_admin'));

UPDATE users
SET role_code = 'hospital',
    updated_at = now()
WHERE role_code IN ('hospital_admin', 'receptionist');

ALTER TABLE users
  ADD CONSTRAINT users_role_code_fkey
  FOREIGN KEY (role_code) REFERENCES roles(code);

-- 4. Hospital settings persistence table
CREATE TABLE IF NOT EXISTS hospital_settings (
  hospital_id UUID PRIMARY KEY REFERENCES hospitals(id) ON DELETE CASCADE,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO hospital_settings (hospital_id, settings_json)
SELECT id, '{"defaultSlotDurationMinutes":15,"autoConfirmBookings":true,"defaultWalkInPayment":"cash","estimatedConsultationMinutes":12,"smsRemindersEnabled":true,"whatsappRemindersEnabled":false,"cancellationNoticeHours":2}'::jsonb
FROM hospitals
ON CONFLICT (hospital_id) DO NOTHING;

-- 5. Update legacy receptionist notification URLs
UPDATE notifications
SET action_url = '/hospital/dashboard?tab=checkin'
WHERE action_url = '/reception/dashboard';

COMMIT;
