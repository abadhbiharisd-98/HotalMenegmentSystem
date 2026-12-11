const express = require("express");
const router = express.Router();
const {
  getStaff,
  getStaffStats,
  getStaffById,
  createStaff,
  updateStaff,
  toggleStaffStatus,
  deleteStaff,
} = require("../controllers/staffController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All staff endpoints require JWT authentication
router.use(authenticateJWT);
router.use(auditModuleChanges("staff"));

// Specific collection & reporting endpoints (defined first to prevent collision with :id)
router.get("/stats", requirePermission("staff", "VIEW"), getStaffStats);

// General listing and creation
router.get("/", requirePermission("staff", "VIEW"), getStaff);
router.post("/", requirePermission("staff", "CREATE"), createStaff);

// Single staff operations
router.get("/:id", requirePermission("staff", "VIEW"), getStaffById);
router.put("/:id", requirePermission("staff", "EDIT"), updateStaff);
router.patch("/:id/status", requirePermission("staff", "EDIT"), toggleStaffStatus);
router.delete("/:id", requirePermission("staff", "DELETE"), deleteStaff);

module.exports = router;
