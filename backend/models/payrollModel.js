 const { query, pool } = require("../config/db");

/**
 * Helper to calculate number of days in a given month and year
 */
function getDaysInMonth(month, year) {
  return new Date(year, month, 0).getDate();
}

/**
 * Format number to 2 decimal places
 */
function toNum(val, defaultVal = 0.0) {
  const n = parseFloat(val);
  return isNaN(n) ? defaultVal : parseFloat(n.toFixed(2));
}

/**
 * Pure calculation engine for salary components.
 * Shared by getPreview, generatePayroll, and audit verification.
 */
function calculateSalaryComponents({
  basicSalary,
  totalMonthDays,
  presentDays = 0,
  absentDays = 0,
  halfDays = 0,
  paidLeaveDays = 0,
  unpaidLeaveDays = null,
  totalHoursWorked = null,
  overtimeHours = null,
  allowances = 0,
  bonus = 0,
  incentives = 0,
  taxDeduction = 0,
  otherDeductions = 0,
  advanceDeduction = 0,
  overtimeMultiplier = 1.5,
  absenceDeduction = null,
  overtimePay = null,
}) {
  const basic = toNum(basicSalary);
  const daysInMonth = parseInt(totalMonthDays, 10) || 30;
  const perDaySalary = toNum(basic / daysInMonth);

  const pres = toNum(presentDays);
  const abs = toNum(absentDays);
  const half = toNum(halfDays);
  const leave = toNum(paidLeaveDays);
  const unpaid = unpaidLeaveDays !== null && unpaidLeaveDays !== undefined ? toNum(unpaidLeaveDays) : 0.0;

  // Payable days = present + (half_days * 0.5) + paid_leave
  const payableDays = toNum(pres + half * 0.5 + leave);

  // Absence deduction = (absent_days + unpaid_leave_days + half_days * 0.5) * per_day_salary
  // Paid leave is strictly exempt from deductions. Unpaid absence/leave is deducted exactly once.
  const computedAbsenceDeduction = absenceDeduction !== null && absenceDeduction !== undefined
    ? toNum(absenceDeduction)
    : toNum((abs + unpaid + half * 0.5) * perDaySalary);

  // Overtime hours and pay calculation
  let computedOtHours = 0;
  if (overtimeHours !== null && overtimeHours !== undefined) {
    computedOtHours = toNum(overtimeHours);
  } else if (totalHoursWorked !== null && totalHoursWorked !== undefined) {
    const expectedHours = pres * 8.0 + half * 4.0;
    computedOtHours = toNum(Math.max(0, toNum(totalHoursWorked) - expectedHours));
  }

  const perHourRate = toNum(perDaySalary / 8.0);
  const computedOtPay = overtimePay !== null && overtimePay !== undefined
    ? toNum(overtimePay)
    : toNum(computedOtHours * perHourRate * overtimeMultiplier);

  const alloc = toNum(allowances);
  const bon = toNum(bonus);
  const inc = toNum(incentives);
  const tax = toNum(taxDeduction);
  const other = toNum(otherDeductions);
  const adv = toNum(advanceDeduction);

  const grossSalary = toNum(basic + alloc + bon + computedOtPay + inc);
  const totalDeductions = toNum(computedAbsenceDeduction + tax + other + adv);
  const netSalary = toNum(Math.max(0, grossSalary - totalDeductions));

  return {
    basicSalary: basic,
    totalMonthDays: daysInMonth,
    perDaySalary,
    presentDays: pres,
    absentDays: abs,
    halfDays: half,
    paidLeaveDays: leave,
    unpaidLeaveDays: unpaid,
    payableDays,
    overtimeHours: computedOtHours,
    perHourRate,
    overtimePay: computedOtPay,
    allowances: alloc,
    bonus: bon,
    incentives: inc,
    grossSalary,
    absenceDeduction: computedAbsenceDeduction,
    taxDeduction: tax,
    otherDeductions: other,
    advanceDeduction: adv,
    totalDeductions,
    netSalary,
  };
}

