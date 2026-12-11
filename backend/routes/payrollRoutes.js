const express = require("express");
const router = express.Router();
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");
const {
  getPayrollStats,
  getPayrollPreview,
  generatePayroll,
  approvePayroll,
  batchApprovePayroll,
  recordSalaryPayment,
  addPayrollAdjustment,
  getPayrollDirectory,
  getPayrollById,
  getEmployeeSalaryHistory,
  getSalarySlip,
  deletePayroll,
} = require("../controllers/payrollController");

// Protect all payroll routes with JWT and granular RBAC permissions
router.use(authenticateJWT);
router.use(auditModuleChanges("payroll"));

// Dashboard KPIs & Preview
router.get("/stats", requirePermission("payroll", "VIEW"), getPayrollStats);
router.get("/preview", requirePermission("payroll", "VIEW"), getPayrollPreview);

// Directory & Details
router.get("/", requirePermission("payroll", "VIEW"), getPayrollDirectory);
router.get("/staff/:staffId", requirePermission("payroll", "VIEW"), getEmployeeSalaryHistory);
router.get("/:id/slip", requirePermission("payroll", "VIEW"), getSalarySlip);
router.get("/:id", requirePermission("payroll", "VIEW"), getPayrollById);

// Processing & Actions
router.post("/generate", requirePermission("payroll", "CREATE"), generatePayroll);
router.post("/batch-approve", requirePermission("payroll", "APPROVE"), batchApprovePayroll);
router.post("/:id/approve", requirePermission("payroll", "APPROVE"), approvePayroll);
router.post("/:id/pay", requirePermission("payroll", "EDIT"), recordSalaryPayment);
router.post("/:id/adjust", requirePermission("payroll", "EDIT"), addPayrollAdjustment);
router.delete("/:id", requirePermission("payroll", "DELETE"), deletePayroll);

module.exports = router;
