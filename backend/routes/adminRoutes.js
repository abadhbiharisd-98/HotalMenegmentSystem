const express = require("express");
const router = express.Router();
const {
  listUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  resetPassword,
  listRoles,
  listPermissions,
  updateRolePermissions,
  listActivityLogs,
  getSecuritySettings,
  updateSecuritySettings,
} = require("../controllers/adminController");
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");

// Strictly restricted to SUPER_ADMIN only
router.use(authenticateJWT);
router.use(authorizeRoles("SUPER_ADMIN"));

// Admin & User Accounts
router.get("/users", listUsers);
router.post("/users", createUser);
router.put("/users/:id", updateUser);
router.patch("/users/:id/status", toggleUserStatus);
router.post("/users/:id/reset-password", resetPassword);

// Roles & Permissions Matrix
router.get("/roles", listRoles);
router.get("/permissions", listPermissions);
router.put("/roles/:id/permissions", updateRolePermissions);

// Activity Audit Logs
router.get("/activity-logs", listActivityLogs);

// Security Policies
router.get("/security-settings", getSecuritySettings);
router.put("/security-settings", updateSecuritySettings);

module.exports = router;

