const Payroll = require("../models/payrollModel");
const { sendSuccess, sendError } = require("../utils/response");

/**
 * Get payroll dashboard stats (Total monthly payroll, total paid, pending, employees).
 */
const getPayrollStats = async (req, res, next) => {
  try {
    const { month, year } = req.query;
    const stats = await Payroll.getStats({ month, year });
    return sendSuccess(res, stats, "Payroll dashboard statistics retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get preview calculations based on live attendance records before generating payroll.
 */
const getPayrollPreview = async (req, res, next) => {
  try {
    const {
      month,
      year,
      department,
      staffId,
      allowances,
      bonus,
      incentives,
      taxDeduction,
      otherDeductions,
      advanceDeduction,
    } = req.query;
    const preview = await Payroll.getPreview({
      month,
      year,
      department,
      staffId,
      allowances,
      bonus,
      incentives,
      taxDeduction,
      otherDeductions,
      advanceDeduction,
    });
    return sendSuccess(res, preview, "Payroll preview calculated successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Generate monthly payroll records for selected or all active staff.
 */
const generatePayroll = async (req, res, next) => {
  try {
    const { month, year, records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return sendError(res, "Employee records array is required for payroll generation.", 400);
    }

    const generated = await Payroll.generatePayroll({
      month,
      year,
      records,
      recordedBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, generated, `Generated payroll for ${generated.length} employee(s).`, 201);
  } catch (err) {
    if (err.message.includes("already") || err.message.includes("cannot be overwritten")) {
      return sendError(res, err.message, 409);
    }
    if (err.message.includes("required") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Approve a single draft payroll record.
 */
const approvePayroll = async (req, res, next) => {
  try {
    const { id } = req.params;
    const approved = await Payroll.approvePayroll(id, req.user ? req.user.id : null);
    return sendSuccess(res, approved, "Payroll approved successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("already in")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Batch approve all draft payrolls for a specific month and year.
 */
const batchApprovePayroll = async (req, res, next) => {
  try {
    const { month, year } = req.body;
    if (!month || !year) {
      return sendError(res, "Month and year are required for batch approval.", 400);
    }

    const approvedList = await Payroll.batchApprove({
      month: parseInt(month, 10),
      year: parseInt(year, 10),
      userId: req.user ? req.user.id : null,
    });

    return sendSuccess(res, approvedList, `Approved ${approvedList.length} draft payroll record(s).`);
  } catch (err) {
    next(err);
  }
};

/**
 * Record a salary payment (Cash, UPI, Bank Transfer, Cheque) against an approved payroll.
 */
const recordSalaryPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, paymentMethod, transactionReference, remarks } = req.body;

    const result = await Payroll.recordPayment({
      payrollId: id,
      amount,
      paymentMethod,
      transactionReference,
      remarks,
      paidBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, result, "Salary payment recorded successfully.", 201);
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (
      err.message.includes("greater than zero") ||
      err.message.includes("exceeds remaining") ||
      err.message.includes("draft") ||
      err.message.includes("Invalid payment method")
    ) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Add an authorized adjustment to an approved payroll record.
 */
const addPayrollAdjustment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { adjustmentType, amount, reason } = req.body;

    const result = await Payroll.addAdjustment({
      payrollId: id,
      adjustmentType,
      amount,
      reason,
      authorizedBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, result, "Payroll adjustment recorded successfully.", 201);
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("must be") || err.message.includes("mandatory")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Get paginated payroll directory with search & filters.
 */
const getPayrollDirectory = async (req, res, next) => {
  try {
    const { month, year, department, status, paymentStatus, search, sort, page, limit } = req.query;
    const result = await Payroll.getAll({
      month,
      year,
      department,
      status,
      paymentStatus,
      search,
      sort,
      page,
      limit,
    });
    return sendSuccess(res, result, "Payroll directory retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get single payroll record details with joined payments and adjustments.
 */
const getPayrollById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const record = await Payroll.getById(id);
    if (!record) {
      return sendError(res, `Payroll record #${id} not found.`, 404);
    }
    return sendSuccess(res, record, "Payroll record retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get employee salary history and lifetime compensation metrics.
 */
const getEmployeeSalaryHistory = async (req, res, next) => {
  try {
    const { staffId } = req.params;
    const history = await Payroll.getEmployeeSalaryHistory(staffId);
    return sendSuccess(res, history, "Employee salary history retrieved successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Get official printable salary slip folio with hotel details & signature section.
 */
const getSalarySlip = async (req, res, next) => {
  try {
    const { id } = req.params;
    const slip = await Payroll.getSalarySlip(id);
    if (!slip) {
      return sendError(res, `Salary slip for payroll #${id} not found.`, 404);
    }
    return sendSuccess(res, slip, "Salary slip generated successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Delete a draft payroll record.
 */
const deletePayroll = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await Payroll.deletePayroll(id);
    return sendSuccess(res, deleted, "Draft payroll record deleted successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("Cannot delete") || err.message.includes("Only 'draft'")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

module.exports = {
  getPayrollStats,
  getPayrollPreview,
  generatePayroll,
  approvePayroll,
  batchApprovePayroll,
  recordSalaryPayment,
  addPayrollAdjustment,
  getPayrollDirectory,
  getPayrollById,
  getEmployeeSalaryHistory,
  getSalarySlip,
  deletePayroll,
};
