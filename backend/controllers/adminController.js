const RbacModel = require("../models/rbacModel");
const ActivityLog = require("../models/activityLogModel");
const { sendSuccess, sendError } = require("../utils/response");

const listUsers = async (req, res, next) => {
  try {
    const data = await RbacModel.listUsers({
      search: req.query.search,
      role: req.query.role,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, data, "Administrator and user directory retrieved.");
  } catch (err) {
    next(err);
  }
};

const createUser = async (req, res, next) => {
  try {
    const created = await RbacModel.createUser(req.body, req.user.id);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "ADMIN_USER_CREATED",
      module: "admin_management",
      entityType: "user",
      entityId: created.id,
      description: `Created account ${created.email} with role ${created.role}`,
      metadata: { targetEmail: created.email, assignedRole: created.role, status: created.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, created, `User '${created.full_name}' created with role ${created.role}.`, 201);
  } catch (err) {
    if (err.message.includes("already exists")) return sendError(res, err.message, 409);
    if (err.message.includes("required") || err.message.includes("Invalid") || err.message.includes("Password")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const updated = await RbacModel.updateUser(req.params.id, req.body, req.user);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "ADMIN_USER_UPDATED",
      module: "admin_management",
      entityType: "user",
      entityId: updated.id,
      description: `Updated user ${updated.email} (role: ${updated.role}, status: ${updated.status})`,
      metadata: { targetEmail: updated.email, role: updated.role, status: updated.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, updated, `User '${updated.full_name}' updated successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Forbidden")) return sendError(res, err.message, 403);
    if (err.message.includes("Cannot") || err.message.includes("Invalid") || err.message.includes("empty")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const toggleUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const updated = await RbacModel.updateUser(req.params.id, { status }, req.user);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "ADMIN_USER_STATUS_CHANGED",
      module: "admin_management",
      entityType: "user",
      entityId: updated.id,
      description: `Changed status of ${updated.email} to ${updated.status}`,
      metadata: { targetEmail: updated.email, status: updated.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, updated, `Account status updated to '${updated.status}'.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Forbidden")) return sendError(res, err.message, 403);
    if (err.message.includes("Cannot") || err.message.includes("Invalid")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const newPassword = req.body.newPassword || req.body.password;
    const updated = await RbacModel.resetUserPassword(req.params.id, newPassword);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "ADMIN_PASSWORD_RESET",
      module: "admin_management",
      entityType: "user",
      entityId: updated.id,
      description: `Reset password and invalidated sessions for ${updated.email}`,
      metadata: { targetEmail: updated.email },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, { id: updated.id, email: updated.email }, "Password reset and active sessions invalidated.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Password") || err.message.includes("password")) return sendError(res, err.message, 400);
    next(err);
  }
};

const listRoles = async (req, res, next) => {
  try {
    const roles = await RbacModel.getRolesWithPermissions();
    return sendSuccess(res, roles, "Roles and permission matrix retrieved.");
  } catch (err) {
    next(err);
  }
};

const listPermissions = async (req, res, next) => {
  try {
    const permissions = await RbacModel.getAllPermissions();
    return sendSuccess(res, permissions, "System permissions catalog retrieved.");
  } catch (err) {
    next(err);
  }
};

const updateRolePermissions = async (req, res, next) => {
  try {
    const permissionCodes = req.body.permissionCodes || req.body.permissions || [];
    const updated = await RbacModel.updateRolePermissions(req.params.id, permissionCodes, req.user.id);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "ROLE_PERMISSION_UPDATED",
      module: "admin_management",
      entityType: "role",
      entityId: updated.id,
      description: `Updated permissions for role ${updated.code} (${updated.permissionCodes.length} permissions active)`,
      metadata: { roleCode: updated.code, count: updated.permissionCodes.length },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, updated, `Permissions updated for role '${updated.name}'.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    next(err);
  }
};

const listActivityLogs = async (req, res, next) => {
  try {
    const data = await ActivityLog.getAll({
      search: req.query.search,
      module: req.query.module,
      action: req.query.action,
      actorId: req.query.actorId,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, data, "Admin activity logs retrieved.");
  } catch (err) {
    next(err);
  }
};

const getSecuritySettings = async (req, res, next) => {
  try {
    const data = await RbacModel.getSecuritySettings();
    return sendSuccess(res, data, "Security settings retrieved.");
  } catch (err) {
    next(err);
  }
};

const updateSecuritySettings = async (req, res, next) => {
  try {
    const updated = await RbacModel.updateSecuritySettings(req.body, req.user.id);
    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "SECURITY_SETTINGS_UPDATED",
      module: "system_settings",
      entityType: "hotel_settings",
      entityId: updated.id,
      description: `Updated enterprise security policies`,
      metadata: updated,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return sendSuccess(res, updated, "Security settings updated successfully.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  resetPassword,
  listRoles,
  listPermissions,
  updateRolePermissions,
  listActivityLogs,
  getSecuritySettings,
  updateSecuritySettings,
};

