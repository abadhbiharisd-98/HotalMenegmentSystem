const User = require("../models/userModel");
const ActivityLog = require("../models/activityLogModel");
const { hashPassword, comparePassword } = require("../utils/password");
const { generateToken } = require("../utils/jwt");
const { sendSuccess, sendError } = require("../utils/response");
const { query } = require("../config/db");
const { normalizeRole, hashToken, getRolePermissions } = require("../middleware/authMiddleware");
const { recordFailedLogin, resetLoginRateLimit } = require("../middleware/rateLimitMiddleware");

const register = async (req, res, next) => {
  try {
    const { fullName, email, password, role, phone } = req.body;

    if (!fullName || !email || !password) {
      return sendError(res, "Full name, email, and password are required.", 400);
    }

    // Security: Block public admin or privileged role self-registration
    if (role && normalizeRole(role) !== "STAFF") {
      return sendError(
        res,
        "Forbidden: Public registration is restricted to standard STAFF accounts. Only SUPER_ADMIN can create administrator accounts.",
        403
      );
    }

    if (String(password).length < 6) {
      return sendError(res, "Password must be at least 6 characters long.", 400);
    }

    const cleanEmail = email.toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return sendError(res, "Please provide a valid email address.", 400);
    }

    const existing = await User.findByEmail(cleanEmail);
    if (existing) {
      return sendError(res, "A user with this email already exists.", 409);
    }

    const passwordHash = await hashPassword(password);
    const newUser = await User.create({
      fullName: fullName.trim(),
      email: cleanEmail,
      passwordHash,
      role: "STAFF",
      phone,
    });

    const token = generateToken({
      id: newUser.id,
      email: newUser.email,
      role: "STAFF",
      tokenVersion: 1,
    });
    const permissions = await getRolePermissions("STAFF");

    await ActivityLog.log({
      actorId: newUser.id,
      actorEmail: newUser.email,
      actorRole: "STAFF",
      action: "AUTH_REGISTER",
      module: "auth",
      entityType: "user",
      entityId: newUser.id,
      description: `Self-registered staff user ${newUser.email}`,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return sendSuccess(res, { user: { ...newUser, permissions }, token }, "User registered successfully.", 201);
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return sendError(res, "Email and password are required.", 400);
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findByEmail(cleanEmail);
    if (!user) {
      recordFailedLogin(req.loginRateLimitKey);
      await ActivityLog.log({
        actorEmail: cleanEmail,
        action: "AUTH_LOGIN_FAILED",
        module: "auth",
        description: `Failed login attempt for unknown email ${cleanEmail}`,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });
      return sendError(res, "Invalid email or password.", 401);
    }

    if (user.status !== "active") {
      return sendError(res, "Account is suspended or inactive. Please contact Super Admin.", 403);
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      recordFailedLogin(req.loginRateLimitKey);
      await ActivityLog.log({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: normalizeRole(user.role),
        action: "AUTH_LOGIN_FAILED",
        module: "auth",
        description: `Invalid password attempt for ${user.email}`,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });
      return sendError(res, "Invalid email or password.", 401);
    }

    resetLoginRateLimit(req.loginRateLimitKey);
    const canonicalRole = normalizeRole(user.role);
    await User.updateLoginAudit(user.id, req.ip || req.headers["x-forwarded-for"]);

    const tokenVersion = user.token_version || 1;
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: canonicalRole,
      tokenVersion,
    });
    const permissions = await getRolePermissions(canonicalRole);

    await ActivityLog.log({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: canonicalRole,
      action: "AUTH_LOGIN",
      module: "auth",
      entityType: "user",
      entityId: user.id,
      description: `${canonicalRole} signed in (${user.email})`,
      ipAddress: req.ip || req.headers["x-forwarded-for"],
      userAgent: req.headers["user-agent"],
    });

    const userProfile = {
      id: user.id,
      fullName: user.full_name,
      full_name: user.full_name,
      email: user.email,
      role: canonicalRole,
      phone: user.phone,
      status: user.status,
      last_login_at: new Date().toISOString(),
      permissions,
    };

    return sendSuccess(res, { user: userProfile, token }, "Login successful.");
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    if (req.rawToken) {
      const tokenHash = hashToken(req.rawToken);
      await query(
        `INSERT INTO revoked_tokens (token_hash, user_id, reason, expires_at)
         VALUES ($1, $2, 'user_logout', $3)
         ON CONFLICT (token_hash) DO NOTHING;`,
        [tokenHash, req.user.id, req.tokenExp || null]
      );
    }

    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "AUTH_LOGOUT",
      module: "auth",
      entityType: "user",
      entityId: req.user.id,
      description: `${req.user.role} logged out (${req.user.email})`,
      ipAddress: req.ip || req.headers["x-forwarded-for"],
      userAgent: req.headers["user-agent"],
    });

    return sendSuccess(res, { loggedOut: true }, "Logged out and session invalidated successfully.");
  } catch (err) {
    next(err);
  }
};

