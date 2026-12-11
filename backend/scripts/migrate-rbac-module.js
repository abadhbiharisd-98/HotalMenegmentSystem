/**
 * Enterprise RBAC, Admin Management, Activity Logs & Session Security Migration
 * GITA DEVI HOTEL MANAGEMENT SYSTEM
 * Non-destructive migration: preserves all existing tables and data.
 */
require("dotenv").config({ path: __dirname + "/../.env" });
const { pool } = require("../config/db");

const ROLES = [
  {
    code: "SUPER_ADMIN",
    name: "Super Administrator",
    description: "Complete system ownership, admin management, role/permission governance, security settings, and full hotel access.",
    hierarchy_level: 100,
  },
  {
    code: "HOTEL_ADMIN",
    name: "Hotel Administrator",
    description: "Full operational hotel management across rooms, guests, staff, expenses, and reports. Cannot manage Super Admin or RBAC governance.",
    hierarchy_level: 80,
  },
  {
    code: "MANAGER",
    name: "Operations Manager",
    description: "Daily operations across rooms, guests, reservations, housekeeping, maintenance, staff attendance, and operational reports.",
    hierarchy_level: 60,
  },
  {
    code: "ACCOUNTANT",
    name: "Hotel Accountant",
    description: "Financial authority across payments, invoices, expenses, payroll disbursements, and financial reports.",
    hierarchy_level: 50,
  },
  {
    code: "RECEPTIONIST",
    name: "Front Desk Receptionist",
    description: "Guest registration, room reservations, check-in/check-out, guest billing, and front-desk digital registers.",
    hierarchy_level: 40,
  },
  {
    code: "STAFF",
    name: "Hotel Staff",
    description: "Access to assigned housekeeping/maintenance tasks, digital register entries, and attendance view.",
    hierarchy_level: 20,
  },
];

const MODULES = [
  "dashboard",
  "rooms",
  "guests",
  "reservations",
  "check_in_out",
  "billing",
  "payments",
  "expenses",
  "inventory",
  "staff",
  "attendance",
  "payroll",
  "digital_registers",
  "housekeeping",
  "maintenance",
  "reports",
  "admin_management",
  "system_settings",
];

const ACTIONS = ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT", "MANAGE"];

// Least-privilege default permission matrix per role
const DEFAULT_MATRIX = {
  SUPER_ADMIN: Object.fromEntries(MODULES.map((m) => [m, [...ACTIONS]])),
  HOTEL_ADMIN: {
    dashboard: ["VIEW", "EXPORT"],
    rooms: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
    guests: ["VIEW", "CREATE", "EDIT", "DELETE"],
    reservations: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE"],
    check_in_out: ["VIEW", "CREATE", "EDIT"],
    billing: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    payments: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    expenses: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT"],
    inventory: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT", "MANAGE"],
    staff: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
    attendance: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT"],
    payroll: ["VIEW", "APPROVE", "EXPORT"],
    digital_registers: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT"],
    housekeeping: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT"],
    maintenance: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT"],
    reports: ["VIEW", "EXPORT"],
    admin_management: [],
    system_settings: ["VIEW"],
  },
  MANAGER: {
    dashboard: ["VIEW"],
    rooms: ["VIEW", "CREATE", "EDIT"],
    guests: ["VIEW", "CREATE", "EDIT"],
    reservations: ["VIEW", "CREATE", "EDIT", "APPROVE"],
    check_in_out: ["VIEW", "CREATE", "EDIT"],
    billing: ["VIEW"],
    payments: ["VIEW"],
    expenses: ["VIEW", "CREATE"],
    inventory: ["VIEW", "CREATE", "EDIT"],
    staff: ["VIEW", "CREATE", "EDIT"],
    attendance: ["VIEW", "CREATE", "EDIT"],
    payroll: [],
    digital_registers: ["VIEW", "CREATE", "EDIT", "EXPORT"],
    housekeeping: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    maintenance: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    reports: ["VIEW", "EXPORT"],
    admin_management: [],
    system_settings: [],
  },
  RECEPTIONIST: {
    dashboard: ["VIEW"],
    rooms: ["VIEW"],
    guests: ["VIEW", "CREATE", "EDIT"],
    reservations: ["VIEW", "CREATE", "EDIT"],
    check_in_out: ["VIEW", "CREATE", "EDIT"],
    billing: ["VIEW", "CREATE", "EXPORT"],
    payments: ["VIEW", "CREATE"],
    expenses: [],
    inventory: [],
    staff: [],
    attendance: [],
    payroll: [],
    digital_registers: ["VIEW", "CREATE", "EDIT"],
    housekeeping: ["VIEW", "CREATE"],
    maintenance: ["VIEW", "CREATE"],
    reports: [],
    admin_management: [],
    system_settings: [],
  },
  ACCOUNTANT: {
    dashboard: ["VIEW"],
    rooms: ["VIEW"],
    guests: ["VIEW"],
    reservations: ["VIEW"],
    check_in_out: ["VIEW"],
    billing: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    payments: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    expenses: ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT"],
    inventory: ["VIEW", "EXPORT"],
    staff: [],
    attendance: [],
    payroll: ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT"],
    digital_registers: [],
    housekeeping: [],
    maintenance: [],
    reports: ["VIEW", "EXPORT"],
    admin_management: [],
    system_settings: [],
  },
  STAFF: {
    dashboard: ["VIEW"],
    rooms: [],
    guests: [],
    reservations: [],
    check_in_out: [],
    billing: [],
    payments: [],
    expenses: [],
    inventory: [],
    staff: [],
    attendance: ["VIEW"],
    payroll: [],
    digital_registers: ["VIEW", "CREATE"],
    housekeeping: ["VIEW", "EDIT"],
    maintenance: ["VIEW", "EDIT"],
    reports: [],
    admin_management: [],
    system_settings: [],
  },
};

