const { query, pool } = require("../config/db");

const VALID_STATUSES = ["present", "absent", "half_day", "on_leave"];

/**
 * Helper to calculate late arrival based on shift start timings:
 * - morning: 09:00 (grace 15m -> late after 09:15)
 * - evening: 15:00 (grace 15m -> late after 15:15)
 * - night:   22:00 (grace 15m -> late after 22:15)
 * - rotational: 09:00 default
 */
function calculateLateArrival(shift = "morning", checkInTimeStr) {
  if (!checkInTimeStr) return { isLate: false, lateMinutes: 0 };

  const parts = checkInTimeStr.split(":").map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) {
    return { isLate: false, lateMinutes: 0 };
  }

  const checkInMin = parts[0] * 60 + parts[1];

  let scheduledStartMin = 9 * 60; // 09:00 default
  if (shift === "evening") scheduledStartMin = 15 * 60; // 15:00
  else if (shift === "night") scheduledStartMin = 22 * 60; // 22:00

  const gracePeriod = 15;
  const thresholdMin = scheduledStartMin + gracePeriod;

  if (checkInMin > thresholdMin) {
    return {
      isLate: true,
      lateMinutes: checkInMin - scheduledStartMin,
    };
  }

  return { isLate: false, lateMinutes: 0 };
}

/**
 * Helper to calculate total hours worked from check-in and check-out
 */
function calculateTotalHours(checkInTimeStr, checkOutTimeStr) {
  if (!checkInTimeStr || !checkOutTimeStr) return 0.0;

  const inParts = checkInTimeStr.split(":").map(Number);
  const outParts = checkOutTimeStr.split(":").map(Number);

  if (
    inParts.length < 2 ||
    outParts.length < 2 ||
    isNaN(inParts[0]) ||
    isNaN(inParts[1]) ||
    isNaN(outParts[0]) ||
    isNaN(outParts[1])
  ) {
    return 0.0;
  }

  const inMin = inParts[0] * 60 + inParts[1];
  const outMin = outParts[0] * 60 + outParts[1];

  if (outMin <= inMin) return 0.0;

  return parseFloat(((outMin - inMin) / 60).toFixed(2));
}