const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return sendError(res, "User not found.", 404);
    }
    const canonicalRole = normalizeRole(user.role);
    const permissions = await getRolePermissions(canonicalRole);
    return sendSuccess(
      res,
      {
        ...user,
        fullName: user.full_name,
        role: canonicalRole,
        permissions,
      },
      "User profile retrieved."
    );
  } catch (err) {
    next(err);
  }
};

const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.getAll();
    return sendSuccess(res, users, "All users retrieved.");
  } catch (err) {
    next(err);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName ?? req.body.full_name ?? "").trim();
    const phone = req.body.phone !== undefined ? (req.body.phone ? String(req.body.phone).trim() : null) : undefined;

    if (!fullName) {
      return sendError(res, "Full name is required.", 400);
    }
    // Security: Prevent self-role or status modification via profile endpoint
    if (req.body.role !== undefined || req.body.status !== undefined) {
      return sendError(res, "Forbidden: Cannot modify your own role or account status.", 403);
    }

    const updRes = await query(
      `UPDATE users
       SET full_name = $1,
           phone = COALESCE($2, phone),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, full_name, email, role, phone, status, last_login_at, created_at, updated_at;`,
      [fullName, phone === undefined ? null : phone, req.user.id]
    );
    const updated = updRes.rows[0];
    if (!updated) return sendError(res, "User not found.", 404);

    const canonicalRole = normalizeRole(updated.role);
    const permissions = await getRolePermissions(canonicalRole);

    await ActivityLog.log({
      actorId: req.user.id,
      actorEmail: req.user.email,
      actorRole: canonicalRole,
      action: "AUTH_PROFILE_UPDATED",
      module: "auth",
      entityType: "user",
      entityId: updated.id,
      description: `${canonicalRole} updated own profile (${updated.email})`,
      ipAddress: req.ip || req.headers["x-forwarded-for"],
      userAgent: req.headers["user-agent"],
    });

    return sendSuccess(
      res,
      { ...updated, fullName: updated.full_name, role: canonicalRole, permissions },
      "Profile updated successfully."
    );
  } catch (err) {
    next(err);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const currentPassword = req.body.currentPassword || req.body.current_password;
    const newPassword = req.body.newPassword || req.body.new_password;

    if (!currentPassword || !newPassword) {
      return sendError(res, "Current password and new password are required.", 400);
    }
    if (String(newPassword).length < 6) {
      return sendError(res, "New password must be at least 6 characters long.", 400);
    }

    const userRes = await query("SELECT * FROM users WHERE id = $1 LIMIT 1;", [req.user.id]);
    const dbUser = userRes.rows[0];
    if (!dbUser) return sendError(res, "User not found.", 404);

    const isMatch = await comparePassword(currentPassword, dbUser.password_hash);
    if (!isMatch) {
      return sendError(res, "Current password is incorrect.", 401);
    }

    const nextHash = await hashPassword(newPassword);
    const nextVersion = (dbUser.token_version || 1) + 1;
    await query(
      `UPDATE users
       SET password_hash = $1, token_version = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3;`,
      [nextHash, nextVersion, dbUser.id]
    );

    const canonicalRole = normalizeRole(dbUser.role);
    const freshToken = generateToken({
      id: dbUser.id,
      email: dbUser.email,
      role: canonicalRole,
      tokenVersion: nextVersion,
    });

    await ActivityLog.log({
      actorId: dbUser.id,
      actorEmail: dbUser.email,
      actorRole: canonicalRole,
      action: "AUTH_PASSWORD_CHANGED",
      module: "auth",
      entityType: "user",
      entityId: dbUser.id,
      description: `${canonicalRole} changed own password and refreshed session`,
      ipAddress: req.ip || req.headers["x-forwarded-for"],
      userAgent: req.headers["user-agent"],
    });

    return sendSuccess(res, { token: freshToken }, "Password changed successfully. Older sessions have been invalidated.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  logout,
  getProfile,
  getAllUsers,
  updateProfile,
  changePassword,
};
