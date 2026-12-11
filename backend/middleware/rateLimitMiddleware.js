const { sendError } = require("../utils/response");
const { query } = require("../config/db");

// Sliding-window failed-login tracker keyed by IP + email
const attemptsStore = new Map();

async function getRateLimitPolicy() {
  try {
    const res = await query(
      "SELECT max_login_attempts, lockout_minutes FROM hotel_settings ORDER BY id ASC LIMIT 1;"
    );
    if (res.rows[0]) {
      return {
        maxAttempts: Math.max(3, parseInt(res.rows[0].max_login_attempts, 10) || 5),
        windowMs: Math.max(1, parseInt(res.rows[0].lockout_minutes, 10) || 15) * 60 * 1000,
      };
    }
  } catch {
    // Fallback if table not migrated yet
  }
  return { maxAttempts: 5, windowMs: 15 * 60 * 1000 };
}

function getClientKey(req) {
  const ip = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const email = String(req.body?.email || "").toLowerCase().trim();
  return `${ip}::${email}`;
}

const loginRateLimiter = async (req, res, next) => {
  const key = getClientKey(req);
  const { maxAttempts, windowMs } = await getRateLimitPolicy();
  const now = Date.now();
  const entry = attemptsStore.get(key);

  if (entry && now - entry.firstAttemptAt < windowMs) {
    if (entry.count >= maxAttempts) {
      const waitMins = Math.ceil((windowMs - (now - entry.firstAttemptAt)) / 60000);
      return sendError(
        res,
        `Too many failed login attempts. Account/IP temporarily locked. Try again in ${waitMins} minute(s).`,
        429
      );
    }
  } else if (entry) {
    attemptsStore.delete(key);
  }

  req.loginRateLimitKey = key;
  next();
};

function recordFailedLogin(key) {
  if (!key) return;
  const now = Date.now();
  const existing = attemptsStore.get(key);
  if (!existing) {
    attemptsStore.set(key, { count: 1, firstAttemptAt: now });
  } else {
    attemptsStore.set(key, { count: existing.count + 1, firstAttemptAt: existing.firstAttemptAt });
  }
}

function resetLoginRateLimit(key) {
  if (key) attemptsStore.delete(key);
}

module.exports = {
  loginRateLimiter,
  recordFailedLogin,
  resetLoginRateLimit,
};

