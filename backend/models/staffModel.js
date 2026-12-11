const { query, pool } = require("../config/db");

const Staff = {
  /**
   * Retrieve all staff with search, filters, pagination, and sorting.
   */
  async getAll({ search, department, status, sort = "newest", page, limit } = {}) {
    let baseSql = `
      FROM staff s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (search && search.trim()) {
      const s = `%${search.trim()}%`;
      params.push(s);
      baseSql += ` AND (
        s.full_name ILIKE $${params.length} OR 
        u.full_name ILIKE $${params.length} OR 
        s.employee_id ILIKE $${params.length} OR 
        s.phone ILIKE $${params.length} OR 
        u.phone ILIKE $${params.length} OR 
        s.email ILIKE $${params.length} OR 
        u.email ILIKE $${params.length} OR 
        s.department ILIKE $${params.length} OR 
        s.designation ILIKE $${params.length} OR 
        s.position ILIKE $${params.length}
      )`;
    }

    if (department && department !== "all") {
      params.push(department.trim());
      baseSql += ` AND s.department = $${params.length}`;
    }

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      baseSql += ` AND s.status = $${params.length}`;
    }

    // Count query
    const countSql = `SELECT COUNT(*)::int AS total ${baseSql}`;
    const countRes = await query(countSql, params);
    const totalCount = countRes.rows[0]?.total || 0;

    // Sorting
    let orderClause = " ORDER BY s.created_at DESC, s.id DESC";
    if (sort === "oldest") {
      orderClause = " ORDER BY s.created_at ASC, s.id ASC";
    } else if (sort === "name_asc") {
      orderClause = " ORDER BY COALESCE(s.full_name, u.full_name) ASC";
    } else if (sort === "name_desc") {
      orderClause = " ORDER BY COALESCE(s.full_name, u.full_name) DESC";
    } else if (sort === "salary_desc") {
      orderClause = " ORDER BY s.salary DESC";
    } else if (sort === "salary_asc") {
      orderClause = " ORDER BY s.salary ASC";
    }

    // Select query
    let selectSql = `
      SELECT s.id,
             s.employee_id,
             COALESCE(s.full_name, u.full_name) AS full_name,
             COALESCE(s.email, u.email) AS email,
             COALESCE(s.phone, u.phone) AS phone,
             s.address,
             s.gender,
             s.date_of_birth,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.position,
             s.employment_type,
             s.salary,
             s.hire_date,
             s.shift,
             s.status,
             s.emergency_contact,
             s.created_at,
             s.updated_at,
             s.user_id,
             u.role AS user_role
      ${baseSql}
      ${orderClause}
    `;

    // Pagination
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
      staff: res.rows,
      totalCount,
      totalPages,
      currentPage,
    };
  },

  /**
   * Get single staff member by ID with joined user details.
   */
  async getById(id) {
    const sql = `
      SELECT s.id,
             s.employee_id,
             COALESCE(s.full_name, u.full_name) AS full_name,
             COALESCE(s.email, u.email) AS email,
             COALESCE(s.phone, u.phone) AS phone,
             s.address,
             s.gender,
             s.date_of_birth,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.position,
             s.employment_type,
             s.salary,
             s.hire_date,
             s.shift,
             s.status,
             s.emergency_contact,
             s.created_at,
             s.updated_at,
             s.user_id,
             u.role AS user_role,
             u.status AS user_status
      FROM staff s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE s.id = $1
    `;
    const res = await query(sql, [id]);
    return res.rows[0] || null;
  },

  /**
   * Get staff by Employee ID.
   */
  async getByEmployeeId(employeeId) {
    if (!employeeId) return null;
    const sql = `SELECT * FROM staff WHERE LOWER(employee_id) = LOWER($1)`;
    const res = await query(sql, [employeeId.trim()]);
    return res.rows[0] || null;
  },

  /**
   * Get staff by Email.
   */
  async getByEmail(email) {
    if (!email) return null;
    const sql = `
      SELECT s.* 
      FROM staff s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE LOWER(s.email) = LOWER($1) OR LOWER(u.email) = LOWER($1)
    `;
    const res = await query(sql, [email.trim()]);
    return res.rows[0] || null;
  },

  /**
   * Generate next sequential Employee ID (e.g. EMP-001, EMP-002, etc.)
   */
  async generateNextEmployeeId() {
    const sql = `
      SELECT employee_id 
      FROM staff 
      WHERE employee_id ~ '^EMP-[0-9]+$' 
      ORDER BY id DESC 
      LIMIT 1;
    `;
    const res = await query(sql);
    if (res.rows.length === 0) {
      return "EMP-001";
    }
    const lastId = res.rows[0].employee_id;
    const numPart = parseInt(lastId.replace("EMP-", ""), 10);
    const nextNum = isNaN(numPart) ? 1 : numPart + 1;
    return `EMP-${String(nextNum).padStart(3, "0")}`;
  },

  /**
   * Register a new staff member inside a PostgreSQL transaction.
   */
  async create({
    fullName,
    employeeId,
    email,
    phone,
    address,
    gender = "Male",
    dateOfBirth,
    hireDate,
    department,
    designation,
    position,
    employmentType = "Full-time",
    salary = 0,
    status = "active",
    shift = "morning",
    emergencyContact,
    userId,
  }) {
    let finalEmpId = employeeId ? employeeId.trim().toUpperCase() : null;
    if (!finalEmpId) {
      finalEmpId = await this.generateNextEmployeeId();
    }

    const pos = (designation || position || "Staff").trim();
    const desig = (designation || position || "Staff").trim();
    const numSalary = Math.max(0, parseFloat(salary) || 0);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Check unique employee_id
      const checkSql = `SELECT id FROM staff WHERE LOWER(employee_id) = LOWER($1)`;
      const checkRes = await client.query(checkSql, [finalEmpId]);
      if (checkRes.rows.length > 0) {
        throw new Error(`Employee ID "${finalEmpId}" already exists. Please provide a unique Employee ID.`);
      }

      // Check unique email if provided
      if (email && email.trim()) {
        const emailCheck = await client.query(
          `SELECT id FROM staff WHERE LOWER(email) = LOWER($1)`,
          [email.trim()]
        );
        if (emailCheck.rows.length > 0) {
          throw new Error(`Email address "${email.trim()}" is already registered to another staff member.`);
        }
      }

      const insertSql = `
        INSERT INTO staff (
          employee_id,
          full_name,
          email,
          phone,
          address,
          gender,
          date_of_birth,
          hire_date,
          department,
          position,
          designation,
          employment_type,
          salary,
          status,
          shift,
          emergency_contact,
          user_id,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, CURRENT_DATE), $9, $10, $11, $12, $13, $14, $15, $16, $17, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING *
      `;

      const insertRes = await client.query(insertSql, [
        finalEmpId,
        fullName ? fullName.trim() : null,
        email ? email.trim().toLowerCase() : null,
        phone ? phone.trim() : null,
        address ? address.trim() : null,
        gender || "Male",
        dateOfBirth || null,
        hireDate || null,
        department.trim(),
        pos,
        desig,
        employmentType || "Full-time",
        numSalary.toFixed(2),
        status || "active",
        shift || "morning",
        emergencyContact ? emergencyContact.trim() : null,
        userId || null,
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
   * Update existing staff details.
   */
  async update(id, fields) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Staff member with ID ${id} not found.`);
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // If employee_id is changing, check uniqueness
      if (fields.employeeId && fields.employeeId.trim().toUpperCase() !== existing.employee_id) {
        const checkEmp = await client.query(
          `SELECT id FROM staff WHERE LOWER(employee_id) = LOWER($1) AND id != $2`,
          [fields.employeeId.trim(), id]
        );
        if (checkEmp.rows.length > 0) {
          throw new Error(`Employee ID "${fields.employeeId.trim().toUpperCase()}" is already assigned to another employee.`);
        }
      }

      // If email is changing, check uniqueness
      if (fields.email && fields.email.trim().toLowerCase() !== (existing.email || "").toLowerCase()) {
        const checkMail = await client.query(
          `SELECT id FROM staff WHERE LOWER(email) = LOWER($1) AND id != $2`,
          [fields.email.trim().toLowerCase(), id]
        );
        if (checkMail.rows.length > 0) {
          throw new Error(`Email address "${fields.email.trim()}" is already registered to another staff member.`);
        }
      }

      const desig = fields.designation !== undefined ? fields.designation : existing.designation;
      const pos = fields.position !== undefined ? fields.position : desig;

      const updateSql = `
        UPDATE staff
        SET employee_id = COALESCE($1, employee_id),
            full_name = COALESCE($2, full_name),
            email = COALESCE($3, email),
            phone = COALESCE($4, phone),
            address = COALESCE($5, address),
            gender = COALESCE($6, gender),
            date_of_birth = COALESCE($7::date, date_of_birth),
            hire_date = COALESCE($8::date, hire_date),
            department = COALESCE($9, department),
            position = COALESCE($10, position),
            designation = COALESCE($11, designation),
            employment_type = COALESCE($12, employment_type),
            salary = COALESCE($13::numeric, salary),
            status = COALESCE($14, status),
            shift = COALESCE($15, shift),
            emergency_contact = COALESCE($16, emergency_contact),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $17
        RETURNING *
      `;

      await client.query(updateSql, [
        fields.employeeId ? fields.employeeId.trim().toUpperCase() : null,
        fields.fullName ? fields.fullName.trim() : null,
        fields.email ? fields.email.trim().toLowerCase() : null,
        fields.phone ? fields.phone.trim() : null,
        fields.address !== undefined ? fields.address : null,
        fields.gender !== undefined ? fields.gender : null,
        fields.dateOfBirth !== undefined ? fields.dateOfBirth : null,
        fields.hireDate !== undefined ? fields.hireDate : null,
        fields.department ? fields.department.trim() : null,
        pos,
        desig,
        fields.employmentType !== undefined ? fields.employmentType : null,
        fields.salary !== undefined ? Math.max(0, parseFloat(fields.salary) || 0) : null,
        fields.status !== undefined ? fields.status : null,
        fields.shift !== undefined ? fields.shift : null,
        fields.emergencyContact !== undefined ? fields.emergencyContact : null,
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
   * One-click Toggle Status between 'active' and 'inactive'.
   */
  async toggleStatus(id) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Staff member with ID ${id} not found.`);
    }

    const nextStatus = existing.status === "active" ? "inactive" : "active";
    const updateSql = `
      UPDATE staff 
      SET status = $1, updated_at = CURRENT_TIMESTAMP 
      WHERE id = $2 
      RETURNING *
    `;
    await query(updateSql, [nextStatus, id]);
    return await this.getById(id);
  },

  /**
   * Delete a staff record safely with audit check.
   */
  async delete(id) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Staff member with ID ${id} not found.`);
    }

    // Safety guard: if staff is tied to primary admin user, reject deletion
    if (
      existing.user_id === 1 ||
      ((existing.user_role === "admin" || existing.user_role === "SUPER_ADMIN") && existing.id === 1)
    ) {
      throw new Error("Cannot delete primary System Administrator account.");
    }

    // Financial history guard: if staff has payroll records, reject deletion to protect audit trail
    const payrollCheck = await query(
      "SELECT id, payslip_number FROM staff_payroll WHERE staff_id = $1 LIMIT 1;",
      [id]
    );
    if (payrollCheck.rows.length > 0) {
      throw new Error(
        `Cannot delete staff member (${existing.full_name}): Employee has historical payroll records (${payrollCheck.rows[0].payslip_number}). Financial history cannot be deleted. Please set employee status to 'terminated' or 'inactive' to preserve statutory records.`
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM staff WHERE id = $1", [id]);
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
   * Live Staff Dashboard KPI aggregations in PostgreSQL.
   */
  async getStats() {
    const totalsSql = `
      SELECT 
        COUNT(*)::int AS total_staff,
        COUNT(CASE WHEN status = 'active' THEN 1 END)::int AS active_staff,
        COUNT(CASE WHEN status = 'inactive' THEN 1 END)::int AS inactive_staff,
        COUNT(CASE WHEN status = 'on_leave' THEN 1 END)::int AS on_leave_staff,
        COUNT(CASE WHEN status = 'terminated' THEN 1 END)::int AS terminated_staff,
        COALESCE(SUM(salary), 0)::numeric AS total_monthly_payroll
      FROM staff
    `;
    const totalsRes = await query(totalsSql);
    const summary = totalsRes.rows[0];

    // Department breakdown
    const deptSql = `
      SELECT department,
             COUNT(*)::int AS staff_count,
             COALESCE(SUM(salary), 0)::numeric AS total_payroll
      FROM staff
      GROUP BY department
      ORDER BY staff_count DESC, department ASC
    `;
    const deptRes = await query(deptSql);

    // Designation breakdown
    const desigSql = `
      SELECT COALESCE(designation, position) AS designation,
             COUNT(*)::int AS staff_count
      FROM staff
      GROUP BY COALESCE(designation, position)
      ORDER BY staff_count DESC, designation ASC
    `;
    const desigRes = await query(desigSql);

    // Recently added staff (5 latest)
    const recentSql = `
      SELECT s.id,
             s.employee_id,
             COALESCE(s.full_name, u.full_name) AS full_name,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.status,
             s.hire_date,
             s.created_at
      FROM staff s
      LEFT JOIN users u ON s.user_id = u.id
      ORDER BY s.created_at DESC, s.id DESC
      LIMIT 5
    `;
    const recentRes = await query(recentSql);

    const totalStaff = parseInt(summary.total_staff, 10) || 0;
    const departmentSummary = deptRes.rows.map((r) => ({
      department: r.department,
      count: parseInt(r.staff_count, 10),
      totalPayroll: parseFloat(r.total_payroll) || 0,
      percentage: totalStaff > 0 ? parseFloat(((parseInt(r.staff_count, 10) / totalStaff) * 100).toFixed(1)) : 0,
    }));

    return {
      totalStaff,
      activeStaff: parseInt(summary.active_staff, 10) || 0,
      inactiveStaff: parseInt(summary.inactive_staff, 10) || 0,
      onLeaveStaff: parseInt(summary.on_leave_staff, 10) || 0,
      terminatedStaff: parseInt(summary.terminated_staff, 10) || 0,
      totalMonthlyPayroll: parseFloat(summary.total_monthly_payroll) || 0,
      departmentSummary,
      designationSummary: desigRes.rows.map((r) => ({
        designation: r.designation,
        count: parseInt(r.staff_count, 10),
      })),
      recentStaff: recentRes.rows,
    };
  },
};

module.exports = Staff;
