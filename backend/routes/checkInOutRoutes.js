const express = require("express");
const router = express.Router();
const {
  performCheckIn,
  performCheckOut,
  performWalkInCheckIn,
  getFolioSummary,
  getActiveStays,
  getEligibleReservations,
  getHistory,
  getSummaryMetrics,
  getCheckInStatus,
} = require("../controllers/checkInOutController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All check-in/out routes require valid authentication
router.use(authenticateJWT);
router.use(auditModuleChanges("check_in_out"));

// Specific collection & query endpoints (defined first to prevent collision with :reservationId)
router.get("/active", requirePermission("check_in_out", "VIEW"), getActiveStays);
router.get("/eligible", requirePermission("check_in_out", "VIEW"), getEligibleReservations);
router.get("/history", requirePermission("check_in_out", "VIEW"), getHistory);
router.get("/summary", requirePermission("check_in_out", "VIEW"), getSummaryMetrics);
router.get("/folio/:reservationId", requirePermission("check_in_out", "VIEW"), getFolioSummary);

// Transactional action endpoints
router.post("/check-in", requirePermission("check_in_out", "CREATE"), performCheckIn);
router.post("/walk-in", requirePermission("check_in_out", "CREATE"), performWalkInCheckIn);
router.post("/check-out", requirePermission("check_in_out", "EDIT"), performCheckOut);

// Single reservation check-in lookup
router.get("/:reservationId", requirePermission("check_in_out", "VIEW"), getCheckInStatus);

module.exports = router;
