const express = require("express");
const router = express.Router();
const {
  getExpenses,
  getExpenseStats,
  getExpenseReports,
  getExpenseById,
  createExpense,
  updateExpense,
  deleteExpense,
  getExpenseSummary,
} = require("../controllers/expenseController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All expense endpoints require JWT authentication (Rule #10)
router.use(authenticateJWT);
router.use(auditModuleChanges("expenses"));

// Specific collection & reporting endpoints (defined first to prevent collision with :id)
router.get("/stats", requirePermission("expenses", "VIEW"), getExpenseStats);
router.get("/reports", requirePermission("expenses", "VIEW"), getExpenseReports);
router.get("/summary", requirePermission("expenses", "VIEW"), getExpenseSummary);

// General listing and creation
router.get("/", requirePermission("expenses", "VIEW"), getExpenses);
router.post("/", requirePermission("expenses", "CREATE"), createExpense);

// Single expense operations
router.get("/:id", requirePermission("expenses", "VIEW"), getExpenseById);
router.put("/:id", requirePermission("expenses", "EDIT"), updateExpense);
router.delete("/:id", requirePermission("expenses", "DELETE"), deleteExpense);

module.exports = router;
