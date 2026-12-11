const express = require("express");
const router = express.Router();
const {
  getAllGuests,
  getGuestById,
  getGuestHistory,
  createGuest,
  updateGuest,
  deleteGuest,
} = require("../controllers/guestController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("guests"));

router.get("/", requirePermission("guests", "VIEW"), getAllGuests);
router.get("/:id", requirePermission("guests", "VIEW"), getGuestById);
router.get("/:id/history", requirePermission("guests", "VIEW"), getGuestHistory);
router.post("/", requirePermission("guests", "CREATE"), createGuest);
router.put("/:id", requirePermission("guests", "EDIT"), updateGuest);
router.delete("/:id", requirePermission("guests", "DELETE"), deleteGuest);

module.exports = router;
