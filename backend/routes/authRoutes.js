const express = require("express");
const router = express.Router();
const {
  register,
  login,
  logout,
  getProfile,
  getAllUsers,
  updateProfile,
  changePassword,
} = require("../controllers/authController");
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");
const { loginRateLimiter } = require("../middleware/rateLimitMiddleware");

// Public routes
router.post("/register", register);
router.post("/login", loginRateLimiter, login);

// Protected routes
router.post("/logout", authenticateJWT, logout);
router.get("/me", authenticateJWT, getProfile);
router.put("/profile", authenticateJWT, updateProfile);
router.post("/change-password", authenticateJWT, changePassword);
router.get("/users", authenticateJWT, authorizeRoles("SUPER_ADMIN"), getAllUsers);

module.exports = router;
