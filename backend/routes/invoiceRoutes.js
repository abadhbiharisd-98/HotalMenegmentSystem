const express = require("express");
const router = express.Router();
const {
  generateInvoice,
  getAllInvoices,
  getInvoiceStats,
  getEligibleReservations,
  getInvoiceById,
  getInvoiceByReservation,
  updateInvoiceStatus,
} = require("../controllers/invoiceController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All invoice routes require valid authentication
router.use(authenticateJWT);
router.use(auditModuleChanges("billing"));

// Named query and action routes (defined before :id to prevent collision)
router.get("/stats", requirePermission("billing", "VIEW"), getInvoiceStats);
router.get("/eligible-reservations", requirePermission("billing", "VIEW"), getEligibleReservations);
router.get("/reservation/:reservationId", requirePermission("billing", "VIEW"), getInvoiceByReservation);
router.post("/generate", requirePermission("billing", "CREATE"), generateInvoice);

// General listing
router.get("/", requirePermission("billing", "VIEW"), getAllInvoices);

// Single invoice operations
router.get("/:id", requirePermission("billing", "VIEW"), getInvoiceById);
router.patch("/:id/status", requirePermission("billing", "EDIT"), updateInvoiceStatus);

module.exports = router;
