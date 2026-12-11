const express = require("express");
const router = express.Router();
const {
  getMaintenanceStats,
  getMaintenanceRequests,
  getMaintenanceRequestById,
  createMaintenanceRequest,
  updateMaintenanceRequest,
  deleteMaintenanceRequest,
} = require("../controllers/maintenanceController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("maintenance"));

router.get("/stats", requirePermission("maintenance", "VIEW"), getMaintenanceStats);
router.get("/", requirePermission("maintenance", "VIEW"), getMaintenanceRequests);
router.post("/", requirePermission("maintenance", "CREATE"), createMaintenanceRequest);
router.get("/:id", requirePermission("maintenance", "VIEW"), getMaintenanceRequestById);
router.put("/:id", requirePermission("maintenance", "EDIT"), updateMaintenanceRequest);
router.delete("/:id", requirePermission("maintenance", "DELETE"), deleteMaintenanceRequest);

module.exports = router;
