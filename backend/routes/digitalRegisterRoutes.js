const express = require("express");
const router = express.Router();
const {
  getRegisterStats,
  getRegisterEntries,
  getRegisterEntryById,
  createRegisterEntry,
  updateRegisterEntry,
  deleteRegisterEntry,
} = require("../controllers/digitalRegisterController");
const { authenticateJWT } = require("../middleware/authMiddleware");

router.use(authenticateJWT);

router.get("/stats", getRegisterStats);
router.get("/", getRegisterEntries);
router.post("/", createRegisterEntry);
router.get("/:id", getRegisterEntryById);
router.put("/:id", updateRegisterEntry);
router.delete("/:id", deleteRegisterEntry);

module.exports = router;
