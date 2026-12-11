const express = require("express");
const router = express.Router();
const {
  getRegisterStats,
  getRegisterEntries,
  getRegisterEntryById,
  createRegisterEntry,
  updateRegisterEntry,
  deleteRegisterEntry,
} = require("../controllers/digitalRegisterController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("digital_registers"));

router.get("/stats", requirePermission("digital_registers", "VIEW"), getRegisterStats);
router.get("/", requirePermission("digital_registers", "VIEW"), getRegisterEntries);
router.post("/", requirePermission("digital_registers", "CREATE"), createRegisterEntry);
router.get("/:id", requirePermission("digital_registers", "VIEW"), getRegisterEntryById);
router.put("/:id", requirePermission("digital_registers", "EDIT"), updateRegisterEntry);
router.delete("/:id", requirePermission("digital_registers", "DELETE"), deleteRegisterEntry);

module.exports = router;
