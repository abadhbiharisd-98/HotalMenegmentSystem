const Maintenance = require("../models/maintenanceModel");
const { sendSuccess, sendError } = require("../utils/response");

const getMaintenanceStats = async (req, res, next) => {
  try {
    const stats = await Maintenance.getStats();
    return sendSuccess(res, stats, "Maintenance stats retrieved.");
  } catch (err) {
    next(err);
  }
};

const getMaintenanceRequests = async (req, res, next) => {
  try {
    const data = await Maintenance.getAll({
      status: req.query.status,
      category: req.query.category,
      priority: req.query.priority,
      roomId: req.query.roomId || req.query.room_id,
      search: req.query.search,
    });
    return sendSuccess(res, data, "Maintenance requests retrieved.");
  } catch (err) {
    next(err);
  }
};

const getMaintenanceRequestById = async (req, res, next) => {
  try {
    const item = await Maintenance.getById(req.params.id);
    if (!item) return sendError(res, "Maintenance request not found.", 404);
    return sendSuccess(res, item, "Maintenance request retrieved.");
  } catch (err) {
    next(err);
  }
};

const createMaintenanceRequest = async (req, res, next) => {
  try {
    const item = await Maintenance.create(req.body, req.user ? req.user.id : null);
    return sendSuccess(res, item, `Maintenance ticket ${item.ticket_number} created.`, 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("required") || err.message.includes("Invalid") || err.message.includes("negative")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateMaintenanceRequest = async (req, res, next) => {
  try {
    const updated = await Maintenance.update(req.params.id, req.body);
    return sendSuccess(res, updated, `Maintenance ticket ${updated.ticket_number} updated.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("required") || err.message.includes("Invalid") || err.message.includes("negative")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const deleteMaintenanceRequest = async (req, res, next) => {
  try {
    const deleted = await Maintenance.delete(req.params.id);
    return sendSuccess(res, deleted, "Maintenance ticket deleted.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    next(err);
  }
};

module.exports = {
  getMaintenanceStats,
  getMaintenanceRequests,
  getMaintenanceRequestById,
  createMaintenanceRequest,
  updateMaintenanceRequest,
  deleteMaintenanceRequest,
};
