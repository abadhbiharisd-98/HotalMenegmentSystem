const { query, pool } = require("../config/db");

const VALID_TYPES = [
  "daily_cleaning",
  "checkout_cleaning",
  "deep_cleaning",
  "turndown_service",
  "inspection",
  "linen_change",
];
const VALID_PRIORITIES = ["low", "normal", "high", "urgent"];
const VALID_STATUSES = ["pending", "in_progress", "completed", "verified", "cancelled"];

const Housekeeping = {
  async getStats() {
    const tasksRes = await query(`
      SELECT
        COUNT(*)::int AS total_tasks,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_tasks,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_tasks,
        COUNT(*) FILTER (WHERE status IN ('completed', 'verified'))::int AS completed_tasks,
        COUNT(*) FILTER (WHERE priority IN ('high', 'urgent') AND status IN ('pending', 'in_progress'))::int AS urgent_open_tasks,
        COUNT(*) FILTER (WHERE scheduled_date = CURRENT_DATE)::int AS today_tasks
      FROM housekeeping_tasks;
    `);
    const roomRes = await query(`
      SELECT
        COUNT(*)::int AS total_rooms,
        COUNT(*) FILTER (WHERE status = 'available')::int AS available_rooms,
        COUNT(*) FILTER (WHERE status = 'occupied')::int AS occupied_rooms,
        COUNT(*) FILTER (WHERE status = 'cleaning')::int AS cleaning_rooms,
        COUNT(*) FILTER (WHERE status = 'maintenance')::int AS maintenance_rooms
      FROM rooms;
    `);
    return {
      ...tasksRes.rows[0],
      rooms: roomRes.rows[0],
    };
  },

  async getAll({ status, taskType, priority, roomId, assignedTo, scheduledDate, search } = {}) {
    let sql = `
      SELECT
        hk.*,
        r.room_number,
        r.floor,
        r.status AS room_status,
        rt.name AS room_type,
        s.full_name AS staff_name,
        s.employee_id AS staff_employee_id,
        s.department AS staff_department,
        u.full_name AS created_by_name
      FROM housekeeping_tasks hk
      JOIN rooms r ON hk.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      LEFT JOIN staff s ON hk.assigned_to = s.id
      LEFT JOIN users u ON hk.created_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== "all") {
      params.push(status);
      sql += ` AND hk.status = $${params.length}`;
    }
    if (taskType && taskType !== "all") {
      params.push(taskType);
      sql += ` AND hk.task_type = $${params.length}`;
    }
    if (priority && priority !== "all") {
      params.push(priority);
      sql += ` AND hk.priority = $${params.length}`;
    }
    if (roomId && roomId !== "all") {
      params.push(parseInt(roomId, 10));
      sql += ` AND hk.room_id = $${params.length}`;
    }
    if (assignedTo && assignedTo !== "all") {
      params.push(parseInt(assignedTo, 10));
      sql += ` AND hk.assigned_to = $${params.length}`;
    }
    if (scheduledDate) {
      params.push(scheduledDate);
      sql += ` AND hk.scheduled_date = $${params.length}::date`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (r.room_number ILIKE $${params.length} OR s.full_name ILIKE $${params.length} OR hk.notes ILIKE $${params.length})`;
    }

    sql += " ORDER BY hk.scheduled_date DESC, hk.id DESC LIMIT 200;";
    const res = await query(sql, params);
    return res.rows;
  },

  async getById(id) {
    const res = await query(
      `SELECT
        hk.*,
        r.room_number,
        r.floor,
        r.status AS room_status,
        rt.name AS room_type,
        s.full_name AS staff_name,
        s.employee_id AS staff_employee_id
       FROM housekeeping_tasks hk
       JOIN rooms r ON hk.room_id = r.id
       JOIN room_types rt ON r.room_type_id = rt.id
       LEFT JOIN staff s ON hk.assigned_to = s.id
       WHERE hk.id = $1;`,
      [parseInt(id, 10)]
    );
    return res.rows[0] || null;
  },

  async create(data, userId = null) {
    const roomId = parseInt(data.room_id || data.roomId, 10);
    const taskType = (data.task_type || data.taskType || "daily_cleaning").trim();
    const priority = (data.priority || "normal").trim();
    const status = (data.status || "pending").trim();
    const assignedTo = data.assigned_to || data.assignedTo ? parseInt(data.assigned_to || data.assignedTo, 10) : null;
    const scheduledDate = data.scheduled_date || data.scheduledDate || new Date().toISOString().split("T")[0];
    const syncRoomStatus = data.sync_room_status !== undefined ? Boolean(data.sync_room_status) : true;

    if (!roomId || isNaN(roomId)) throw new Error("Room is required.");
    if (!VALID_TYPES.includes(taskType)) throw new Error(`Invalid task type.`);
    if (!VALID_PRIORITIES.includes(priority)) throw new Error(`Invalid priority.`);
    if (!VALID_STATUSES.includes(status)) throw new Error(`Invalid status.`);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const roomRes = await client.query("SELECT * FROM rooms WHERE id = $1 FOR UPDATE;", [roomId]);
      if (roomRes.rows.length === 0) throw new Error(`Room #${roomId} not found.`);
      const room = roomRes.rows[0];

      const startedAt = status === "in_progress" ? new Date().toISOString() : null;
      const completedAt = status === "completed" || status === "verified" ? new Date().toISOString() : null;

      const ins = await client.query(
        `INSERT INTO housekeeping_tasks (
          room_id, task_type, priority, status, assigned_to, scheduled_date,
          started_at, completed_at, notes, sync_room_status, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11)
        RETURNING *;`,
        [
          roomId,
          taskType,
          priority,
          status,
          assignedTo || null,
          scheduledDate,
          startedAt,
          completedAt,
          data.notes ? data.notes.trim() : null,
          syncRoomStatus,
          userId || null,
        ]
      );

      if (syncRoomStatus && status === "in_progress" && room.status === "available") {
        await client.query("UPDATE rooms SET status = 'cleaning' WHERE id = $1;", [roomId]);
      }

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
    if (!existing) throw new Error(`Housekeeping task #${id} not found.`);

    const taskType = data.task_type || data.taskType || existing.task_type;
    const priority = data.priority || existing.priority;
    const status = data.status || existing.status;
    const assignedTo = data.assigned_to !== undefined
      ? (data.assigned_to ? parseInt(data.assigned_to, 10) : null)
      : existing.assigned_to;
    const syncRoomStatus = data.sync_room_status !== undefined ? Boolean(data.sync_room_status) : existing.sync_room_status;

    if (!VALID_TYPES.includes(taskType)) throw new Error(`Invalid task type.`);
    if (!VALID_PRIORITIES.includes(priority)) throw new Error(`Invalid priority.`);
    if (!VALID_STATUSES.includes(status)) throw new Error(`Invalid status.`);

    let startedAt = existing.started_at;
    let completedAt = existing.completed_at;
    if (status === "in_progress" && !startedAt) startedAt = new Date().toISOString();
    if ((status === "completed" || status === "verified") && !completedAt) completedAt = new Date().toISOString();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `UPDATE housekeeping_tasks
         SET
           task_type = $1,
           priority = $2,
           status = $3,
           assigned_to = $4,
           scheduled_date = COALESCE($5::date, scheduled_date),
           started_at = $6,
           completed_at = $7,
           notes = $8,
           sync_room_status = $9,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $10;`,
        [
          taskType,
          priority,
          status,
          assignedTo,
          data.scheduled_date || data.scheduledDate || existing.scheduled_date,
          startedAt,
          completedAt,
          data.notes !== undefined ? data.notes : existing.notes,
          syncRoomStatus,
          existing.id,
        ]
      );

      if (syncRoomStatus) {
        const roomRes = await client.query("SELECT id, status FROM rooms WHERE id = $1 FOR UPDATE;", [existing.room_id]);
        const room = roomRes.rows[0];
        if (room) {
          if (status === "in_progress" && room.status === "available") {
            await client.query("UPDATE rooms SET status = 'cleaning' WHERE id = $1;", [room.id]);
          } else if ((status === "completed" || status === "verified") && room.status === "cleaning") {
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
    const res = await query("DELETE FROM housekeeping_tasks WHERE id = $1 RETURNING *;", [parseInt(id, 10)]);
    if (res.rows.length === 0) throw new Error(`Housekeeping task #${id} not found.`);
    return res.rows[0];
  },
};

module.exports = Housekeeping;
