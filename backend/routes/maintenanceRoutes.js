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
const { authenticateJWT } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/stats", getMaintenanceStats);
router.get("/", getMaintenanceRequests);
router.post("/", createMaintenanceRequest);
router.get("/:id", getMaintenanceRequestById);
router.put("/:id", updateMaintenanceRequest);
router.delete("/:id", deleteMaintenanceRequest);

module.exports = router;