const Payroll = {
  /**
   * Get Payroll Dashboard Statistics for a given month and year.
   */
  async getStats({ month, year } = {}) {
    const now = new Date();
    const targetMonth = month ? parseInt(month, 10) : now.getMonth() + 1;
    const targetYear = year ? parseInt(year, 10) : now.getFullYear();

    // Total active employees
    const staffCountRes = await query("SELECT COUNT(*)::int AS total FROM staff WHERE status = 'active';");
    const totalActiveStaff = staffCountRes.rows[0]?.total || 0;

    // Payroll summary for the month
    const sql = `
      SELECT 
        COUNT(*)::int AS total_records,
        COUNT(CASE WHEN status = 'draft' THEN 1 END)::int AS count_draft,
        COUNT(CASE WHEN status = 'approved' THEN 1 END)::int AS count_approved,
        COUNT(CASE WHEN payment_status = 'paid' THEN 1 END)::int AS count_paid,
        COUNT(CASE WHEN payment_status = 'partially_paid' THEN 1 END)::int AS count_partially_paid,
        COUNT(CASE WHEN payment_status = 'unpaid' THEN 1 END)::int AS count_unpaid,
        COALESCE(SUM(basic_salary), 0)::numeric AS total_basic,
        COALESCE(SUM(allowances), 0)::numeric AS total_allowances,
        COALESCE(SUM(bonus), 0)::numeric AS total_bonus,
        COALESCE(SUM(overtime_pay), 0)::numeric AS total_overtime,
        COALESCE(SUM(total_deductions), 0)::numeric AS total_deductions,
        COALESCE(SUM(net_salary), 0)::numeric AS total_net_payroll,
        COALESCE(SUM(total_paid), 0)::numeric AS total_paid_salary,
        COALESCE(SUM(remaining_balance), 0)::numeric AS total_pending_salary
      FROM staff_payroll
      WHERE payroll_month = $1 AND payroll_year = $2;
    `;
    const res = await query(sql, [targetMonth, targetYear]);
    const row = res.rows[0] || {};

    const totalNetPayroll = toNum(row.total_net_payroll);
    const totalPaidSalary = toNum(row.total_paid_salary);
    const totalPendingSalary = toNum(row.total_pending_salary);

    return {
      month: targetMonth,
      year: targetYear,
      totalActiveStaff,
      processedEmployees: parseInt(row.total_records, 10) || 0,
      countDraft: parseInt(row.count_draft, 10) || 0,
      countApproved: parseInt(row.count_approved, 10) || 0,
      countPaid: parseInt(row.count_paid, 10) || 0,
      countPartiallyPaid: parseInt(row.count_partially_paid, 10) || 0,
      countUnpaid: parseInt(row.count_unpaid, 10) || 0,
      totalBasic: toNum(row.total_basic),
      totalAllowances: toNum(row.total_allowances),
      totalBonus: toNum(row.total_bonus),
      totalOvertime: toNum(row.total_overtime),
      totalDeductions: toNum(row.total_deductions),
      totalMonthlyPayroll: totalNetPayroll,
      totalPaidSalary,
      pendingSalary: totalPendingSalary,
    };
  },

  /**
   * Preview monthly payroll calculations for active employees before generating.
   * Pulls attendance from staff_attendance and computes transparent breakdown.
   */
  async getPreview({ month, year, department, staffId, allowances = 0, bonus = 0, incentives = 0, taxDeduction = 0, otherDeductions = 0, advanceDeduction = 0 } = {}) {
    const now = new Date();
    const targetMonth = month ? parseInt(month, 10) : now.getMonth() + 1;
    const targetYear = year ? parseInt(year, 10) : now.getFullYear();
    const totalMonthDays = getDaysInMonth(targetMonth, targetYear);

    const startDate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-01`;
    const endDate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(totalMonthDays).padStart(2, "0")}`;

    let staffSql = `
      SELECT s.id,
             s.employee_id,
             s.full_name,
             s.email,
             s.phone,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             s.salary AS basic_salary,
             s.status,
             p.id AS existing_payroll_id,
             p.status AS existing_payroll_status,
             p.payment_status AS existing_payment_status,
             p.payslip_number AS existing_payslip_number,
             p.net_salary AS existing_net_salary
      FROM staff s
      LEFT JOIN staff_payroll p ON s.id = p.staff_id AND p.payroll_month = $1 AND p.payroll_year = $2
      WHERE s.status = 'active'
    `;
    const staffParams = [targetMonth, targetYear];

    if (department && department !== "all") {
      staffParams.push(department.trim());
      staffSql += ` AND s.department = $${staffParams.length}`;
    }

    if (staffId) {
      staffParams.push(parseInt(staffId, 10));
      staffSql += ` AND s.id = $${staffParams.length}`;
    }

    staffSql += " ORDER BY s.department ASC, s.full_name ASC;";
    const staffRes = await query(staffSql, staffParams);

    // For each staff, calculate attendance metrics in this date range
    const previews = [];

    for (const emp of staffRes.rows) {
      const attSql = `
        SELECT 
          COUNT(CASE WHEN status = 'present' THEN 1 END)::int AS present_count,
          COUNT(CASE WHEN status = 'absent' THEN 1 END)::int AS absent_count,
          COUNT(CASE WHEN status = 'half_day' THEN 1 END)::int AS half_day_count,
          COUNT(CASE WHEN status = 'on_leave' THEN 1 END)::int AS leave_count,
          COALESCE(SUM(total_hours), 0)::numeric AS total_hours_worked
        FROM staff_attendance
        WHERE staff_id = $1 AND attendance_date >= $2::date AND attendance_date <= $3::date;
      `;
      const attRes = await query(attSql, [emp.id, startDate, endDate]);
      const att = attRes.rows[0] || {};

      const presentDays = parseInt(att.present_count, 10) || 0;
      const absentDays = parseInt(att.absent_count, 10) || 0;
      const halfDays = parseInt(att.half_day_count, 10) || 0;
      const leaveDays = parseInt(att.leave_count, 10) || 0;
      const totalHoursWorked = parseFloat(att.total_hours_worked) || 0.0;

      // Pure Calculation Engine shared by Preview and Generation
      const calc = calculateSalaryComponents({
        basicSalary: emp.basic_salary,
        totalMonthDays,
        presentDays,
        absentDays,
        halfDays,
        paidLeaveDays: leaveDays,
        totalHoursWorked,
        allowances,
        bonus,
        incentives,
        taxDeduction,
        otherDeductions,
        advanceDeduction,
      });

      previews.push({
        staffId: emp.id,
        employeeId: emp.employee_id,
        fullName: emp.full_name,
        department: emp.department,
        designation: emp.designation,
        shift: emp.shift,
        totalMonthDays: calc.totalMonthDays,
        presentDays: calc.presentDays,
        absentDays: calc.absentDays,
        halfDays: calc.halfDays,
        paidLeaveDays: calc.paidLeaveDays,
        unpaidLeaveDays: calc.unpaidLeaveDays,
        payableDays: calc.payableDays,
        overtimeHours: calc.overtimeHours,
        totalHoursWorked,
        basicSalary: calc.basicSalary,
        perDaySalary: calc.perDaySalary,
        allowances: calc.allowances,
        bonus: calc.bonus,
        overtimePay: calc.overtimePay,
        incentives: calc.incentives,
        grossSalary: calc.grossSalary,
        absenceDeduction: calc.absenceDeduction,
        taxDeduction: calc.taxDeduction,
        otherDeductions: calc.otherDeductions,
        advanceDeduction: calc.advanceDeduction,
        totalDeductions: calc.totalDeductions,
        netSalary: calc.netSalary,
        existingPayrollId: emp.existing_payroll_id,
        existingPayrollStatus: emp.existing_payroll_status,
        existingPaymentStatus: emp.existing_payment_status,
        existingPayslipNumber: emp.existing_payslip_number,
        isProcessed: !!emp.existing_payroll_id,
      });
    }

    return {
      month: targetMonth,
      year: targetYear,
      totalMonthDays,
      count: previews.length,
      previews,
    };
  },

  /**
   * Process and generate monthly payroll records for selected or all active staff.
   * Creates draft records inside a PostgreSQL transaction.
   */
  async generatePayroll({ month, year, records, recordedBy }) {
    const now = new Date();
    const targetMonth = month ? parseInt(month, 10) : now.getMonth() + 1;
    const targetYear = year ? parseInt(year, 10) : now.getFullYear();
    const totalMonthDays = getDaysInMonth(targetMonth, targetYear);

    if (!Array.isArray(records) || records.length === 0) {
      throw new Error("No employee records provided for payroll processing.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const generated = [];

      for (const item of records) {
        const staffId = parseInt(item.staffId, 10);
        if (isNaN(staffId)) continue;

        // Check if payroll already exists
        const dupCheck = await client.query(
          "SELECT id, status, payslip_number FROM staff_payroll WHERE staff_id = $1 AND payroll_month = $2 AND payroll_year = $3;",
          [staffId, targetMonth, targetYear]
        );

        if (dupCheck.rows.length > 0) {
          const existing = dupCheck.rows[0];
          if (existing.status !== "draft") {
            throw new Error(
              `Payroll for employee #${staffId} for ${targetMonth}/${targetYear} is already ${existing.status} (${existing.payslip_number}). Finalized payroll cannot be overwritten.`
            );
          }
          // If draft, remove previous draft to replace with updated calculation
          await client.query("DELETE FROM staff_payroll WHERE id = $1;", [existing.id]);
        }

        // Fetch staff info
        const staffRes = await client.query(
          "SELECT id, employee_id, full_name, salary FROM staff WHERE id = $1;",
          [staffId]
        );
        const staff = staffRes.rows[0];
        if (!staff) continue;

        // Use Unified Calculation Engine
        const calc = calculateSalaryComponents({
          basicSalary: item.basicSalary !== undefined ? item.basicSalary : staff.salary,
          totalMonthDays,
          presentDays: item.presentDays,
          absentDays: item.absentDays,
          halfDays: item.halfDays,
          paidLeaveDays: item.paidLeaveDays,
          unpaidLeaveDays: item.unpaidLeaveDays,
          overtimeHours: item.overtimeHours,
          allowances: item.allowances,
          bonus: item.bonus,
          incentives: item.incentives,
          absenceDeduction: item.absenceDeduction,
          overtimePay: item.overtimePay,
          taxDeduction: item.taxDeduction,
          otherDeductions: item.otherDeductions,
          advanceDeduction: item.advanceDeduction,
        });

        // Generate payslip number
        const cleanEmpId = (staff.employee_id || `EMP${String(staff.id).padStart(3, "0")}`).replace(/[^A-Za-z0-9]/g, "");
        const payslipNumber = `SLIP-${targetYear}${String(targetMonth).padStart(2, "0")}-${cleanEmpId}`;

        const insertSql = `
          INSERT INTO staff_payroll (
            staff_id, payroll_month, payroll_year, total_month_days, payable_days,
            present_days, absent_days, half_days, paid_leave_days, unpaid_leave_days,
            overtime_hours, basic_salary, per_day_salary, allowances, bonus,
            overtime_pay, incentives, gross_salary, absence_deduction, tax_deduction,
            other_deductions, advance_deduction, total_deductions, net_salary,
            status, payment_status, total_paid, remaining_balance, payslip_number,
            notes, generated_by, created_at, updated_at
          )
          VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
            $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
            $21, $22, $23, $24, 'draft', 'unpaid', 0.00, $24, $25,
            $26, $27, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )
          RETURNING *;
        `;

        const insertRes = await client.query(insertSql, [
          staffId,
          targetMonth,
          targetYear,
          calc.totalMonthDays,
          calc.payableDays,
          calc.presentDays,
          calc.absentDays,
          calc.halfDays,
          calc.paidLeaveDays,
          calc.unpaidLeaveDays,
          calc.overtimeHours,
          calc.basicSalary,
          calc.perDaySalary,
          calc.allowances,
          calc.bonus,
          calc.overtimePay,
          calc.incentives,
          calc.grossSalary,
          calc.absenceDeduction,
          calc.taxDeduction,
          calc.otherDeductions,
          calc.advanceDeduction,
          calc.totalDeductions,
          calc.netSalary,
          payslipNumber,
          item.notes ? item.notes.trim() : null,
          recordedBy || null,
        ]);

        generated.push(insertRes.rows[0]);
      }

      await client.query("COMMIT");
      return generated;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Approve a single payroll record or batch of draft payroll records.
   */
  async approvePayroll(id, userId) {
    const pId = parseInt(id, 10);
    const existingRes = await query("SELECT * FROM staff_payroll WHERE id = $1;", [pId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new Error(`Payroll record #${id} not found.`);
    }

    if (existing.status !== "draft") {
      throw new Error(`Payroll record #${id} is already in '${existing.status}' status.`);
    }

    const updateSql = `
      UPDATE staff_payroll
      SET status = 'approved',
          approved_by = $2,
          approved_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *;
    `;
    const res = await query(updateSql, [pId, userId || null]);
    return res.rows[0];
  },

  /**
   * Batch approve all draft payrolls for a given month and year.
   */
  async batchApprove({ month, year, userId } = {}) {
    const updateSql = `
      UPDATE staff_payroll
      SET status = 'approved',
          approved_by = $3,
          approved_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE payroll_month = $1 AND payroll_year = $2 AND status = 'draft'
      RETURNING *;
    `;
    const res = await query(updateSql, [month, year, userId || null]);
    return res.rows;
  },

  /**
   * Record a salary payment against an approved/partially paid payroll record.
   */
  async recordPayment({ payrollId, amount, paymentMethod, transactionReference, remarks, paidBy }) {
    const pId = parseInt(payrollId, 10);
    const pAmount = toNum(amount);

    if (isNaN(pId)) throw new Error("Valid Payroll ID is required.");
    if (isNaN(pAmount) || pAmount <= 0) {
      throw new Error("Payment amount must be greater than zero.");
    }

    const validMethods = ["cash", "upi", "bank_transfer", "cheque"];
    const methodLower = (paymentMethod || "bank_transfer").toLowerCase().trim();
    if (!validMethods.includes(methodLower)) {
      throw new Error(`Invalid payment method '${paymentMethod}'. Allowed methods: ${validMethods.join(", ")}`);
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Fetch payroll
      const payrollRes = await client.query(
        "SELECT * FROM staff_payroll WHERE id = $1 FOR UPDATE;",
        [pId]
      );
      const payroll = payrollRes.rows[0];
      if (!payroll) {
        throw new Error(`Payroll record #${pId} not found.`);
      }

      if (payroll.status === "draft") {
        throw new Error(
          `Payroll #${pId} is still in 'draft' status. It must be approved before recording salary payments.`
        );
      }

      const currentBalance = toNum(payroll.remaining_balance);
      if (pAmount > currentBalance) {
        throw new Error(
          `Payment amount ₹${pAmount.toFixed(2)} exceeds remaining unpaid salary balance of ₹${currentBalance.toFixed(2)}.`
        );
      }

      // Record in payroll_payments
      const insertPaySql = `
        INSERT INTO payroll_payments (
          payroll_id, staff_id, amount, payment_method, payment_status,
          payment_date, transaction_reference, remarks, paid_by, created_at
        )
        VALUES ($1, $2, $3, $4, 'completed', CURRENT_DATE, $5, $6, $7, CURRENT_TIMESTAMP)
        RETURNING *;
      `;
      const payRes = await client.query(insertPaySql, [
        pId,
        payroll.staff_id,
        pAmount,
        methodLower,
        transactionReference ? transactionReference.trim() : null,
        remarks ? remarks.trim() : null,
        paidBy || null,
      ]);
      const recordedPayment = payRes.rows[0];

      // Update payroll balance & status
      const newTotalPaid = toNum(toNum(payroll.total_paid) + pAmount);
      const newRemainingBalance = toNum(Math.max(0, toNum(payroll.net_salary) - newTotalPaid));
      const newPaymentStatus = newRemainingBalance === 0 ? "paid" : "partially_paid";
      const newStatus = newRemainingBalance === 0 ? "paid" : "partially_paid";

      const updatePayrollSql = `
        UPDATE staff_payroll
        SET total_paid = $2,
            remaining_balance = $3,
            payment_status = $4,
            status = $5,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING *;
      `;
      const updatedPayrollRes = await client.query(updatePayrollSql, [
        pId,
        newTotalPaid,
        newRemainingBalance,
        newPaymentStatus,
        newStatus,
      ]);

      await client.query("COMMIT");

      return {
        payment: recordedPayment,
        payroll: updatedPayrollRes.rows[0],
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Add authorized post-finalization adjustment to an approved payroll record.
   */
  async addAdjustment({ payrollId, adjustmentType, amount, reason, authorizedBy }) {
    const pId = parseInt(payrollId, 10);
    const adjAmount = toNum(amount);
    const typeLower = (adjustmentType || "").toLowerCase().trim();

    if (!["addition", "deduction"].includes(typeLower)) {
      throw new Error("Adjustment type must be either 'addition' or 'deduction'.");
    }
    if (isNaN(adjAmount) || adjAmount <= 0) {
      throw new Error("Adjustment amount must be greater than zero.");
    }
    if (!reason || !reason.trim()) {
      throw new Error("Reason for payroll adjustment is mandatory for audit.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const payrollRes = await client.query(
        "SELECT * FROM staff_payroll WHERE id = $1 FOR UPDATE;",
        [pId]
      );
      const payroll = payrollRes.rows[0];
      if (!payroll) {
        throw new Error(`Payroll record #${pId} not found.`);
      }

      // Record adjustment
      const insertAdjSql = `
        INSERT INTO payroll_adjustments (
          payroll_id, adjustment_type, amount, reason, authorized_by, created_at
        )
        VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
        RETURNING *;
      `;
      const adjRes = await client.query(insertAdjSql, [
        pId,
        typeLower,
        adjAmount,
        reason.trim(),
        authorizedBy || null,
      ]);

      // Recalculate net_salary and remaining_balance
      let newNetSalary = toNum(payroll.net_salary);
      const currentPaid = toNum(payroll.total_paid);

      if (typeLower === "addition") {
        newNetSalary = toNum(newNetSalary + adjAmount);
      } else {
        const potentialNet = toNum(newNetSalary - adjAmount);
        if (potentialNet < currentPaid) {
          throw new Error(
            `Cannot apply deduction of ₹${adjAmount}: employee has already been paid ₹${currentPaid}. Deductions cannot reduce net salary below already disbursed funds (potential net salary: ₹${potentialNet}). Record any excess deduction as an advance recovery for the subsequent payroll cycle.`
          );
        }
        newNetSalary = potentialNet;
      }

      const newRemainingBalance = toNum(Math.max(0, newNetSalary - currentPaid));
      const newPaymentStatus = newRemainingBalance === 0 ? "paid" : currentPaid > 0 ? "partially_paid" : "unpaid";

      const updateSql = `
        UPDATE staff_payroll
        SET net_salary = $2,
            remaining_balance = $3,
            payment_status = $4,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING *;
      `;
      const updatedPayrollRes = await client.query(updateSql, [
        pId,
        newNetSalary,
        newRemainingBalance,
        newPaymentStatus,
      ]);

      await client.query("COMMIT");
      return {
        adjustment: adjRes.rows[0],
        payroll: updatedPayrollRes.rows[0],
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Directory listing with search, filtering, and pagination.
   */
  async getAll({ month, year, department, status, paymentStatus, search, sort = "newest", page, limit } = {}) {
    let baseSql = `
      FROM staff_payroll p
      JOIN staff s ON p.staff_id = s.id
      LEFT JOIN users u_gen ON p.generated_by = u_gen.id
      LEFT JOIN users u_app ON p.approved_by = u_app.id
      WHERE 1=1
    `;
    const params = [];

    if (month) {
      params.push(parseInt(month, 10));
      baseSql += ` AND p.payroll_month = $${params.length}`;
    }

    if (year) {
      params.push(parseInt(year, 10));
      baseSql += ` AND p.payroll_year = $${params.length}`;
    }

    if (department && department !== "all") {
      params.push(department.trim());
      baseSql += ` AND s.department = $${params.length}`;
    }

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      baseSql += ` AND p.status = $${params.length}`;
    }

    if (paymentStatus && paymentStatus !== "all") {
      params.push(paymentStatus.toLowerCase().trim());
      baseSql += ` AND p.payment_status = $${params.length}`;
    }

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      params.push(q);
      baseSql += ` AND (
        s.full_name ILIKE $${params.length} OR
        s.employee_id ILIKE $${params.length} OR
        p.payslip_number ILIKE $${params.length} OR
        s.department ILIKE $${params.length}
      )`;
    }

    // Count query
    const countSql = `SELECT COUNT(*)::int AS total ${baseSql}`;
    const countRes = await query(countSql, params);
    const totalCount = countRes.rows[0]?.total || 0;

    // Sorting
    let orderClause = " ORDER BY p.payroll_year DESC, p.payroll_month DESC, s.department ASC, s.full_name ASC";
    if (sort === "salary_desc") {
      orderClause = " ORDER BY p.net_salary DESC";
    } else if (sort === "salary_asc") {
      orderClause = " ORDER BY p.net_salary ASC";
    }

    let selectSql = `
      SELECT p.*,
             s.employee_id,
             s.full_name,
             s.email,
             s.phone,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             u_gen.full_name AS generated_by_name,
             u_app.full_name AS approved_by_name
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
   * Get single payroll record by ID with payments and adjustments.
   */
  async getById(id) {
    const pId = parseInt(id, 10);
    const sql = `
      SELECT p.*,
             s.employee_id,
             s.full_name,
             s.email,
             s.phone,
             s.department,
             COALESCE(s.designation, s.position) AS designation,
             s.shift,
             s.hire_date,
             u_gen.full_name AS generated_by_name,
             u_app.full_name AS approved_by_name
      FROM staff_payroll p
      JOIN staff s ON p.staff_id = s.id
      LEFT JOIN users u_gen ON p.generated_by = u_gen.id
      LEFT JOIN users u_app ON p.approved_by = u_app.id
      WHERE p.id = $1;
    `;
    const res = await query(sql, [pId]);
    const payroll = res.rows[0];
    if (!payroll) return null;

    // Fetch payments
    const paymentsRes = await query(
      `SELECT pay.*, u.full_name AS paid_by_name
       FROM payroll_payments pay
       LEFT JOIN users u ON pay.paid_by = u.id
       WHERE pay.payroll_id = $1
       ORDER BY pay.payment_date DESC, pay.id DESC;`,
      [pId]
    );

    // Fetch adjustments
    const adjRes = await query(
      `SELECT adj.*, u.full_name AS authorized_by_name
       FROM payroll_adjustments adj
       LEFT JOIN users u ON adj.authorized_by = u.id
       WHERE adj.payroll_id = $1
       ORDER BY adj.created_at DESC;`,
      [pId]
    );

    payroll.payments = paymentsRes.rows;
    payroll.adjustments = adjRes.rows;
    return payroll;
  },

  /**
   * Get employee salary history across all months.
   */
  async getEmployeeSalaryHistory(staffId) {
    const sId = parseInt(staffId, 10);
    const staffRes = await query(
      `SELECT id, employee_id, full_name, department, COALESCE(designation, position) as designation, shift, salary, hire_date
       FROM staff WHERE id = $1;`,
      [sId]
    );
    const staff = staffRes.rows[0];
    if (!staff) {
      throw new Error(`Staff member with ID ${staffId} not found.`);
    }

    const historyRes = await query(
      `SELECT p.*,
              COUNT(pay.id)::int AS payments_count
       FROM staff_payroll p
       LEFT JOIN payroll_payments pay ON p.id = pay.payroll_id
       WHERE p.staff_id = $1
       GROUP BY p.id
       ORDER BY p.payroll_year DESC, p.payroll_month DESC;`,
      [sId]
    );

    // Lifetime summary
    const summarySql = `
      SELECT 
        COUNT(*)::int AS total_slips,
        COALESCE(SUM(net_salary), 0)::numeric AS lifetime_earned,
        COALESCE(SUM(total_paid), 0)::numeric AS lifetime_paid,
        COALESCE(SUM(remaining_balance), 0)::numeric AS current_outstanding
      FROM staff_payroll
      WHERE staff_id = $1;
    `;
    const summaryRes = await query(summarySql, [sId]);
    const summary = summaryRes.rows[0] || {};

    return {
      staff,
      summary: {
        totalSlips: parseInt(summary.total_slips, 10) || 0,
        lifetimeEarned: toNum(summary.lifetime_earned),
        lifetimePaid: toNum(summary.lifetime_paid),
        currentOutstanding: toNum(summary.current_outstanding),
      },
      history: historyRes.rows,
    };
  },

  /**
   * Get official printable salary slip folio with hotel details,
   * earnings/deductions breakdown, and payment status.
   */
  async getSalarySlip(id) {
    const payroll = await this.getById(id);
    if (!payroll) return null;

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[payroll.payroll_month - 1] || "Month";

    return {
      hotel: {
        name: "GITA DEVI HOTEL",
        tagline: "Luxury Stay & Hospitality",
        address: "Station Road, Near City Center, Bihar, India",
        contact: "+91 98765 43210 | support@gitadevihotel.com",
        gstin: "10ABCDE1234F1Z5",
      },
      payrollId: payroll.id,
      payslipNumber: payroll.payslip_number,
      payrollMonth: payroll.payroll_month,
      payrollYear: payroll.payroll_year,
      monthName,
      status: payroll.status,
      paymentStatus: payroll.payment_status,
      approvedAt: payroll.approved_at,
      approvedByName: payroll.approved_by_name || "Hotel Administrator",
      generatedByName: payroll.generated_by_name || "Payroll Management System",
      employee: {
        id: payroll.staff_id,
        employeeId: payroll.employee_id,
        fullName: payroll.full_name,
        department: payroll.department,
        designation: payroll.designation,
        shift: payroll.shift,
        phone: payroll.phone,
        email: payroll.email,
        hireDate: payroll.hire_date,
      },
      attendance: {
        totalMonthDays: payroll.total_month_days,
        payableDays: parseFloat(payroll.payable_days),
        presentDays: parseFloat(payroll.present_days),
        absentDays: parseFloat(payroll.absent_days),
        halfDays: parseFloat(payroll.half_days),
        paidLeaveDays: parseFloat(payroll.paid_leave_days),
        unpaidLeaveDays: parseFloat(payroll.unpaid_leave_days),
        overtimeHours: parseFloat(payroll.overtime_hours),
      },
      earnings: {
        basicSalary: toNum(payroll.basic_salary),
        allowances: toNum(payroll.allowances),
        bonus: toNum(payroll.bonus),
        overtimePay: toNum(payroll.overtime_pay),
        incentives: toNum(payroll.incentives),
        grossSalary: toNum(payroll.gross_salary),
      },
      deductions: {
        absenceDeduction: toNum(payroll.absence_deduction),
        taxDeduction: toNum(payroll.tax_deduction),
        otherDeductions: toNum(payroll.other_deductions),
        advanceDeduction: toNum(payroll.advance_deduction),
        totalDeductions: toNum(payroll.total_deductions),
      },
      netPayable: toNum(payroll.net_salary),
      paymentSummary: {
        totalPaid: toNum(payroll.total_paid),
        remainingBalance: toNum(payroll.remaining_balance),
        payments: payroll.payments || [],
      },
      adjustments: payroll.adjustments || [],
      notes: payroll.notes,
    };
  },

  /**
   * Delete a draft payroll record.
   * Finalized (approved, paid, partially_paid) records cannot be deleted.
   */
  async deletePayroll(id) {
    const pId = parseInt(id, 10);
    const existingRes = await query("SELECT * FROM staff_payroll WHERE id = $1;", [pId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new Error(`Payroll record #${id} not found.`);
    }

    if (existing.status !== "draft") {
      throw new Error(
        `Cannot delete payroll #${id}: record is currently '${existing.status}'. Only 'draft' payroll records can be deleted. Use authorized adjustments for approved payroll.`
      );
    }

    const delRes = await query("DELETE FROM staff_payroll WHERE id = $1 RETURNING *;", [pId]);
    return delRes.rows[0];
  },
};

Payroll.calculateSalaryComponents = calculateSalaryComponents;
Payroll.getDaysInMonth = getDaysInMonth;

module.exports = Payroll;
