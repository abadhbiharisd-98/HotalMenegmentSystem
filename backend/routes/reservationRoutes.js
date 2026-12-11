const express = require("express");
const router = express.Router();
const {
  getAllReservations,
  getReservationById,
  getAvailableRooms,
  createReservation,
  updateReservation,
  updateStatus,
  deleteReservation,
} = require("../controllers/reservationController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("reservations"));

// Specific routes first
router.get("/available-rooms", requirePermission("reservations", "VIEW"), getAvailableRooms);

// General reservation collection
router.get("/", requirePermission("reservations", "VIEW"), getAllReservations);
router.post("/", requirePermission("reservations", "CREATE"), createReservation);

// Specific reservation by ID
router.get("/:id", requirePermission("reservations", "VIEW"), getReservationById);
router.put("/:id", requirePermission("reservations", "EDIT"), updateReservation);
router.patch("/:id/status", requirePermission("reservations", "EDIT"), updateStatus);
router.delete("/:id", requirePermission("reservations", "DELETE"), deleteReservation);

module.exports = router;
