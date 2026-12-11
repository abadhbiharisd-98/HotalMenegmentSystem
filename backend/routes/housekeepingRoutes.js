const express = require("express");
const router = express.Router();
const {
  getHousekeepingStats,
  getHousekeepingTasks,
  getHousekeepingTaskById,
  createHousekeepingTask,
  updateHousekeepingTask,
  deleteHousekeepingTask,
} = require("../controllers/housekeepingController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("housekeeping"));

router.get("/stats", requirePermission("housekeeping", "VIEW"), getHousekeepingStats);
router.get("/", requirePermission("housekeeping", "VIEW"), getHousekeepingTasks);
router.post("/", requirePermission("housekeeping", "CREATE"), createHousekeepingTask);
router.get("/:id", requirePermission("housekeeping", "VIEW"), getHousekeepingTaskById);
router.put("/:id", requirePermission("housekeeping", "EDIT"), updateHousekeepingTask);
router.delete("/:id", requirePermission("housekeeping", "DELETE"), deleteHousekeepingTask);

module.exports = router;
