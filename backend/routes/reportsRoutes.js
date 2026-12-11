const express = require("express");
const router = express.Router();
const { getReportsOverview, getBookingReports } = require("../controllers/reportsController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/overview", requirePermission("reports", "VIEW"), getReportsOverview);
router.get("/bookings", requirePermission("reports", "VIEW"), getBookingReports);

module.exports = router;
