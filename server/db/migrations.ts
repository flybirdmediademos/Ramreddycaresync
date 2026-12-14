import type { DatabaseSync } from 'node:sqlite';
import { RECEPTION_DEFAULT_PERMISSIONS, normalizeHospitalStaffPermissions } from '../lib/hospitalPermissions.js';

const MIGRATION_ID = '20261214_001_unify_hospital_role';

/**
 * Safely migrates pre-unification 5-role SQLite databases (hospital_admin + receptionist)
 * to the 4-role unified Hospital schema without dropping or deleting historical records.
 */
export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const alreadyApplied = db
    .prepare('SELECT id FROM schema_migrations WHERE id = ?')
    .get(MIGRATION_ID) as { id: string } | undefined;

  const rolesTable = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'roles'`)
    .get() as { sql: string } | undefined;

  const staffTable = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'hospital_staff'`)
    .get() as { sql: string } | undefined;

  const legacyUsersCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role_code IN ('hospital_admin','receptionist')`)
      .get() as { cnt: number }
  ).cnt;

  const needsRolesRebuild = Boolean(
    rolesTable && (rolesTable.sql.includes("'hospital_admin'") || rolesTable.sql.includes("'receptionist'"))
  );
  const needsStaffRebuild = Boolean(staffTable && !staffTable.sql.includes("'hospital_owner'"));

  if (alreadyApplied && !needsRolesRebuild && !needsStaffRebuild && legacyUsersCount === 0) {
    runBrandRenameMigration(db);
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. Preserve and normalize staff records before changing users.role_code
    const ownerHospitals = db
      .prepare('SELECT id, admin_user_id FROM hospitals WHERE admin_user_id IS NOT NULL')
      .all() as Array<{ id: string; admin_user_id: string }>;

    for (const h of ownerHospitals) {
      const existingStaff = db
        .prepare('SELECT id, staff_role FROM hospital_staff WHERE hospital_id = ? AND user_id = ?')
        .get(h.id, h.admin_user_id) as { id: string; staff_role: string } | undefined;

      if (!existingStaff) {
        const mainBranch = db
          .prepare('SELECT id FROM hospital_branches WHERE hospital_id = ? ORDER BY is_main_branch DESC LIMIT 1')
          .get(h.id) as { id: string } | undefined;
        db.prepare(
          `INSERT INTO hospital_staff (id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active)
           VALUES (?, ?, ?, ?, 'hospital_admin', '["*"]', 1)`
        ).run(`staff-owner-${h.id}`, h.id, mainBranch?.id ?? null, h.admin_user_id);
      }
    }

    // Normalize existing receptionist staff permissions cleanly without escalating privileges
    const existingStaffRows = db
      .prepare('SELECT id, user_id, staff_role, permissions_json FROM hospital_staff')
      .all() as Array<{ id: string; user_id: string; staff_role: string; permissions_json: string }>;

    for (const st of existingStaffRows) {
      if (st.staff_role === 'receptionist') {
        const normalized = normalizeHospitalStaffPermissions('receptionist', st.permissions_json, false);
        db.prepare('UPDATE hospital_staff SET permissions_json = ? WHERE id = ?').run(
          JSON.stringify(normalized.length ? normalized : RECEPTION_DEFAULT_PERMISSIONS),
          st.id
        );
      }
    }

    // 2. Rebuild hospital_staff if CHECK constraint lacks 'hospital_owner'
    if (needsStaffRebuild) {
      db.exec(`
        CREATE TABLE hospital_staff_new (
          id TEXT PRIMARY KEY,
          hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
          branch_id TEXT REFERENCES hospital_branches(id) ON DELETE SET NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          staff_role TEXT NOT NULL CHECK (staff_role IN ('hospital_owner','hospital_admin','receptionist','staff')),
          permissions_json TEXT NOT NULL DEFAULT '[]',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (hospital_id, user_id)
        );
        INSERT INTO hospital_staff_new (id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active, created_at)
        SELECT id, hospital_id, branch_id, user_id, staff_role, permissions_json, is_active, created_at FROM hospital_staff;
        DROP TABLE hospital_staff;
        ALTER TABLE hospital_staff_new RENAME TO hospital_staff;
      `);
    }

    // Upgrade hospital owners (listed on hospitals.admin_user_id) from hospital_admin -> hospital_owner
    for (const h of ownerHospitals) {
      db.prepare(
        `UPDATE hospital_staff
         SET staff_role = 'hospital_owner', permissions_json = '["*"]'
         WHERE hospital_id = ? AND user_id = ? AND staff_role = 'hospital_admin'`
      ).run(h.id, h.admin_user_id);
    }

    // 3. Rebuild roles table with the 4 primary roles ('patient','doctor','hospital','super_admin')
    if (needsRolesRebuild) {
      db.exec(`
        CREATE TABLE roles_new (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE NOT NULL CHECK (code IN ('patient','doctor','hospital','super_admin')),
          name TEXT NOT NULL,
          description TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      const existingRoles = db.prepare('SELECT id, code, name, description, created_at FROM roles').all() as Array<{
        id: string;
        code: string;
        name: string;
        description: string | null;
        created_at: string;
      }>;

      for (const r of existingRoles) {
        if (r.code === 'receptionist') continue;
        const nextCode = r.code === 'hospital_admin' ? 'hospital' : r.code;
        const nextName = r.code === 'hospital_admin' ? 'Hospital' : r.name;
        const nextDesc =
          r.code === 'hospital_admin'
            ? 'Manage hospital operations, appointments, queues, billing, staff and doctors'
            : r.description;
        db.prepare(
          `INSERT OR IGNORE INTO roles_new (id, code, name, description, created_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(r.id, nextCode, nextName, nextDesc, r.created_at);
      }

      db.prepare(`DELETE FROM role_permissions WHERE role_id = 'role-reception'`).run();
      db.exec(`
        DROP TABLE roles;
        ALTER TABLE roles_new RENAME TO roles;
      `);
    }

    // 4. Migrate existing users from hospital_admin / receptionist -> hospital primary role
    db.prepare(
      `UPDATE users
       SET role_code = 'hospital', updated_at = datetime('now')
       WHERE role_code IN ('hospital_admin', 'receptionist')`
    ).run();

    // 5. Redirect legacy receptionist notification links to unified Hospital dashboard
    db.prepare(
      `UPDATE notifications
       SET action_url = '/hospital/dashboard?tab=checkin'
       WHERE action_url = '/reception/dashboard'`
    ).run();

    // 6. Ensure hospital_settings rows exist for existing hospitals
    const allHospIds = db.prepare('SELECT id FROM hospitals').all() as Array<{ id: string }>;
    for (const h of allHospIds) {
      db.prepare(
        `INSERT OR IGNORE INTO hospital_settings (hospital_id, settings_json)
         VALUES (?, ?)`
      ).run(
        h.id,
        JSON.stringify({
          defaultSlotDurationMinutes: 15,
          autoConfirmBookings: true,
          defaultWalkInPayment: 'cash',
          estimatedConsultationMinutes: 12,
          smsRemindersEnabled: true,
          whatsappRemindersEnabled: false,
          cancellationNoticeHours: 2,
        })
      );
    }

    db.prepare(`INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)`).run(MIGRATION_ID);
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const fkIssues = db.prepare('PRAGMA foreign_key_check;').all();
  if (fkIssues.length > 0) {
    throw new Error(`Foreign key check failed after migration ${MIGRATION_ID}: ${JSON.stringify(fkIssues)}`);
  }

  runBrandRenameMigration(db);
}

const BRAND_MIGRATION_ID = '20261214_002_ramreddy_caresync_brand';

function runBrandRenameMigration(db: DatabaseSync): void {
  const done = db
    .prepare('SELECT id FROM schema_migrations WHERE id = ?')
    .get(BRAND_MIGRATION_ID) as { id: string } | undefined;
  if (done) return;

  const hasHospitals = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'hospitals'`)
    .get();
  if (hasHospitals) {
    db.prepare(
      `UPDATE hospitals SET name = 'RamReddy Caresync City Hospital' WHERE name = 'CareSync Reddy City Hospital'`
    ).run();
    db.prepare(
      `UPDATE hospitals SET name = 'RamReddy Caresync North Andhra Hospital' WHERE name = 'CareSync North Andhra Hospital'`
    ).run();
  }

  const hasSettings = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'platform_settings'`)
    .get();
  if (hasSettings) {
    const row = db.prepare(`SELECT value_json FROM platform_settings WHERE key = 'general'`).get() as
      | { value_json: string }
      | undefined;
    if (row?.value_json) {
      db.prepare(`UPDATE platform_settings SET value_json = ?, updated_at = datetime('now') WHERE key = 'general'`).run(
        row.value_json.replace(/CareSync/g, 'RamReddy Caresync')
      );
    }
  }

  const hasPrescriptions = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'prescriptions'`)
    .get();
  if (hasPrescriptions) {
    db.prepare(
      `UPDATE prescriptions SET doctor_signature = REPLACE(doctor_signature, 'CareSync', 'RamReddy Caresync') WHERE doctor_signature LIKE '%CareSync%'`
    ).run();
  }

  const hasReviews = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'reviews'`)
    .get();
  if (hasReviews) {
    db.prepare(
      `UPDATE reviews SET comment = REPLACE(comment, 'CareSync', 'RamReddy Caresync') WHERE comment LIKE '%CareSync%'`
    ).run();
  }

  db.prepare(`INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)`).run(BRAND_MIGRATION_ID);
}
