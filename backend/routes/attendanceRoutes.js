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
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All attendance routes require valid JWT authentication
router.use(authenticateJWT);
router.use(auditModuleChanges("attendance"));

// Specific named collection endpoints (defined before :id to prevent collision)
router.get("/stats", requirePermission("attendance", "VIEW"), getAttendanceStats);
router.get("/daily", requirePermission("attendance", "VIEW"), getDailyAttendanceSheet);
router.get("/reports", requirePermission("attendance", "VIEW"), getAttendanceReports);
router.get("/staff/:staffId", requirePermission("attendance", "VIEW"), getEmployeeAttendanceHistory);

// General listing and creation
router.get("/", requirePermission("attendance", "VIEW"), getAttendanceDirectory);
router.post("/", requirePermission("attendance", "CREATE"), createAttendance);
router.post("/batch", requirePermission("attendance", "CREATE"), batchMarkAttendance);

// Single record operations
router.get("/:id", requirePermission("attendance", "VIEW"), getAttendanceById);
router.put("/:id", requirePermission("attendance", "EDIT"), updateAttendance);
router.delete("/:id", requirePermission("attendance", "DELETE"), deleteAttendance);

module.exports = router;
