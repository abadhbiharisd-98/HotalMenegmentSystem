const crypto = require("crypto");
const { verifyToken } = require("../utils/jwt");
const { sendError } = require("../utils/response");
const { query } = require("../config/db");

const ROLE_ALIAS_MAP = {
  admin: "SUPER_ADMIN",
  super_admin: "SUPER_ADMIN",
  hotel_admin: "HOTEL_ADMIN",
  manager: "MANAGER",
  receptionist: "RECEPTIONIST",
  accountant: "ACCOUNTANT",
  staff: "STAFF",
};

function normalizeRole(role) {
  if (!role) return "STAFF";
  const key = String(role).trim().toLowerCase();
  return ROLE_ALIAS_MAP[key] || String(role).trim().toUpperCase();
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

async function getRolePermissions(roleCode) {
  try {
    const res = await query(
      `SELECT p.code
       FROM role_permissions rp
       JOIN roles r ON rp.role_id = r.id
       JOIN permissions p ON rp.permission_id = p.id
       WHERE r.code = $1;`,
      [roleCode]
    );
    return res.rows.map((row) => row.code);
  } catch {
    return [];
  }
}

const authenticateJWT = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return sendError(res, "Access denied. No token provided.", 401);
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = verifyToken(token);
    const tokenHash = hashToken(token);

    // 1. Check explicit logout/revocation blacklist
    const revRes = await query("SELECT id FROM revoked_tokens WHERE token_hash = $1 LIMIT 1;", [tokenHash]);
    if (revRes.rows.length > 0) {
      return sendError(res, "Session has been logged out or invalidated. Please login again.", 401);
    }

    // 2. Verify live user status and tokenVersion against PostgreSQL
    const userRes = await query(
      "SELECT id, full_name, email, role, phone, status, token_version FROM users WHERE id = $1 LIMIT 1;",
      [decoded.id]
    );
    const dbUser = userRes.rows[0];
    if (!dbUser) {
      return sendError(res, "User account no longer exists.", 401);
    }
    if (dbUser.status !== "active") {
      return sendError(res, "Account is deactivated or suspended. Access denied.", 401);
    }
    if (
      decoded.tokenVersion !== undefined &&
      Number(decoded.tokenVersion) !== Number(dbUser.token_version)
    ) {
      return sendError(res, "Session invalidated due to security update. Please login again.", 401);
    }

    const canonicalRole = normalizeRole(dbUser.role);
    const permissions = await getRolePermissions(canonicalRole);

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      fullName: dbUser.full_name,
      full_name: dbUser.full_name,
      role: canonicalRole,
      status: dbUser.status,
      tokenVersion: dbUser.token_version,
      permissions,
    };
    req.rawToken = token;
    req.tokenExp = decoded.exp ? new Date(decoded.exp * 1000) : null;

    next();
  } catch {
    return sendError(res, "Invalid or expired token.", 401);
  }
};

const authorizeRoles = (...roles) => {
  const normalizedAllowed = roles.map(normalizeRole);
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, "Authentication required.", 401);
    }
    const userRole = normalizeRole(req.user.role);
    if (!normalizedAllowed.includes(userRole)) {
      return sendError(
        res,
        `Forbidden: Role '${userRole}' does not have permission to access this resource.`,
        403
      );
    }
    next();
  };
};

const requirePermission = (moduleName, actionName = "VIEW") => {
  const requiredCode = `${moduleName}.${String(actionName).toUpperCase()}`;
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, "Authentication required.", 401);
    }
    const userRole = normalizeRole(req.user.role);
    if (userRole === "SUPER_ADMIN") {
      return next();
    }
    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (!perms.includes(requiredCode)) {
      return sendError(
        res,
        `Forbidden: Missing required permission '${requiredCode}' for role '${userRole}'.`,
        403
      );
    }
    next();
  };
};

module.exports = {
  authenticateJWT,
  authorizeRoles,
  requirePermission,
  normalizeRole,
  hashToken,
  getRolePermissions,
};
