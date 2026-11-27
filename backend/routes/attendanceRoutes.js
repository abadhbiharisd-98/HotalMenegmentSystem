const express = require("express");
const router = express.Router();
const {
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
} = require("../controllers/attendanceController");
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");

// All attendance routes require valid JWT authentication
router.use(authenticateJWT);

// Specific named collection endpoints (defined before :id to prevent collision)
router.get("/stats", getAttendanceStats);
router.get("/daily", getDailyAttendanceSheet);
router.get("/reports", getAttendanceReports);
router.get("/staff/:staffId", getEmployeeAttendanceHistory);

// General listing and creation
router.get("/", getAttendanceDirectory);
router.post("/", authorizeRoles("admin", "manager"), createAttendance);
router.post("/batch", authorizeRoles("admin", "manager"), batchMarkAttendance);

// Single record operations
router.get("/:id", getAttendanceById);
router.put("/:id", authorizeRoles("admin", "manager"), updateAttendance);
router.delete("/:id", authorizeRoles("admin", "manager"), deleteAttendance);

module.exports = router;
