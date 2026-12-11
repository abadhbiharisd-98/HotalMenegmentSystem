const express = require("express");
const router = express.Router();
const { getReportsOverview, getBookingReports } = require("../controllers/reportsController");
const { authenticateJWT } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/overview", getReportsOverview);
router.get("/bookings", getBookingReports);

module.exports = router;
