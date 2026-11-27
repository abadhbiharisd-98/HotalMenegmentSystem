const Staff = require("../models/staffModel");
const { sendSuccess, sendError } = require("../utils/response");

/**
 * Get all staff members with search, department/status filters, sorting, and pagination.
 */
const getStaff = async (req, res, next) => {
  try {
    const { search, department, status, sort, page, limit } = req.query;
    const result = await Staff.getAll({
      search,
      department,
      status,
      sort,
      page,
      limit,
    });
    return sendSuccess(res, result, "Staff members retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get staff dashboard metrics and aggregations.
 */
const getStaffStats = async (req, res, next) => {
  try {
    const stats = await Staff.getStats();
    return sendSuccess(res, stats, "Staff statistics retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Get single staff member profile by ID.
 */
const getStaffById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const staff = await Staff.getById(id);
    if (!staff) {
      return sendError(res, `Staff member with ID ${id} not found.`, 404);
    }
    return sendSuccess(res, staff, "Staff profile retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Register a new staff member.
 */
const createStaff = async (req, res, next) => {
  try {
    const {
      fullName,
      employeeId,
      email,
      phone,
      address,
      gender,
      dateOfBirth,
      hireDate,
      department,
      designation,
      position,
      employmentType,
      salary,
      status,
      shift,
      emergencyContact,
      userId,
    } = req.body;

    // Field Validations
    if (!fullName || !fullName.trim()) {
      return sendError(res, "Full Name is required.", 400);
    }
    if (!department || !department.trim()) {
      return sendError(res, "Department is required.", 400);
    }
    if ((!designation || !designation.trim()) && (!position || !position.trim())) {
      return sendError(res, "Designation / Position is required.", 400);
    }

    if (salary !== undefined && salary !== null && salary !== "") {
      const numSalary = parseFloat(salary);
      if (isNaN(numSalary) || numSalary < 0) {
        return sendError(res, "Monthly basic salary must be a valid number (>= 0).", 400);
      }
    }

    // Duplicate Employee ID check
    if (employeeId && employeeId.trim()) {
      const existingEmp = await Staff.getByEmployeeId(employeeId.trim());
      if (existingEmp) {
        return sendError(
          res,
          `Employee ID "${employeeId.trim().toUpperCase()}" already exists. Please choose a unique Employee ID.`,
          409
        );
      }
    }

    // Duplicate Email check
    if (email && email.trim()) {
      const existingEmail = await Staff.getByEmail(email.trim());
      if (existingEmail) {
        return sendError(
          res,
          `Email address "${email.trim()}" is already registered to another staff member.`,
          409
        );
      }
    }

    const newStaff = await Staff.create({
      fullName,
      employeeId,
      email,
      phone,
      address,
      gender,
      dateOfBirth,
      hireDate,
      department,
      designation: designation || position,
      position: position || designation,
      employmentType,
      salary,
      status,
      shift,
      emergencyContact,
      userId,
    });

    return sendSuccess(res, newStaff, "Staff member registered successfully.", 201);
  } catch (err) {
    if (err.message.includes("already exists") || err.message.includes("already registered")) {
      return sendError(res, err.message, 409);
    }
    next(err);
  }
};

/**
 * Update staff details.
 */
const updateStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await Staff.getById(id);
    if (!existing) {
      return sendError(res, `Staff member with ID ${id} not found.`, 404);
    }

    const {
      fullName,
      employeeId,
      email,
      phone,
      address,
      gender,
      dateOfBirth,
      hireDate,
      department,
      designation,
      position,
      employmentType,
      salary,
      status,
      shift,
      emergencyContact,
    } = req.body;

    if (salary !== undefined && salary !== null && salary !== "") {
      const numSalary = parseFloat(salary);
      if (isNaN(numSalary) || numSalary < 0) {
        return sendError(res, "Monthly basic salary must be a valid number (>= 0).", 400);
      }
    }

    const updated = await Staff.update(id, {
      fullName,
      employeeId,
      email,
      phone,
      address,
      gender,
      dateOfBirth,
      hireDate,
      department,
      designation: designation || position,
      position: position || designation,
      employmentType,
      salary,
      status,
      shift,
      emergencyContact,
    });

    return sendSuccess(res, updated, "Staff details updated successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("already assigned") || err.message.includes("already registered")) {
      return sendError(res, err.message, 409);
    }
    next(err);
  }
};

/**
 * Toggle staff active/inactive status.
 */
const toggleStaffStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await Staff.getById(id);
    if (!existing) {
      return sendError(res, `Staff member with ID ${id} not found.`, 404);
    }

    const updated = await Staff.toggleStatus(id);
    return sendSuccess(
      res,
      updated,
      `Staff status toggled to "${updated.status.toUpperCase()}" successfully.`
    );
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Safely delete a staff record.
 */
const deleteStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await Staff.getById(id);
    if (!existing) {
      return sendError(res, `Staff member with ID ${id} not found.`, 404);
    }

    const deleted = await Staff.delete(id);
    return sendSuccess(res, deleted, "Staff record deleted successfully.");
  } catch (err) {
    if (err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("Cannot delete")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

module.exports = {
  getStaff,
  getStaffStats,
  getStaffById,
  createStaff,
  updateStaff,
  toggleStaffStatus,
  deleteStaff,
};
