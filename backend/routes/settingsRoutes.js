const express = require("express");
const router = express.Router();
const { getSettings, updateSettings } = require("../controllers/settingsController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(authenticateJWT);
router.use(auditModuleChanges("system_settings"));

router.get("/", requirePermission("system_settings", "VIEW"), getSettings);
router.put("/", requirePermission("system_settings", "EDIT"), updateSettings);

module.exports = router;
