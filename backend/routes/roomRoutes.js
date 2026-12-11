const express = require("express");
const router = express.Router();
const {
  getRooms,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  getRoomTypes,
} = require("../controllers/roomController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

router.use(auditModuleChanges("rooms"));

// Public or general room queries
router.get("/", getRooms);
router.get("/types", getRoomTypes);
router.get("/:id", getRoomById);

// RBAC protected room mutations
router.post("/", authenticateJWT, requirePermission("rooms", "CREATE"), createRoom);
router.put("/:id", authenticateJWT, requirePermission("rooms", "EDIT"), updateRoom);
router.delete("/:id", authenticateJWT, requirePermission("rooms", "DELETE"), deleteRoom);

module.exports = router;
