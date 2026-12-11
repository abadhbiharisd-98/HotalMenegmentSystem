const { query } = require("../config/db");

const SENSITIVE_KEYS = new Set([
  "password",
  "newpassword",
  "oldpassword",
  "confirmpassword",
  "passwordhash",
  "password_hash",
  "token",
  "refreshtoken",
  "secret",
  "jwt_secret",
  "authorization",
]);

function sanitizeMetadata(obj, depth = 0) {
  if (obj === null || obj === undefined || depth > 4) return obj;
  if (Array.isArray(obj)) {
    return obj.slice(0, 20).map((item) => sanitizeMetadata(item, depth + 1));
  }
  if (typeof obj === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        clean[k] = "[REDACTED]";
      } else {
        clean[k] = sanitizeMetadata(v, depth + 1);
      }
    }
    return clean;
  }
  if (typeof obj === "string" && obj.length > 500) {
    return `${obj.slice(0, 500)}...`;
  }
  return obj;
}

const ActivityLog = {
  async log({
    actorId = null,
    actorEmail = null,
    actorRole = null,
    action,
    module,
    entityType = null,
    entityId = null,
    description,
    metadata = {},
    ipAddress = null,
    userAgent = null,
  }) {
    try {
      const safeMeta = sanitizeMetadata(metadata || {});
      await query(
        `INSERT INTO admin_activity_logs (
           actor_id, actor_email, actor_role, action, module,
           entity_type, entity_id, description, metadata, ip_address, user_agent
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11);`,
        [
          actorId || null,
          actorEmail || null,
          actorRole || null,
          String(action || "ACTION").slice(0, 80),
          String(module || "system").slice(0, 60),
          entityType ? String(entityType).slice(0, 60) : null,
          entityId !== null && entityId !== undefined ? String(entityId).slice(0, 60) : null,
          String(description || action || "Activity recorded"),
          JSON.stringify(safeMeta),
          ipAddress ? String(ipAddress).slice(0, 64) : null,
          userAgent ? String(userAgent).slice(0, 300) : null,
        ]
      );
    } catch (err) {
      // Activity logging should never crash primary business flow if DB is momentarily busy
      console.error("ActivityLog insert error:", err.message);
    }
  },

  async getAll({ search, module, action, actorId, startDate, endDate, page = 1, limit = 25 } = {}) {
    let baseSql = `
      FROM admin_activity_logs l
      LEFT JOIN users u ON l.actor_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (module && module !== "all") {
      params.push(module);
      baseSql += ` AND l.module = $${params.length}`;
    }
    if (action && action !== "all") {
      params.push(action);
      baseSql += ` AND l.action ILIKE $${params.length}`;
    }
    if (actorId && actorId !== "all") {
      params.push(parseInt(actorId, 10));
      baseSql += ` AND l.actor_id = $${params.length}`;
    }
    if (startDate) {
      params.push(startDate);
      baseSql += ` AND l.created_at::date >= $${params.length}::date`;
    }
    if (endDate) {
      params.push(endDate);
      baseSql += ` AND l.created_at::date <= $${params.length}::date`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      baseSql += ` AND (
        l.description ILIKE $${params.length}
        OR l.actor_email ILIKE $${params.length}
        OR l.action ILIKE $${params.length}
        OR l.module ILIKE $${params.length}
        OR u.full_name ILIKE $${params.length}
      )`;
    }

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
    const offset = (p - 1) * l;

    const countRes = await query(`SELECT COUNT(*)::int AS total ${baseSql};`, params);
    const total = countRes.rows[0]?.total || 0;

    const rowsRes = await query(
      `SELECT
         l.*,
         u.full_name AS actor_name
       ${baseSql}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ${l} OFFSET ${offset};`,
      params
    );

    return {
      logs: rowsRes.rows,
      pagination: {
        total,
        page: p,
        limit: l,
        totalPages: Math.ceil(total / l) || 1,
      },
    };
  },
};

module.exports = ActivityLog;

