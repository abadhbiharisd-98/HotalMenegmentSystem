const express = require("express");
const router = express.Router();
const { getSettings, updateSettings } = require("../controllers/settingsController");
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/", getSettings);
router.put("/", authorizeRoles("admin", "manager"), updateSettings);

module.exports = router;
