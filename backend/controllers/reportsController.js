const Reports = require("../models/reportsModel");
const { sendSuccess } = require("../utils/response");

const getReportsOverview = async (req, res, next) => {
  try {
    const startDate = req.query.startDate || req.query.start_date;
    const endDate = req.query.endDate || req.query.end_date;
    const data = await Reports.getOverview({ startDate, endDate });
    return sendSuccess(res, data, "Reports & analytics overview retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getBookingReports = async (req, res, next) => {
  try {
    const startDate = req.query.startDate || req.query.start_date;
    const endDate = req.query.endDate || req.query.end_date;
    const status = req.query.status;
    const data = await Reports.getBookingReport({ startDate, endDate, status });
    return sendSuccess(res, data, "Bookings report retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getReportsOverview,
  getBookingReports,
};
