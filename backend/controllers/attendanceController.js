const Attendance = require("../models/attendanceModel");
const { sendSuccess, sendError } = require("../utils/response");

/**
 * Get attendance dashboard stats for a specific date (defaults to today).
 */
const getAttendanceStats = async (req, res, next) => {
  try {
    const { date } = req.query;
    const stats = await Attendance.getStats(date);
    return sendSuccess(res, stats, "Attendance statistics retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get daily roster for marking attendance across all active employees.
 */
const getDailyAttendanceSheet = async (req, res, next) => {
  try {
    const { date, department, search } = req.query;
    const roster = await Attendance.getDailySheet(date, { department, search });
    return sendSuccess(res, roster, "Daily attendance roster retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get attendance directory listing with search, filters, and pagination.
 */
const getAttendanceDirectory = async (req, res, next) => {
  try {
    const { search, department, status, startDate, endDate, sort, page, limit } = req.query;
    const result = await Attendance.getAll({
      search,
      department,
      status,
      startDate,
      endDate,
      sort,
      page,
      limit,
    });
    return sendSuccess(res, result, "Attendance directory retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get single attendance record by ID.
 */
const getAttendanceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const record = await Attendance.getById(id);
    if (!record) {
      return sendError(res, `Attendance record #${id} not found.`, 404);
    }
    return sendSuccess(res, record, "Attendance record retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get employee attendance history and monthly analytics.
 */
const getEmployeeAttendanceHistory = async (req, res, next) => {
  try {
    const { staffId } = req.params;
    const { month, year } = req.query;
    const history = await Attendance.getEmployeeAttendance(staffId, { month, year });
    return sendSuccess(res, history, "Employee attendance history retrieved successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Record single employee attendance.
 */
const createAttendance = async (req, res, next) => {
  try {
    const staffId = req.body.staffId !== undefined ? req.body.staffId : req.body.staff_id;
    const attendanceDate = req.body.attendanceDate !== undefined ? req.body.attendanceDate : req.body.attendance_date;
    const status = req.body.status;
    const checkInTime = req.body.checkInTime !== undefined ? req.body.checkInTime : req.body.check_in_time;
    const checkOutTime = req.body.checkOutTime !== undefined ? req.body.checkOutTime : req.body.check_out_time;
    const remarks = req.body.remarks;

    if (!staffId) {
      return sendError(res, "Staff ID is required.", 400);
    }
    if (!status) {
      return sendError(res, "Attendance status is required.", 400);
    }

    const newRecord = await Attendance.create({
      staffId,
      attendanceDate,
      status,
      checkInTime,
      checkOutTime,
      remarks,
      recordedBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, newRecord, "Attendance recorded successfully.", 201);
  } catch (err) {
    if (err.message.includes("already exists") || err.message.includes("prohibited")) {
      return sendError(res, err.message, 409);
    }
    if (
      err.message.includes("Invalid attendance status") ||
      err.message.includes("after check-in") ||
      err.message.includes("Valid staff ID") ||
      err.message.includes("future")
    ) {
      return sendError(res, err.message, 400);
    }
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Batch mark attendance for multiple employees on a given date.
 */
const batchMarkAttendance = async (req, res, next) => {
  try {
    const date = req.body.date || req.body.attendanceDate || req.body.attendance_date;
    const records = req.body.records;
    if (!Array.isArray(records) || records.length === 0) {
      return sendError(res, "Records array is required for batch attendance marking.", 400);
    }

    const saved = await Attendance.batchMark({
      date,
      records,
      recordedBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, saved, `Successfully saved attendance for ${saved.length} employee(s).`);
  } catch (err) {
    if (err.message.includes("after checkin") || err.message.includes("after check-in") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Update an existing attendance record with audit trail.
 */
const updateAttendance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body.status;
    const checkInTime = req.body.checkInTime !== undefined ? req.body.checkInTime : req.body.check_in_time;
    const checkOutTime = req.body.checkOutTime !== undefined ? req.body.checkOutTime : req.body.check_out_time;
    const remarks = req.body.remarks;

    const updated = await Attendance.update(id, {
      status,
      checkInTime,
      checkOutTime,
      remarks,
      updatedBy: req.user ? req.user.id : null,
    });

    return sendSuccess(res, updated, "Attendance record updated successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("after check-in") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Safely delete an attendance record.
 */
const deleteAttendance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await Attendance.delete(id);
    return sendSuccess(res, deleted, "Attendance record deleted successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Generate attendance report (Daily, Monthly, Departmental).
 */
const getAttendanceReports = async (req, res, next) => {
  try {
    const { type, date, month, year, department } = req.query;
    const reports = await Attendance.getReports({
      type,
      date,
      month,
      year,
      department,
    });
    return sendSuccess(res, reports, "Attendance reports generated successfully.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAttendanceStats,
  getDailyAttendanceSheet,
  getAttendanceDirectory,
  getAttendanceById,
  getEmployeeAttendanceHistory,
  createAttendance,
  batchMarkAttendance,
  updateAttendance,
  deleteAttendance,
  getAttendanceReports,
};
