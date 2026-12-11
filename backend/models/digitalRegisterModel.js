const { query } = require("../config/db");

const VALID_TYPES = [
  "guest_entry",
  "visitor",
  "parcel_delivery",
  "vehicle",
  "lost_found",
  "shift_handover",
  "key_log",
  "incident",
];

const VALID_STATUSES = ["active", "checked_out", "resolved", "closed"];

const DigitalRegister = {
  async getStats() {
    const res = await query(`
      SELECT
        COUNT(*)::int AS total_entries,
        COUNT(*) FILTER (WHERE entry_date = CURRENT_DATE)::int AS today_entries,
        COUNT(*) FILTER (WHERE status = 'active')::int AS active_entries,
        COUNT(*) FILTER (WHERE register_type = 'visitor' AND status = 'active')::int AS active_visitors,
        COUNT(*) FILTER (WHERE register_type = 'lost_found' AND status = 'active')::int AS open_lost_found,
        COUNT(*) FILTER (WHERE register_type = 'incident' AND status = 'active')::int AS open_incidents
      FROM digital_register;
    `);
    return res.rows[0];
  },

  async getAll({ search, registerType, status, startDate, endDate, limit = 100 } = {}) {
    let sql = `
      SELECT
        dr.*,
        r.room_number,
        u.full_name AS recorded_by_name
      FROM digital_register dr
      LEFT JOIN rooms r ON dr.room_id = r.id
      LEFT JOIN users u ON dr.recorded_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (registerType && registerType !== "all") {
      params.push(registerType);
      sql += ` AND dr.register_type = $${params.length}`;
    }
    if (status && status !== "all") {
      params.push(status);
      sql += ` AND dr.status = $${params.length}`;
    }
    if (startDate) {
      params.push(startDate);
      sql += ` AND dr.entry_date >= $${params.length}::date`;
    }
    if (endDate) {
      params.push(endDate);
      sql += ` AND dr.entry_date <= $${params.length}::date`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (
        dr.person_name ILIKE $${params.length}
        OR dr.phone ILIKE $${params.length}
        OR dr.purpose ILIKE $${params.length}
        OR dr.reference_number ILIKE $${params.length}
        OR dr.vehicle_number ILIKE $${params.length}
        OR r.room_number ILIKE $${params.length}
      )`;
    }

    const lim = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));
    sql += ` ORDER BY dr.entry_date DESC, dr.id DESC LIMIT ${lim};`;

    const res = await query(sql, params);
    return res.rows;
  },

  async getById(id) {
    const res = await query(
      `SELECT dr.*, r.room_number, u.full_name AS recorded_by_name
       FROM digital_register dr
       LEFT JOIN rooms r ON dr.room_id = r.id
       LEFT JOIN users u ON dr.recorded_by = u.id
       WHERE dr.id = $1;`,
      [parseInt(id, 10)]
    );
    return res.rows[0] || null;
  },

  async create(data, userId = null) {
    const registerType = (data.register_type || data.registerType || "").trim();
    const personName = (data.person_name || data.personName || "").trim();
    const purpose = (data.purpose || "").trim();

    if (!VALID_TYPES.includes(registerType)) {
      throw new Error(`Invalid register type. Must be one of: ${VALID_TYPES.join(", ")}`);
    }
    if (!personName) throw new Error("Person / Entity name is required.");
    if (!purpose) throw new Error("Purpose / Details is required.");

    const status = data.status && VALID_STATUSES.includes(data.status) ? data.status : "active";
    const roomId = data.room_id || data.roomId ? parseInt(data.room_id || data.roomId, 10) : null;
    const entryDate = data.entry_date || data.entryDate || new Date().toISOString().split("T")[0];

    const sql = `
      INSERT INTO digital_register (
        register_type, entry_date, entry_time, person_name, phone,
        id_proof_type, id_proof_number, room_id, purpose,
        reference_number, vehicle_number, in_time, out_time, status, remarks, recorded_by
      )
      VALUES (
        $1, $2::date, COALESCE($3::time, CURRENT_TIME), $4, $5,
        $6, $7, $8, $9,
        $10, $11, COALESCE($12::timestamptz, CURRENT_TIMESTAMP), $13::timestamptz, $14, $15, $16
      )
      RETURNING *;
    `;

    const res = await query(sql, [
      registerType,
      entryDate,
      data.entry_time || data.entryTime || null,
      personName,
      data.phone ? data.phone.trim() : null,
      data.id_proof_type || data.idProofType || null,
      data.id_proof_number || data.idProofNumber || null,
      roomId || null,
      purpose,
      data.reference_number || data.referenceNumber || null,
      data.vehicle_number || data.vehicleNumber ? (data.vehicle_number || data.vehicleNumber).trim().toUpperCase() : null,
      data.in_time || data.inTime || null,
      data.out_time || data.outTime || null,
      status,
      data.remarks ? data.remarks.trim() : null,
      userId || null,
    ]);

    return this.getById(res.rows[0].id);
  },

  async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Register entry #${id} not found.`);

    const registerType = data.register_type || data.registerType || existing.register_type;
    if (!VALID_TYPES.includes(registerType)) {
      throw new Error(`Invalid register type.`);
    }

    const status = data.status || existing.status;
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(`Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`);
    }

    const personName = (data.person_name ?? data.personName ?? existing.person_name).trim();
    const purpose = (data.purpose ?? existing.purpose).trim();
    if (!personName) throw new Error("Person / Entity name is required.");
    if (!purpose) throw new Error("Purpose / Details is required.");

    const roomId = data.room_id !== undefined
      ? (data.room_id ? parseInt(data.room_id, 10) : null)
      : existing.room_id;

    let outTime = data.out_time !== undefined ? data.out_time : existing.out_time;
    if ((status === "checked_out" || status === "closed") && !outTime) {
      outTime = new Date().toISOString();
    }

    const sql = `
      UPDATE digital_register
      SET
        register_type = $1,
        entry_date = COALESCE($2::date, entry_date),
        person_name = $3,
        phone = $4,
        id_proof_type = $5,
        id_proof_number = $6,
        room_id = $7,
        purpose = $8,
        reference_number = $9,
        vehicle_number = $10,
        out_time = $11,
        status = $12,
        remarks = $13,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $14
      RETURNING *;
    `;

    await query(sql, [
      registerType,
      data.entry_date || data.entryDate || existing.entry_date,
      personName,
      data.phone !== undefined ? (data.phone ? data.phone.trim() : null) : existing.phone,
      data.id_proof_type !== undefined ? data.id_proof_type : existing.id_proof_type,
      data.id_proof_number !== undefined ? data.id_proof_number : existing.id_proof_number,
      roomId,
      purpose,
      data.reference_number !== undefined ? data.reference_number : existing.reference_number,
      data.vehicle_number !== undefined ? (data.vehicle_number ? data.vehicle_number.trim().toUpperCase() : null) : existing.vehicle_number,
      outTime,
      status,
      data.remarks !== undefined ? data.remarks : existing.remarks,
      existing.id,
    ]);

    return this.getById(existing.id);
  },

  async delete(id) {
    const res = await query("DELETE FROM digital_register WHERE id = $1 RETURNING *;", [parseInt(id, 10)]);
    if (res.rows.length === 0) throw new Error(`Register entry #${id} not found.`);
    return res.rows[0];
  },
};

module.exports = DigitalRegister;
