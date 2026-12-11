const ActivityLog = require("../models/activityLogModel");

const METHOD_ACTION_MAP = {
  POST: "CREATE",
  PUT: "UPDATE",
  PATCH: "UPDATE",
  DELETE: "DELETE",
};

/**
 * Automatically records successful mutating actions (POST/PUT/PATCH/DELETE)
 * into admin_activity_logs without altering module business logic.
 */
const auditModuleChanges = (moduleName) => {
  return (req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
      return next();
    }

    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
        const op = METHOD_ACTION_MAP[req.method] || req.method;
        const actionName = `${moduleName.toUpperCase()}_${op}`;
        const entityId = req.params?.id || null;

        ActivityLog.log({
          actorId: req.user.id,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          action: actionName,
          module: moduleName,
          entityType: moduleName,
          entityId,
          description: `${req.user.role} performed ${req.method} ${req.originalUrl}`,
          metadata: {
            method: req.method,
            path: req.originalUrl,
            statusCode: res.statusCode,
            body: req.body,
          },
          ipAddress: req.ip || req.headers["x-forwarded-for"] || null,
          userAgent: req.headers["user-agent"] || null,
        });
      }
    });

    next();
  };
};

module.exports = { auditModuleChanges };

