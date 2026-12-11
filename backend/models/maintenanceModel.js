const { query, pool } = require("../config/db");

const VALID_CATEGORIES = [
  "electrical",
  "plumbing",
  "hvac",
  "carpentry",
  "appliance",
  "it_wifi",
  "civil",
  "other",
];
const VALID_PRIORITIES = ["low", "medium", "high", "critical"];
const VALID_STATUSES = ["open", "in_progress", "on_hold", "resolved", "closed"];

function toNum(v) {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : parseFloat(n.toFixed(2));
}

const Maintenance = {
  async getStats() {
    const res = await query(`
      SELECT
        COUNT(*)::int AS total_tickets,
        COUNT(*) FILTER (WHERE status = 'open')::int AS open_tickets,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_tickets,
        COUNT(*) FILTER (WHERE status = 'on_hold')::int AS on_hold_tickets,
        COUNT(*) FILTER (WHERE status IN ('resolved', 'closed'))::int AS resolved_tickets,
        COUNT(*) FILTER (WHERE priority IN ('high', 'critical') AND status IN ('open', 'in_progress', 'on_hold'))::int AS critical_open,
        COALESCE(SUM(actual_cost), 0) AS total_actual_cost,
        COALESCE(SUM(estimated_cost), 0) AS total_estimated_cost
      FROM maintenance_requests;
    `);
    const row = res.rows[0];
    return {
      ...row,
      total_actual_cost: toNum(row.total_actual_cost),
      total_estimated_cost: toNum(row.total_estimated_cost),
    };
  },

  async getAll({ status, category, priority, roomId, search } = {}) {
    let sql = `
      SELECT
        m.*,
        r.room_number,
        r.status AS room_status,
        s.full_name AS assigned_staff_name,
        s.employee_id AS staff_employee_id,
        u.full_name AS reported_by_name
      FROM maintenance_requests m
      LEFT JOIN rooms r ON m.room_id = r.id
      LEFT JOIN staff s ON m.assigned_to = s.id
      LEFT JOIN users u ON m.reported_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== "all") {
      params.push(status);
      sql += ` AND m.status = $${params.length}`;
    }
    if (category && category !== "all") {
      params.push(category);
      sql += ` AND m.category = $${params.length}`;
    }
    if (priority && priority !== "all") {
      params.push(priority);
      sql += ` AND m.priority = $${params.length}`;
    }
    if (roomId && roomId !== "all") {
      params.push(parseInt(roomId, 10));
      sql += ` AND m.room_id = $${params.length}`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (
        m.ticket_number ILIKE $${params.length}
        OR m.title ILIKE $${params.length}
        OR m.location_area ILIKE $${params.length}
        OR r.room_number ILIKE $${params.length}
        OR s.full_name ILIKE $${params.length}
      )`;
    }

    sql += " ORDER BY m.reported_date DESC, m.id DESC LIMIT 200;";
    const res = await query(sql, params);
    return res.rows.map((r) => ({
      ...r,
      estimated_cost: toNum(r.estimated_cost),
      actual_cost: toNum(r.actual_cost),
    }));
  },

  async getById(id) {
    const res = await query(
      `SELECT
        m.*,
        r.room_number,
        r.status AS room_status,
        s.full_name AS assigned_staff_name,
        u.full_name AS reported_by_name
       FROM maintenance_requests m
       LEFT JOIN rooms r ON m.room_id = r.id
       LEFT JOIN staff s ON m.assigned_to = s.id
       LEFT JOIN users u ON m.reported_by = u.id
       WHERE m.id = $1;`,
      [parseInt(id, 10)]
    );
    if (!res.rows[0]) return null;
    return {
      ...res.rows[0],
      estimated_cost: toNum(res.rows[0].estimated_cost),
      actual_cost: toNum(res.rows[0].actual_cost),
    };
  },

  async create(data, userId = null) {
    const category = (data.category || "other").trim();
    const title = (data.title || "").trim();
    const priority = (data.priority || "medium").trim();
    const status = (data.status || "open").trim();
    const roomId = data.room_id || data.roomId ? parseInt(data.room_id || data.roomId, 10) : null;
    const assignedTo = data.assigned_to || data.assignedTo ? parseInt(data.assigned_to || data.assignedTo, 10) : null;
    const estimatedCost = toNum(data.estimated_cost ?? data.estimatedCost ?? 0);
    const actualCost = toNum(data.actual_cost ?? data.actualCost ?? 0);
    const markRoomMaintenance = Boolean(data.mark_room_maintenance ?? data.markRoomMaintenance ?? false);
    const reportedDate = data.reported_date || data.reportedDate || new Date().toISOString().split("T")[0];

    if (!title) throw new Error("Issue title is required.");
    if (!VALID_CATEGORIES.includes(category)) throw new Error("Invalid maintenance category.");
    if (!VALID_PRIORITIES.includes(priority)) throw new Error("Invalid priority.");
    if (!VALID_STATUSES.includes(status)) throw new Error("Invalid status.");
    if (estimatedCost < 0 || actualCost < 0) throw new Error("Maintenance costs cannot be negative.");

    const ticketNumber = `MNT-${Date.now().toString().slice(-6)}`;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      let locationArea = data.location_area || data.locationArea || "";
      if (roomId) {
        const rmRes = await client.query("SELECT id, room_number, status FROM rooms WHERE id = $1 FOR UPDATE;", [roomId]);
        if (rmRes.rows.length === 0) throw new Error(`Room #${roomId} not found.`);
        if (!locationArea) locationArea = `Room ${rmRes.rows[0].room_number}`;
        if (markRoomMaintenance && ["open", "in_progress", "on_hold"].includes(status) && rmRes.rows[0].status !== "occupied") {
          await client.query("UPDATE rooms SET status = 'maintenance' WHERE id = $1;", [roomId]);
        }
      }

      const resolvedAt = ["resolved", "closed"].includes(status) ? new Date().toISOString() : null;

      const ins = await client.query(
        `INSERT INTO maintenance_requests (
          ticket_number, room_id, location_area, category, title, description,
          priority, status, assigned_to, estimated_cost, actual_cost,
          reported_date, resolved_at, resolution_notes, mark_room_maintenance, reported_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::date, $13, $14, $15, $16)
        RETURNING *;`,
        [
          ticketNumber,
          roomId,
          locationArea.trim() || "General Property",
          category,
          title,
          data.description ? data.description.trim() : null,
          priority,
          status,
          assignedTo,
          estimatedCost,
          actualCost,
          reportedDate,
          resolvedAt,
          data.resolution_notes ? data.resolution_notes.trim() : null,
          markRoomMaintenance,
          userId || null,
        ]
      );

      await client.query("COMMIT");
      return this.getById(ins.rows[0].id);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async update(id, data) {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Maintenance ticket #${id} not found.`);

    const category = data.category || existing.category;
    const priority = data.priority || existing.priority;
    const status = data.status || existing.status;
    const title = (data.title ?? existing.title).trim();
    const estimatedCost = data.estimated_cost !== undefined ? toNum(data.estimated_cost) : existing.estimated_cost;
    const actualCost = data.actual_cost !== undefined ? toNum(data.actual_cost) : existing.actual_cost;
    const assignedTo = data.assigned_to !== undefined
      ? (data.assigned_to ? parseInt(data.assigned_to, 10) : null)
      : existing.assigned_to;
    const markRoomMaintenance = data.mark_room_maintenance !== undefined
      ? Boolean(data.mark_room_maintenance)
      : existing.mark_room_maintenance;

    if (!title) throw new Error("Issue title is required.");
    if (!VALID_CATEGORIES.includes(category)) throw new Error("Invalid maintenance category.");
    if (!VALID_PRIORITIES.includes(priority)) throw new Error("Invalid priority.");
    if (!VALID_STATUSES.includes(status)) throw new Error("Invalid status.");
    if (estimatedCost < 0 || actualCost < 0) throw new Error("Maintenance costs cannot be negative.");

    let resolvedAt = existing.resolved_at;
    if (["resolved", "closed"].includes(status) && !resolvedAt) {
      resolvedAt = new Date().toISOString();
    } else if (!["resolved", "closed"].includes(status)) {
      resolvedAt = null;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `UPDATE maintenance_requests
         SET
           location_area = $1,
           category = $2,
           title = $3,
           description = $4,
           priority = $5,
           status = $6,
           assigned_to = $7,
           estimated_cost = $8,
           actual_cost = $9,
           resolved_at = $10,
           resolution_notes = $11,
           mark_room_maintenance = $12,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $13;`,
        [
          (data.location_area ?? existing.location_area ?? "General Property").trim(),
          category,
          title,
          data.description !== undefined ? data.description : existing.description,
          priority,
          status,
          assignedTo,
          estimatedCost,
          actualCost,
          resolvedAt,
          data.resolution_notes !== undefined ? data.resolution_notes : existing.resolution_notes,
          markRoomMaintenance,
          existing.id,
        ]
      );

      if (existing.room_id && markRoomMaintenance) {
        const rmRes = await client.query("SELECT id, status FROM rooms WHERE id = $1 FOR UPDATE;", [existing.room_id]);
        const room = rmRes.rows[0];
        if (room) {
          if (["open", "in_progress", "on_hold"].includes(status) && room.status === "available") {
            await client.query("UPDATE rooms SET status = 'maintenance' WHERE id = $1;", [room.id]);
          } else if (["resolved", "closed"].includes(status) && room.status === "maintenance") {
            await client.query("UPDATE rooms SET status = 'available' WHERE id = $1;", [room.id]);
          }
        }
      }

      await client.query("COMMIT");
      return this.getById(existing.id);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async delete(id) {
    const res = await query("DELETE FROM maintenance_requests WHERE id = $1 RETURNING *;", [parseInt(id, 10)]);
    if (res.rows.length === 0) throw new Error(`Maintenance ticket #${id} not found.`);
    return res.rows[0];
  },
};

module.exports = Maintenance;
