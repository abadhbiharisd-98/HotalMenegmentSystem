const DigitalRegister = require("../models/digitalRegisterModel");
const { sendSuccess, sendError } = require("../utils/response");

const getRegisterStats = async (req, res, next) => {
  try {
    const stats = await DigitalRegister.getStats();
    return sendSuccess(res, stats, "Digital register stats retrieved.");
  } catch (err) {
    next(err);
  }
};

const getRegisterEntries = async (req, res, next) => {
  try {
    const data = await DigitalRegister.getAll({
      search: req.query.search,
      registerType: req.query.registerType || req.query.register_type,
      status: req.query.status,
      startDate: req.query.startDate || req.query.start_date,
      endDate: req.query.endDate || req.query.end_date,
      limit: req.query.limit,
    });
    return sendSuccess(res, data, "Digital register entries retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getRegisterEntryById = async (req, res, next) => {
  try {
    const entry = await DigitalRegister.getById(req.params.id);
    if (!entry) return sendError(res, "Register entry not found.", 404);
    return sendSuccess(res, entry, "Register entry retrieved.");
  } catch (err) {
    next(err);
  }
};

const createRegisterEntry = async (req, res, next) => {
  try {
    const entry = await DigitalRegister.create(req.body, req.user ? req.user.id : null);
    return sendSuccess(res, entry, "Digital register entry recorded.", 201);
  } catch (err) {
    if (err.message.includes("required") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateRegisterEntry = async (req, res, next) => {
  try {
    const updated = await DigitalRegister.update(req.params.id, req.body);
    return sendSuccess(res, updated, "Digital register entry updated.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("required") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const deleteRegisterEntry = async (req, res, next) => {
  try {
    const deleted = await DigitalRegister.delete(req.params.id);
    return sendSuccess(res, deleted, "Digital register entry deleted.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    next(err);
  }
};

module.exports = {
  getRegisterStats,
  getRegisterEntries,
  getRegisterEntryById,
  createRegisterEntry,
  updateRegisterEntry,
  deleteRegisterEntry,
};
