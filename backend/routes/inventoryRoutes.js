const express = require("express");
const router = express.Router();
const {
  getInventoryStats,
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  getServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  stockIn,
  stockOut,
  stockAdjust,
  getMovements,
  getLowStockAlerts,
  getBillableCatalog,
  addItemToInvoice,
  getInvoiceItems,
} = require("../controllers/inventoryController");
const { authenticateJWT, requirePermission } = require("../middleware/authMiddleware");
const { auditModuleChanges } = require("../middleware/auditMiddleware");

// All routes require authentication & audit logging
router.use(authenticateJWT);
router.use(auditModuleChanges("inventory"));

// Dashboard & alerts
router.get("/stats", requirePermission("inventory", "VIEW"), getInventoryStats);
router.get("/low-stock", requirePermission("inventory", "VIEW"), getLowStockAlerts);
router.get("/billable-catalog", requirePermission("billing", "VIEW"), getBillableCatalog);

// Categories
router.get("/categories", requirePermission("inventory", "VIEW"), getCategories);
router.post("/categories", requirePermission("inventory", "CREATE"), createCategory);
router.get("/categories/:id", requirePermission("inventory", "VIEW"), getCategoryById);
router.put("/categories/:id", requirePermission("inventory", "EDIT"), updateCategory);
router.delete("/categories/:id", requirePermission("inventory", "DELETE"), deleteCategory);

// Items
router.get("/items", requirePermission("inventory", "VIEW"), getItems);
router.post("/items", requirePermission("inventory", "CREATE"), createItem);
router.get("/items/:id", requirePermission("inventory", "VIEW"), getItemById);
router.put("/items/:id", requirePermission("inventory", "EDIT"), updateItem);
router.delete("/items/:id", requirePermission("inventory", "DELETE"), deleteItem);

// Services
router.get("/services", requirePermission("inventory", "VIEW"), getServices);
router.post("/services", requirePermission("inventory", "CREATE"), createService);
router.get("/services/:id", requirePermission("inventory", "VIEW"), getServiceById);
router.put("/services/:id", requirePermission("inventory", "EDIT"), updateService);
router.delete("/services/:id", requirePermission("inventory", "DELETE"), deleteService);

// Stock movements & adjustments
router.post("/stock-in", requirePermission("inventory", "EDIT"), stockIn);
router.post("/stock/in", requirePermission("inventory", "EDIT"), stockIn);
router.post("/stock-out", requirePermission("inventory", "EDIT"), stockOut);
router.post("/stock/out", requirePermission("inventory", "EDIT"), stockOut);
router.post("/adjust", requirePermission("inventory", "MANAGE"), stockAdjust);
router.post("/stock/adjust", requirePermission("inventory", "MANAGE"), stockAdjust);
router.get("/movements", requirePermission("inventory", "VIEW"), getMovements);

// Guest billing integration
router.get("/invoices/:id/items", requirePermission("billing", "VIEW"), getInvoiceItems);
router.post("/invoices/:id/items", requirePermission("billing", "CREATE"), addItemToInvoice);

module.exports = router;
