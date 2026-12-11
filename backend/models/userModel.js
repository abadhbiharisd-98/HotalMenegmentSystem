const { query } = require("../config/db");

const SAFE_USER_COLUMNS =
  "id, full_name, email, role, phone, status, last_login_at, last_login_ip, created_by, created_at, updated_at";

const User = {
  async findByEmail(email) {
    const res = await query("SELECT * FROM users WHERE email = $1;", [email]);
    return res.rows[0] || null;
  },

  async findById(id) {
    const res = await query(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = $1;`, [id]);
    return res.rows[0] || null;
  },

  async create({ fullName, email, passwordHash, role = "STAFF", phone = null, createdBy = null }) {
    const res = await query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${SAFE_USER_COLUMNS};`,
      [fullName, email, passwordHash, role, phone, createdBy]
    );
    const created = res.rows[0];
    // Sync user_roles mapping if role exists in roles table
    await query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       SELECT $1, r.id, $2 FROM roles r WHERE r.code = $3
       ON CONFLICT DO NOTHING;`,
      [created.id, createdBy, created.role]
    ).catch(() => {});
    return created;
  },

  async updateLoginAudit(userId, ipAddress = null) {
    await query(
      "UPDATE users SET last_login_at = CURRENT_TIMESTAMP, last_login_ip = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;",
      [ipAddress ? String(ipAddress).slice(0, 64) : null, userId]
    );
  },

  async getAll() {
    const res = await query(
      `SELECT ${SAFE_USER_COLUMNS} FROM users ORDER BY created_at DESC;`
    );
    return res.rows;
  },
};

module.exports = User;
