const { query, pool } = require("../config/db");
const { hashPassword } = require("../utils/password");
const { normalizeRole } = require("../middleware/authMiddleware");

const SAFE_COLUMNS = `
  u.id, u.full_name, u.email, u.role, u.phone, u.status,
  u.last_login_at, u.last_login_ip, u.created_by, u.created_at, u.updated_at
`;

const VALID_ROLES = ["SUPER_ADMIN", "HOTEL_ADMIN", "MANAGER", "RECEPTIONIST", "ACCOUNTANT", "STAFF"];
const VALID_STATUSES = ["active", "inactive", "suspended"];

const RbacModel = {
  async listUsers({ search, role, status, page = 1, limit = 15 } = {}) {
    let baseSql = `
      FROM users u
      LEFT JOIN roles r ON r.code = u.role
      LEFT JOIN users cb ON u.created_by = cb.id
      WHERE 1=1
    `;
    const params = [];

    if (role && role !== "all") {
      params.push(normalizeRole(role));
      baseSql += ` AND u.role = $${params.length}`;
    }
    if (status && status !== "all") {
      params.push(status);
      baseSql += ` AND u.status = $${params.length}`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      baseSql += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.phone ILIKE $${params.length})`;
    }

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const offset = (p - 1) * l;

    const countRes = await query(`SELECT COUNT(*)::int AS total ${baseSql};`, params);
    const total = countRes.rows[0]?.total || 0;

    const listRes = await query(
      `SELECT
         ${SAFE_COLUMNS},
         r.name AS role_name,
         r.hierarchy_level,
         cb.full_name AS created_by_name
       ${baseSql}
       ORDER BY COALESCE(r.hierarchy_level, 0) DESC, u.created_at DESC
       LIMIT ${l} OFFSET ${offset};`,
      params
    );

    const statsRes = await query(`
      SELECT
        COUNT(*)::int AS total_users,
        COUNT(*) FILTER (WHERE status = 'active')::int AS active_users,
        COUNT(*) FILTER (WHERE role = 'SUPER_ADMIN' AND status = 'active')::int AS active_super_admins,
        COUNT(*) FILTER (WHERE role IN ('SUPER_ADMIN', 'HOTEL_ADMIN'))::int AS admin_accounts
      FROM users;
    `);

    return {
      users: listRes.rows,
      stats: statsRes.rows[0],
      pagination: {
        total,
        page: p,
        limit: l,
        totalPages: Math.ceil(total / l) || 1,
      },
    };
  },

  async createUser(data, actorId) {
    const fullName = (data.full_name || data.fullName || "").trim();
    const email = (data.email || "").toLowerCase().trim();
    const password = data.password;
    const role = normalizeRole(data.role || "STAFF");
    const phone = data.phone ? String(data.phone).trim() : null;
    const status = data.status && VALID_STATUSES.includes(data.status) ? data.status : "active";

    if (!fullName) throw new Error("Full name is required.");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Valid email address is required.");
    if (!password || String(password).length < 6) throw new Error("Password must be at least 6 characters long.");
    if (!VALID_ROLES.includes(role)) throw new Error("Invalid role specified.");

    const dup = await query("SELECT id FROM users WHERE email = $1;", [email]);
    if (dup.rows.length > 0) throw new Error(`User with email '${email}' already exists.`);

    const passwordHash = await hashPassword(password);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, phone, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, full_name, email, role, phone, status, last_login_at, created_at, updated_at;`,
        [fullName, email, passwordHash, role, phone, status, actorId || null]
      );
      const created = res.rows[0];

      await client.query(
        `INSERT INTO user_roles (user_id, role_id, assigned_by)
         SELECT $1, r.id, $2 FROM roles r WHERE r.code = $3
         ON CONFLICT DO NOTHING;`,
        [created.id, actorId || null, role]
      );

      await client.query("COMMIT");
      return created;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async updateUser(targetId, data, actor) {
    const id = parseInt(targetId, 10);
    const existingRes = await query("SELECT * FROM users WHERE id = $1;", [id]);
    const existing = existingRes.rows[0];
    if (!existing) throw new Error(`User #${id} not found.`);

    const currentRole = normalizeRole(existing.role);
    const nextRole = data.role !== undefined ? normalizeRole(data.role) : currentRole;
    const nextStatus = data.status !== undefined ? data.status : existing.status;

    if (!VALID_ROLES.includes(nextRole)) throw new Error("Invalid role specified.");
    if (!VALID_STATUSES.includes(nextStatus)) throw new Error("Invalid account status.");

    // Super Admin Protection Rules
    if (Number(actor.id) === id) {
      if (nextRole !== currentRole) {
        throw new Error("Forbidden: You cannot modify your own role.");
      }
      if (nextStatus !== "active") {
        throw new Error("Forbidden: You cannot deactivate or suspend your own account.");
      }
    }

    // Protect last active SUPER_ADMIN from downgrade or deactivation
    if (currentRole === "SUPER_ADMIN" && existing.status === "active") {
      if (nextRole !== "SUPER_ADMIN" || nextStatus !== "active") {
        const countRes = await query(
          "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'SUPER_ADMIN' AND status = 'active';"
        );
        if ((countRes.rows[0]?.cnt || 0) <= 1) {
          throw new Error("Cannot downgrade or deactivate the last active SUPER_ADMIN.");
        }
      }
    }

    const fullName = (data.full_name ?? data.fullName ?? existing.full_name).trim();
    const phone = data.phone !== undefined ? (data.phone ? String(data.phone).trim() : null) : existing.phone;
    if (!fullName) throw new Error("Full name cannot be empty.");

    const roleOrStatusChanged = nextRole !== currentRole || nextStatus !== existing.status;
    const nextTokenVersion = roleOrStatusChanged ? (existing.token_version || 1) + 1 : existing.token_version || 1;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const updRes = await client.query(
        `UPDATE users
         SET full_name = $1, role = $2, phone = $3, status = $4, token_version = $5, updated_at = CURRENT_TIMESTAMP
         WHERE id = $6
         RETURNING id, full_name, email, role, phone, status, last_login_at, created_at, updated_at;`,
        [fullName, nextRole, phone, nextStatus, nextTokenVersion, id]
      );

      if (nextRole !== currentRole) {
        await client.query("DELETE FROM user_roles WHERE user_id = $1;", [id]);
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, assigned_by)
           SELECT $1, r.id, $2 FROM roles r WHERE r.code = $3
           ON CONFLICT DO NOTHING;`,
          [id, actor.id, nextRole]
        );
      }

      await client.query("COMMIT");
      return updRes.rows[0];
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async resetUserPassword(targetId, newPassword) {
    const id = parseInt(targetId, 10);
    if (!newPassword || String(newPassword).length < 6) {
      throw new Error("New password must be at least 6 characters long.");
    }
    const existingRes = await query("SELECT id, email, role, token_version FROM users WHERE id = $1;", [id]);
    const existing = existingRes.rows[0];
    if (!existing) throw new Error(`User #${id} not found.`);

    const passwordHash = await hashPassword(newPassword);
    const res = await query(
      `UPDATE users
       SET password_hash = $1, token_version = COALESCE(token_version, 1) + 1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, full_name, email, role, status;`,
      [passwordHash, id]
    );
    return res.rows[0];
  },

  async getRolesWithPermissions() {
    const rolesRes = await query(`
      SELECT
        r.*,
        COUNT(DISTINCT ur.user_id)::int AS user_count
      FROM roles r
      LEFT JOIN user_roles ur ON ur.role_id = r.id
      GROUP BY r.id
      ORDER BY r.hierarchy_level DESC;
    `);

    const rpRes = await query(`
      SELECT rp.role_id, p.id AS permission_id, p.module, p.action, p.code
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      ORDER BY p.module ASC, p.action ASC;
    `);

    const byRole = new Map();
    for (const row of rpRes.rows) {
      if (!byRole.has(row.role_id)) byRole.set(row.role_id, []);
      byRole.get(row.role_id).push(row);
    }

    return rolesRes.rows.map((role) => ({
      ...role,
      permissions: byRole.get(role.id) || [],
      permissionCodes: (byRole.get(role.id) || []).map((p) => p.code),
    }));
  },

  async getAllPermissions() {
    const res = await query("SELECT * FROM permissions ORDER BY module ASC, id ASC;");
    return res.rows;
  },

  async updateRolePermissions(roleId, permissionCodes = [], actorId = null) {
    const rId = parseInt(roleId, 10);
    const roleRes = await query("SELECT * FROM roles WHERE id = $1;", [rId]);
    const role = roleRes.rows[0];
    if (!role) throw new Error(`Role #${roleId} not found.`);

    // Safeguard: SUPER_ADMIN cannot be stripped of admin_management or system_settings governance
    let cleanCodes = Array.isArray(permissionCodes) ? [...new Set(permissionCodes)] : [];
    if (role.code === "SUPER_ADMIN") {
      const required = await query(
        "SELECT code FROM permissions WHERE module IN ('admin_management', 'system_settings');"
      );
      for (const row of required.rows) {
        if (!cleanCodes.includes(row.code)) cleanCodes.push(row.code);
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM role_permissions WHERE role_id = $1;", [rId]);

      if (cleanCodes.length > 0) {
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id, granted_by)
           SELECT $1, p.id, $2
           FROM permissions p
           WHERE p.code = ANY($3::text[])
           ON CONFLICT DO NOTHING;`,
          [rId, actorId || null, cleanCodes]
        );
      }

      await client.query("UPDATE roles SET updated_at = CURRENT_TIMESTAMP WHERE id = $1;", [rId]);
      await client.query("COMMIT");

      const updated = await this.getRolesWithPermissions();
      return updated.find((r) => r.id === rId);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async getSecuritySettings() {
    const res = await query(
      `SELECT id, session_timeout_hours, max_login_attempts, lockout_minutes,
              enforce_strong_passwords, enable_activity_audit_logs, updated_at
       FROM hotel_settings ORDER BY id ASC LIMIT 1;`
    );
    return res.rows[0] || {};
  },

  async updateSecuritySettings(data, actorId) {
    const sessionTimeoutHours = Math.min(720, Math.max(1, parseInt(data.session_timeout_hours, 10) || 24));
    const maxLoginAttempts = Math.min(20, Math.max(3, parseInt(data.max_login_attempts, 10) || 5));
    const lockoutMinutes = Math.min(120, Math.max(1, parseInt(data.lockout_minutes, 10) || 15));
    const enforceStrongPasswords = Boolean(data.enforce_strong_passwords);
    const enableActivityAuditLogs = Boolean(data.enable_activity_audit_logs);

    const existing = await query("SELECT id FROM hotel_settings ORDER BY id ASC LIMIT 1;");
    if (existing.rows.length === 0) {
      await query("INSERT INTO hotel_settings (hotel_name) VALUES ('GITA DEVI HOTEL');");
    }

    const res = await query(
      `UPDATE hotel_settings
       SET session_timeout_hours = $1,
           max_login_attempts = $2,
           lockout_minutes = $3,
           enforce_strong_passwords = $4,
           enable_activity_audit_logs = $5,
           updated_by = $6,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = (SELECT id FROM hotel_settings ORDER BY id ASC LIMIT 1)
       RETURNING id, session_timeout_hours, max_login_attempts, lockout_minutes,
                 enforce_strong_passwords, enable_activity_audit_logs, updated_at;`,
      [sessionTimeoutHours, maxLoginAttempts, lockoutMinutes, enforceStrongPasswords, enableActivityAuditLogs, actorId || null]
    );
    return res.rows[0];
  },
};

module.exports = RbacModel;

