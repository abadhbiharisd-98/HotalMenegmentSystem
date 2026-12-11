const express = require("express");
const router = express.Router();
const {
  createPayment,
  processRefund,
  getAllPayments,
  getPaymentStats,
  getPendingReservations,
  getPaymentById,
  getPaymentsByReservation,
} = require("../controllers/paymentController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All payment endpoints require authentication
router.use(authenticateJWT);
router.use(auditModuleChanges("payments"));

// Specific collection & query endpoints (defined first to prevent collision with :id)
router.get("/stats", requirePermission("payments", "VIEW"), getPaymentStats);
router.get("/pending-reservations", requirePermission("payments", "VIEW"), getPendingReservations);
router.get("/reservation/:reservationId", requirePermission("payments", "VIEW"), getPaymentsByReservation);

// General listing and creation
router.get("/", requirePermission("payments", "VIEW"), getAllPayments);
router.post("/", requirePermission("payments", "CREATE"), createPayment);

// Single payment operations
router.get("/:id", requirePermission("payments", "VIEW"), getPaymentById);
router.post("/:id/refund", requirePermission("payments", "APPROVE"), processRefund);

module.exports = router;