const Attendance = {
  VALID_STATUSES,

  /**
   * Dashboard statistics for a specific date (defaults to CURRENT_DATE)
   */
  async getStats(date) {
    const targetDate = date || new Date().toISOString().split("T")[0];

    // Total active staff in the hotel
    const totalStaffRes = await query(
      "SELECT COUNT(*)::int AS total FROM staff WHERE status = 'active';"
    );
    const totalActiveStaff = totalStaffRes.rows[0]?.total || 0;

    // Attendance summary for target date
    const summarySql = `
      SELECT 
        COUNT(CASE WHEN status = 'present' THEN 1 END)::int AS present_count,
        COUNT(CASE WHEN status = 'absent' THEN 1 END)::int AS absent_count,
        COUNT(CASE WHEN status = 'half_day' THEN 1 END)::int AS half_day_count,
        COUNT(CASE WHEN status = 'on_leave' THEN 1 END)::int AS on_leave_count,
        COUNT(CASE WHEN is_late = true THEN 1 END)::int AS late_count,
        COALESCE(SUM(total_hours), 0)::numeric AS total_hours_worked
      FROM staff_attendance
      WHERE attendance_date = $1::date;
    `;
    const summaryRes = await query(summarySql, [targetDate]);
    const s = summaryRes.rows[0] || {};

    const presentCount = parseInt(s.present_count, 10) || 0;
    const absentCount = parseInt(s.absent_count, 10) || 0;
    const halfDayCount = parseInt(s.half_day_count, 10) || 0;
    const onLeaveCount = parseInt(s.on_leave_count, 10) || 0;
    const lateCount = parseInt(s.late_count, 10) || 0;
    const totalHoursWorked = parseFloat(s.total_hours_worked) || 0;

    const markedCount = presentCount + absentCount + halfDayCount + onLeaveCount;
    const unmarkedCount = Math.max(0, totalActiveStaff - markedCount);

    const attendanceRate =
      totalActiveStaff > 0
        ? parseFloat((((presentCount + halfDayCount * 0.5) / totalActiveStaff) * 100).toFixed(1))
        : 0;

    // Department-wise breakdown for target date
    const deptSql = `
      SELECT s.department,
             COUNT(s.id)::int AS total_dept_staff,
             COUNT(CASE WHEN a.status = 'present' THEN 1 END)::int AS present,
             COUNT(CASE WHEN a.status = 'absent' THEN 1 END)::int AS absent,
             COUNT(CASE WHEN a.status = 'half_day' THEN 1 END)::int AS half_day,
             COUNT(CASE WHEN a.status = 'on_leave' THEN 1 END)::int AS on_leave,
             COUNT(CASE WHEN a.is_late = true THEN 1 END)::int AS late
      FROM staff s
      LEFT JOIN staff_attendance a ON s.id = a.staff_id AND a.attendance_date = $1::date
      WHERE s.status = 'active'
      GROUP BY s.department
      ORDER BY total_dept_staff DESC, s.department ASC;
    `;
    const deptRes = await query(deptSql, [targetDate]);

    const departmentBreakdown = deptRes.rows.map((row) => {
      const tot = parseInt(row.total_dept_staff, 10) || 0;
      const pres = parseInt(row.present, 10) || 0;
      const hf = parseInt(row.half_day, 10) || 0;
      const rate = tot > 0 ? parseFloat((((pres + hf * 0.5) / tot) * 100).toFixed(1)) : 0;
      return {
        department: row.department,
        totalStaff: tot,
        present: pres,
        absent: parseInt(row.absent, 10) || 0,
        halfDay: hf,
        onLeave: parseInt(row.on_leave, 10) || 0,
        late: parseInt(row.late, 10) || 0,
        attendanceRate: rate,
      };
    });

    return {
      targetDate,
      totalActiveStaff,
      presentCount,
      absentCount,
      halfDayCount,
      onLeaveCount,
      lateCount,
      unmarkedCount,
      attendanceRate,
      totalHoursWorked,
      departmentBreakdown,
    };
  },

  /**
   * Daily Attendance Roster: Returns all active staff with their attendance record on a given date.
   */
  async getDailySheet(date, { department, search } = {}) {
    const targetDate = date || new Date().toISOString().split("T")[0];

    let sql = `
      SELECT s.id AS staff_id,
             s.id,
             s.employee_id,
             s.full_name,
             s.full_name AS staff_name,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             s.phone,
             s.status AS staff_account_status,
             a.id AS attendance_id,
             a.id,
             a.attendance_date,
             a.status AS attendance_status,
             a.status,
             a.check_in_time,
             a.check_out_time,
             a.late_minutes,
             a.is_late,
             a.total_hours,
             a.remarks,
             a.updated_at AS attendance_updated_at,
             u.full_name AS recorded_by_name
      FROM staff s
      LEFT JOIN staff_attendance a ON s.id = a.staff_id AND a.attendance_date = $1::date
      LEFT JOIN users u ON a.recorded_by = u.id
      WHERE s.status = 'active'
    `;
    const params = [targetDate];

    if (department && department !== "all") {
      params.push(department.trim());
      sql += ` AND s.department = $${params.length}`;
    }

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      params.push(q);
      sql += ` AND (s.full_name ILIKE $${params.length} OR s.employee_id ILIKE $${params.length} OR s.department ILIKE $${params.length})`;
    }

    sql += " ORDER BY s.department ASC, s.full_name ASC;";
    const res = await query(sql, params);
    return res.rows;
  },

  /**
   * Directory of all attendance records with multi-filter and pagination.
   */
  async getAll({ search, department, status, startDate, endDate, sort = "date_desc", page, limit } = {}) {
    let baseSql = `
      FROM staff_attendance a
      JOIN staff s ON a.staff_id = s.id
      LEFT JOIN users u ON a.recorded_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      params.push(q);
      baseSql += ` AND (
        s.full_name ILIKE $${params.length} OR 
        s.employee_id ILIKE $${params.length} OR 
        s.department ILIKE $${params.length} OR
        COALESCE(s.designation, s.position) ILIKE $${params.length} OR
        a.remarks ILIKE $${params.length}
      )`;
    }

    if (department && department !== "all") {
      params.push(department.trim());
      baseSql += ` AND s.department = $${params.length}`;
    }

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      baseSql += ` AND a.status = $${params.length}`;
    }

    if (startDate) {
      params.push(startDate);
      baseSql += ` AND a.attendance_date >= $${params.length}::date`;
    }

    if (endDate) {
      params.push(endDate);
      baseSql += ` AND a.attendance_date <= $${params.length}::date`;
    }

    // Count
    const countSql = `SELECT COUNT(*)::int AS total ${baseSql}`;
    const countRes = await query(countSql, params);
    const totalCount = countRes.rows[0]?.total || 0;

    // Sorting
    let orderClause = " ORDER BY a.attendance_date DESC, a.id DESC";
    if (sort === "date_asc") {
      orderClause = " ORDER BY a.attendance_date ASC, a.id ASC";
    } else if (sort === "name_asc") {
      orderClause = " ORDER BY s.full_name ASC, a.attendance_date DESC";
    }

    let selectSql = `
      SELECT a.id,
             a.staff_id,
             s.employee_id,
             s.full_name,
             s.full_name AS staff_name,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             a.attendance_date,
             a.status,
             a.check_in_time,
             a.check_out_time,
             a.late_minutes,
             a.is_late,
             a.total_hours,
             a.remarks,
             a.created_at,
             a.updated_at,
             u.full_name AS recorded_by_name
      ${baseSql}
      ${orderClause}
    `;

    let totalPages = 1;
    let currentPage = 1;
    if (page && limit) {
      const pageNum = Math.max(1, parseInt(page, 10));
      const limitNum = Math.max(1, parseInt(limit, 10));
      currentPage = pageNum;
      totalPages = Math.ceil(totalCount / limitNum) || 1;
      const offset = (pageNum - 1) * limitNum;

      params.push(limitNum);
      selectSql += ` LIMIT $${params.length}`;
      params.push(offset);
      selectSql += ` OFFSET $${params.length}`;
    }

    const res = await query(selectSql, params);

    return {
      records: res.rows,
      totalCount,
      totalPages,
      currentPage,
    };
  },

  /**
   * Get single attendance record by ID.
   */
  async getById(id) {
    const sql = `
      SELECT a.*,
             s.employee_id,
             s.full_name,
             s.full_name AS staff_name,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             u.full_name AS recorded_by_name,
             u2.full_name AS updated_by_name
      FROM staff_attendance a
      JOIN staff s ON a.staff_id = s.id
      LEFT JOIN users u ON a.recorded_by = u.id
      LEFT JOIN users u2 ON a.updated_by = u2.id
      WHERE a.id = $1;
    `;
    const res = await query(sql, [id]);
    return res.rows[0] || null;
  },

  /**
   * Get individual employee attendance history and monthly analytics.
   */
  async getEmployeeAttendance(staffId, { month, year } = {}) {
    const staffRes = await query(
      `SELECT id, employee_id, full_name, department, COALESCE(designation, position) AS designation, shift, hire_date, status 
       FROM staff WHERE id = $1;`,
      [staffId]
    );
    const staff = staffRes.rows[0];
    if (!staff) {
      throw new Error(`Staff member with ID ${staffId} not found.`);
    }

    const now = new Date();
    const targetYear = year ? parseInt(year, 10) : now.getFullYear();
    const targetMonth = month ? parseInt(month, 10) : now.getMonth() + 1;

    const startDate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-01`;
    // Last day of month
    const endDate = new Date(targetYear, targetMonth, 0).toISOString().split("T")[0];

    const recordsSql = `
      SELECT a.*, u.full_name AS recorded_by_name
      FROM staff_attendance a
      LEFT JOIN users u ON a.recorded_by = u.id
      WHERE a.staff_id = $1 
        AND a.attendance_date >= $2::date 
        AND a.attendance_date <= $3::date
      ORDER BY a.attendance_date ASC;
    `;
    const recordsRes = await query(recordsSql, [staffId, startDate, endDate]);
    const records = recordsRes.rows;

    let presentDays = 0;
    let absentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let lateDays = 0;
    let totalWorkingHours = 0;

    records.forEach((r) => {
      if (r.status === "present") presentDays++;
      else if (r.status === "absent") absentDays++;
      else if (r.status === "half_day") halfDays++;
      else if (r.status === "on_leave") leaveDays++;

      if (r.is_late) lateDays++;
      totalWorkingHours += parseFloat(r.total_hours) || 0;
    });

    const recordedDaysCount = records.length;
    const attendancePercentage =
      recordedDaysCount > 0
        ? parseFloat((((presentDays + halfDays * 0.5) / recordedDaysCount) * 100).toFixed(1))
        : 0;

    return {
      staff,
      month: targetMonth,
      year: targetYear,
      startDate,
      endDate,
      presentDays,
      absentDays,
      halfDays,
      leaveDays,
      lateDays,
      totalWorkingHours: parseFloat(totalWorkingHours.toFixed(2)),
      recordedDaysCount,
      attendancePercentage,
      records,
    };
  },

  /**
   * Create single attendance record with rules:
   * 1. One record per employee per day (no duplicates).
   * 2. check_out_time > check_in_time.
   * 3. Late arrival calculation.
   */
  async create({
    staffId,
    attendanceDate,
    status,
    checkInTime,
    checkOutTime,
    remarks,
    recordedBy,
  }) {
    const sId = parseInt(staffId, 10);
    if (isNaN(sId)) {
      throw new Error("Valid staff ID is required.");
    }

    const staffRes = await query("SELECT id, shift, full_name FROM staff WHERE id = $1;", [sId]);
    const staff = staffRes.rows[0];
    if (!staff) {
      throw new Error(`Staff member with ID ${staffId} not found.`);
    }

    const stLower = (status || "").toLowerCase().trim();
    if (!VALID_STATUSES.includes(stLower)) {
      throw new Error(
        `Invalid attendance status '${status}'. Allowed statuses: ${VALID_STATUSES.join(", ")}`
      );
    }

    const attDate = attendanceDate || new Date().toISOString().split("T")[0];
    const todayDate = new Date().toISOString().split("T")[0];
    if (attDate > todayDate) {
      throw new Error("Attendance date cannot be in the future.");
    }

    // Check duplicate
    const dupCheck = await query(
      "SELECT id FROM staff_attendance WHERE staff_id = $1 AND attendance_date = $2::date;",
      [sId, attDate]
    );
    if (dupCheck.rows.length > 0) {
      throw new Error(
        `Attendance record already exists for ${staff.full_name} on ${attDate}. Duplicate entries are strictly prohibited. Please update the existing record.`
      );
    }

    // Time validation
    if (checkInTime && checkOutTime) {
      if (checkOutTime <= checkInTime) {
        throw new Error("Check-out time must be after check-in time.");
      }
    }

    // Calculate late arrival
    const { isLate, lateMinutes } = calculateLateArrival(staff.shift, checkInTime);

    // Calculate total hours
    const totalHours = calculateTotalHours(checkInTime, checkOutTime);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const insertSql = `
        INSERT INTO staff_attendance (
          staff_id,
          attendance_date,
          status,
          check_in_time,
          check_out_time,
          late_minutes,
          is_late,
          total_hours,
          remarks,
          recorded_by,
          updated_by,
          created_at,
          updated_at
        )
        VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING *;
      `;

      const insertRes = await client.query(insertSql, [
        sId,
        attDate,
        stLower,
        checkInTime || null,
        checkOutTime || null,
        lateMinutes,
        isLate,
        totalHours,
        remarks ? remarks.trim() : null,
        recordedBy || null,
      ]);

      const created = insertRes.rows[0];
      await client.query("COMMIT");

      return await this.getById(created.id);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Batch mark daily attendance for multiple employees in one transaction.
   * If record exists for date, it is updated; if not, it is created.
   */
  async batchMark({ date, records, recordedBy }) {
    const targetDate = date || new Date().toISOString().split("T")[0];
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error("Records array is required for batch attendance.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const results = [];

      for (const rec of records) {
        const sId = parseInt(rec.staffId !== undefined ? rec.staffId : rec.staff_id, 10);
        if (isNaN(sId) || !rec.status) continue;

        const stLower = rec.status.toLowerCase().trim();
        if (!VALID_STATUSES.includes(stLower)) continue;

        const recCheckIn = rec.checkInTime !== undefined ? rec.checkInTime : rec.check_in_time;
        const recCheckOut = rec.checkOutTime !== undefined ? rec.checkOutTime : rec.check_out_time;
        const recRemarks = rec.remarks !== undefined ? rec.remarks : null;

        // Fetch shift
        const staffRes = await client.query("SELECT shift FROM staff WHERE id = $1;", [sId]);
        const shift = staffRes.rows[0]?.shift || "morning";

        if (recCheckIn && recCheckOut && recCheckOut <= recCheckIn) {
          throw new Error(`Invalid check-out time for staff ID ${sId}: checkout must be after checkin.`);
        }

        const { isLate, lateMinutes } = calculateLateArrival(shift, recCheckIn);
        const totalHours = calculateTotalHours(recCheckIn, recCheckOut);

        // Upsert into staff_attendance
        const upsertSql = `
          INSERT INTO staff_attendance (
            staff_id, attendance_date, status, check_in_time, check_out_time,
            late_minutes, is_late, total_hours, remarks, recorded_by, updated_by,
            created_at, updated_at
          )
          VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (staff_id, attendance_date)
          DO UPDATE SET
            status = EXCLUDED.status,
            check_in_time = COALESCE(EXCLUDED.check_in_time, staff_attendance.check_in_time),
            check_out_time = COALESCE(EXCLUDED.check_out_time, staff_attendance.check_out_time),
            late_minutes = EXCLUDED.late_minutes,
            is_late = EXCLUDED.is_late,
            total_hours = EXCLUDED.total_hours,
            remarks = COALESCE(EXCLUDED.remarks, staff_attendance.remarks),
            updated_by = EXCLUDED.updated_by,
            updated_at = CURRENT_TIMESTAMP
          RETURNING *;
        `;

        const upRes = await client.query(upsertSql, [
          sId,
          targetDate,
          stLower,
          recCheckIn || null,
          recCheckOut || null,
          lateMinutes,
          isLate,
          totalHours,
          recRemarks ? recRemarks.trim() : null,
          recordedBy || null,
        ]);

        results.push(upRes.rows[0]);
      }

      await client.query("COMMIT");
      return results;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Update existing attendance record with audit trail.
   */
  async update(id, { status, checkInTime, checkOutTime, remarks, updatedBy }) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Attendance record with ID ${id} not found.`);
    }

    const stLower = status !== undefined ? status.toLowerCase().trim() : existing.status;
    if (status !== undefined && !VALID_STATUSES.includes(stLower)) {
      throw new Error(
        `Invalid attendance status '${status}'. Allowed statuses: ${VALID_STATUSES.join(", ")}`
      );
    }

    const inTime = checkInTime !== undefined ? checkInTime : existing.check_in_time;
    const outTime = checkOutTime !== undefined ? checkOutTime : existing.check_out_time;

    if (inTime && outTime && outTime <= inTime) {
      throw new Error("Check-out time must be after check-in time.");
    }

    const { isLate, lateMinutes } = calculateLateArrival(existing.shift, inTime);
    const totalHours = calculateTotalHours(inTime, outTime);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const updateSql = `
        UPDATE staff_attendance
        SET status = $1,
            check_in_time = $2,
            check_out_time = $3,
            late_minutes = $4,
            is_late = $5,
            total_hours = $6,
            remarks = COALESCE($7, remarks),
            updated_by = $8,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $9
        RETURNING *;
      `;

      await client.query(updateSql, [
        stLower,
        inTime || null,
        outTime || null,
        lateMinutes,
        isLate,
        totalHours,
        remarks !== undefined ? remarks : null,
        updatedBy || null,
        id,
      ]);

      await client.query("COMMIT");
      return await this.getById(id);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Delete attendance record safely.
   */
  async delete(id) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Attendance record with ID ${id} not found.`);
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM staff_attendance WHERE id = $1;", [id]);
      await client.query("COMMIT");
      return existing;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Reports generator for Daily, Monthly, or Department-wise attendance.
   */
  async getReports({ type = "daily", date, month, year, department } = {}) {
    if (type === "monthly") {
      const now = new Date();
      const targetYear = year ? parseInt(year, 10) : now.getFullYear();
      const targetMonth = month ? parseInt(month, 10) : now.getMonth() + 1;
      const startDate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-01`;
      const endDate = new Date(targetYear, targetMonth, 0).toISOString().split("T")[0];

      let filterSql = "WHERE a.attendance_date >= $1::date AND a.attendance_date <= $2::date";
      const params = [startDate, endDate];

      if (department && department !== "all") {
        params.push(department.trim());
        filterSql += ` AND s.department = $${params.length}`;
      }

      const sql = `
        SELECT s.id AS staff_id,
               s.employee_id,
               s.full_name,
               s.department,
               COALESCE(s.designation, s.position) AS designation,
               COUNT(CASE WHEN a.status = 'present' THEN 1 END)::int AS present_days,
               COUNT(CASE WHEN a.status = 'absent' THEN 1 END)::int AS absent_days,
               COUNT(CASE WHEN a.status = 'half_day' THEN 1 END)::int AS half_days,
               COUNT(CASE WHEN a.status = 'on_leave' THEN 1 END)::int AS leave_days,
               COUNT(CASE WHEN a.is_late = true THEN 1 END)::int AS late_days,
               COALESCE(SUM(a.total_hours), 0)::numeric AS total_hours
        FROM staff s
        LEFT JOIN staff_attendance a ON s.id = a.staff_id
        ${filterSql}
        GROUP BY s.id, s.employee_id, s.full_name, s.department, s.designation, s.position
        ORDER BY s.department ASC, s.full_name ASC;
      `;
      const res = await query(sql, params);
      const totalStaff = res.rows.length;
      let totalPresentDays = 0;
      let totalAbsentDays = 0;
      let totalHalfDays = 0;
      let totalLeaveDays = 0;
      let totalLateDays = 0;
      let totalHours = 0;
      res.rows.forEach((r) => {
        totalPresentDays += parseInt(r.present_days, 10) || 0;
        totalAbsentDays += parseInt(r.absent_days, 10) || 0;
        totalHalfDays += parseInt(r.half_days, 10) || 0;
        totalLeaveDays += parseInt(r.leave_days, 10) || 0;
        totalLateDays += parseInt(r.late_days, 10) || 0;
        totalHours += parseFloat(r.total_hours) || 0;
      });

      return {
        type: "monthly",
        month: targetMonth,
        year: targetYear,
        startDate,
        endDate,
        summary: {
          total_staff: totalStaff,
          total_records: totalStaff,
          present_count: totalPresentDays,
          absent_count: totalAbsentDays,
          half_day_count: totalHalfDays,
          leave_count: totalLeaveDays,
          late_count: totalLateDays,
          total_hours: parseFloat(totalHours.toFixed(2)),
        },
        records: res.rows,
        departmentBreakdown: [],
      };
    }

    // Default daily report
    const targetDate = date || new Date().toISOString().split("T")[0];
    const stats = await this.getStats(targetDate);
    const dailyRoster = await this.getDailySheet(targetDate, { department });

    return {
      type: "daily",
      date: targetDate,
      stats,
      roster: dailyRoster,
    };
  },
};

module.exports = Attendance;