async function runMigration() {
  console.log("--- Starting Enterprise RBAC & Admin Management Migration ---");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Update users table safely for enterprise roles & security tracking
    console.log("1. Updating users table constraints and security columns...");
    await client.query(`
      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
      ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
        role IN (
          'SUPER_ADMIN', 'HOTEL_ADMIN', 'MANAGER', 'RECEPTIONIST', 'ACCOUNTANT', 'STAFF',
          'admin', 'manager', 'receptionist', 'staff'
        )
      );
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(64);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
    `);

    // Normalize existing legacy role labels safely
    await client.query(`UPDATE users SET role = 'SUPER_ADMIN' WHERE role = 'admin';`);
    await client.query(`UPDATE users SET role = 'MANAGER' WHERE role = 'manager';`);
    await client.query(`UPDATE users SET role = 'RECEPTIONIST' WHERE role = 'receptionist';`);
    await client.query(`UPDATE users SET role = 'STAFF' WHERE role = 'staff';`);

    // 2. Roles table
    console.log("2. Creating roles table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id SERIAL PRIMARY KEY,
        code VARCHAR(40) UNIQUE NOT NULL,
        name VARCHAR(80) NOT NULL,
        description TEXT,
        hierarchy_level INT NOT NULL DEFAULT 10,
        is_system BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_roles_code ON roles(code);
    `);

    for (const r of ROLES) {
      await client.query(
        `INSERT INTO roles (code, name, description, hierarchy_level, is_system)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, hierarchy_level = EXCLUDED.hierarchy_level;`,
        [r.code, r.name, r.description, r.hierarchy_level]
      );
    }

    // 3. Permissions table
    console.log("3. Creating permissions table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        id SERIAL PRIMARY KEY,
        module VARCHAR(60) NOT NULL,
        action VARCHAR(30) NOT NULL,
        code VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_module_action UNIQUE (module, action)
      );
      CREATE INDEX IF NOT EXISTS idx_permissions_module ON permissions(module);
      CREATE INDEX IF NOT EXISTS idx_permissions_code ON permissions(code);
    `);

    for (const mod of MODULES) {
      for (const act of ACTIONS) {
        const code = `${mod}.${act}`;
        await client.query(
          `INSERT INTO permissions (module, action, code, description)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (code) DO NOTHING;`,
          [mod, act, code, `${act} permission for ${mod.replace(/_/g, " ")}`]
        );
      }
    }

    // 4. Role Permissions table
    console.log("4. Creating role_permissions table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id SERIAL PRIMARY KEY,
        role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
        granted_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_role_permission UNIQUE (role_id, permission_id)
      );
      CREATE INDEX IF NOT EXISTS idx_role_perm_role ON role_permissions(role_id);
      CREATE INDEX IF NOT EXISTS idx_role_perm_perm ON role_permissions(permission_id);
    `);

    // Seed default permissions ONLY for roles that currently have 0 permissions assigned (preserves custom edits!)
    const roleRows = await client.query("SELECT id, code FROM roles;");
    const permRows = await client.query("SELECT id, code FROM permissions;");
    const permMap = new Map(permRows.rows.map((p) => [p.code, p.id]));

    for (const roleRow of roleRows.rows) {
      const existingCount = await client.query("SELECT COUNT(*)::int AS cnt FROM role_permissions WHERE role_id = $1;", [roleRow.id]);
      if (existingCount.rows[0].cnt === 0) {
        const matrixForRole = DEFAULT_MATRIX[roleRow.code] || {};
        for (const [mod, acts] of Object.entries(matrixForRole)) {
          for (const act of acts) {
            const pId = permMap.get(`${mod}.${act}`);
            if (pId) {
              await client.query(
                `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
                [roleRow.id, pId]
              );
            }
          }
        }
      }
    }

    // 5. User Roles mapping table
    console.log("5. Creating user_roles table and syncing existing users...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_roles (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role_id INT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
        assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
        assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_user_role UNIQUE (user_id, role_id)
      );
      CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_id);
    `);

    const roleIdMap = new Map(roleRows.rows.map((r) => [r.code, r.id]));
    const usersRes = await client.query("SELECT id, role FROM users;");
    for (const u of usersRes.rows) {
      const rId = roleIdMap.get(u.role) || roleIdMap.get("STAFF");
      if (rId) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
          [u.id, rId]
        );
      }
    }

    // 6. Admin Activity Logs table
    console.log("6. Creating admin_activity_logs table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS admin_activity_logs (
        id SERIAL PRIMARY KEY,
        actor_id INT REFERENCES users(id) ON DELETE SET NULL,
        actor_email VARCHAR(150),
        actor_role VARCHAR(40),
        action VARCHAR(80) NOT NULL,
        module VARCHAR(60) NOT NULL,
        entity_type VARCHAR(60),
        entity_id VARCHAR(60),
        description TEXT NOT NULL,
        metadata JSONB DEFAULT '{}'::jsonb,
        ip_address VARCHAR(64),
        user_agent TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_activity_actor ON admin_activity_logs(actor_id);
      CREATE INDEX IF NOT EXISTS idx_activity_module ON admin_activity_logs(module);
      CREATE INDEX IF NOT EXISTS idx_activity_action ON admin_activity_logs(action);
      CREATE INDEX IF NOT EXISTS idx_activity_created ON admin_activity_logs(created_at DESC);
    `);

    // 7. Revoked Tokens table (for immediate logout & session invalidation)
    console.log("7. Creating revoked_tokens table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS revoked_tokens (
        id SERIAL PRIMARY KEY,
        token_hash VARCHAR(128) UNIQUE NOT NULL,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        reason VARCHAR(80),
        expires_at TIMESTAMP WITH TIME ZONE,
        revoked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_revoked_hash ON revoked_tokens(token_hash);
      CREATE INDEX IF NOT EXISTS idx_revoked_user ON revoked_tokens(user_id);
    `);

    // 8. Also add security policy fields to hotel_settings (for Security Settings tab)
    console.log("8. Extending hotel_settings with security configuration fields...");
    await client.query(`
      ALTER TABLE hotel_settings ADD COLUMN IF NOT EXISTS session_timeout_hours INT NOT NULL DEFAULT 24;
      ALTER TABLE hotel_settings ADD COLUMN IF NOT EXISTS max_login_attempts INT NOT NULL DEFAULT 5;
      ALTER TABLE hotel_settings ADD COLUMN IF NOT EXISTS lockout_minutes INT NOT NULL DEFAULT 15;
      ALTER TABLE hotel_settings ADD COLUMN IF NOT EXISTS enforce_strong_passwords BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE hotel_settings ADD COLUMN IF NOT EXISTS enable_activity_audit_logs BOOLEAN NOT NULL DEFAULT TRUE;
    `);

    await client.query("COMMIT");
    console.log("--- RBAC & Admin Management Migration Completed Successfully! ---");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("RBAC Migration failed:", err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();

