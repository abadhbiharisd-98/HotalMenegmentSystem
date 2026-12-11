const Housekeeping = require("../models/housekeepingModel");
const { sendSuccess, sendError } = require("../utils/response");

const getHousekeepingStats = async (req, res, next) => {
  try {
    const stats = await Housekeeping.getStats();
    return sendSuccess(res, stats, "Housekeeping stats retrieved.");
  } catch (err) {
    next(err);
  }
};

const getHousekeepingTasks = async (req, res, next) => {
  try {
    const tasks = await Housekeeping.getAll({
      status: req.query.status,
      taskType: req.query.taskType || req.query.task_type,
      priority: req.query.priority,
      roomId: req.query.roomId || req.query.room_id,
      assignedTo: req.query.assignedTo || req.query.assigned_to,
      scheduledDate: req.query.scheduledDate || req.query.scheduled_date,
      search: req.query.search,
    });
    return sendSuccess(res, tasks, "Housekeeping tasks retrieved.");
  } catch (err) {
    next(err);
  }
};

const getHousekeepingTaskById = async (req, res, next) => {
  try {
    const task = await Housekeeping.getById(req.params.id);
    if (!task) return sendError(res, "Housekeeping task not found.", 404);
    return sendSuccess(res, task, "Housekeeping task retrieved.");
  } catch (err) {
    next(err);
  }
};

const createHousekeepingTask = async (req, res, next) => {
  try {
    const task = await Housekeeping.create(req.body, req.user ? req.user.id : null);
    return sendSuccess(res, task, "Housekeeping task assigned successfully.", 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("required") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateHousekeepingTask = async (req, res, next) => {
  try {
    const updated = await Housekeeping.update(req.params.id, req.body);
    return sendSuccess(res, updated, "Housekeeping task updated successfully.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Invalid")) return sendError(res, err.message, 400);
    next(err);
  }
};

const deleteHousekeepingTask = async (req, res, next) => {
  try {
    const deleted = await Housekeeping.delete(req.params.id);
    return sendSuccess(res, deleted, "Housekeeping task deleted.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    next(err);
  }
};

module.exports = {
  getHousekeepingStats,
  getHousekeepingTasks,
  getHousekeepingTaskById,
  createHousekeepingTask,
  updateHousekeepingTask,
  deleteHousekeepingTask,
};
