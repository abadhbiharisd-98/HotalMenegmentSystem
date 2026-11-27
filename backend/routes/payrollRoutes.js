const express = require("express");
const router = express.Router();
const { authenticateJWT, authorizeRoles } = require("../middleware/authMiddleware");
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

// Protect all payroll routes with JWT and restrict to Admin/Manager
router.use(authenticateJWT);
router.use(authorizeRoles("admin", "manager"));

// Dashboard KPIs & Preview
router.get("/stats", getPayrollStats);
router.get("/preview", getPayrollPreview);

// Directory & Details
router.get("/", getPayrollDirectory);
router.get("/staff/:staffId", getEmployeeSalaryHistory);
router.get("/:id/slip", getSalarySlip);
router.get("/:id", getPayrollById);

// Processing & Actions
router.post("/generate", generatePayroll);
router.post("/batch-approve", batchApprovePayroll);
router.post("/:id/approve", approvePayroll);
router.post("/:id/pay", recordSalaryPayment);
router.post("/:id/adjust", addPayrollAdjustment);
router.delete("/:id", deletePayroll);

module.exports = router;
