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
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");

// All staff endpoints require JWT authentication
router.use(authenticateJWT);

// Specific collection & reporting endpoints (defined first to prevent collision with :id)
router.get("/stats", getStaffStats);

// General listing and creation
router.get("/", getStaff);
router.post("/", authorizeRoles("admin", "manager"), createStaff);

// Single staff operations
router.get("/:id", getStaffById);
router.put("/:id", authorizeRoles("admin", "manager"), updateStaff);
router.patch("/:id/status", authorizeRoles("admin", "manager"), toggleStaffStatus);
router.delete("/:id", authorizeRoles("admin"), deleteStaff);

module.exports = router;
