const Settings = require("../models/settingsModel");
const { sendSuccess, sendError } = require("../utils/response");

const getSettings = async (req, res, next) => {
  try {
    const data = await Settings.getSettings();
    return sendSuccess(res, data, "Hotel settings retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const updated = await Settings.updateSettings(req.body, req.user ? req.user.id : null);
    return sendSuccess(res, updated, "Hotel settings updated successfully.");
  } catch (err) {
    if (
      err.message.includes("required") ||
      err.message.includes("must be between") ||
      err.message.includes("negative")
    ) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
