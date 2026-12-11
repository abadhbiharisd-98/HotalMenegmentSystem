const express = require("express");
const router = express.Router();
const {
  getHousekeepingStats,
  getHousekeepingTasks,
  getHousekeepingTaskById,
  createHousekeepingTask,
  updateHousekeepingTask,
  deleteHousekeepingTask,
} = require("../controllers/housekeepingController");
const { authenticateJWT } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/stats", getHousekeepingStats);
router.get("/", getHousekeepingTasks);
router.post("/", createHousekeepingTask);
router.get("/:id", getHousekeepingTaskById);
router.put("/:id", updateHousekeepingTask);
router.delete("/:id", deleteHousekeepingTask);

module.exports = router;
