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
const { authenticateJWT } = require("../middleware/authMiddleware");

// All routes require authentication
router.use(authenticateJWT);

// Dashboard & alerts
router.get("/stats", getInventoryStats);
router.get("/low-stock", getLowStockAlerts);
router.get("/billable-catalog", getBillableCatalog);

// Categories
router.get("/categories", getCategories);
router.post("/categories", createCategory);
router.get("/categories/:id", getCategoryById);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// Items
router.get("/items", getItems);
router.post("/items", createItem);
router.get("/items/:id", getItemById);
router.put("/items/:id", updateItem);
router.delete("/items/:id", deleteItem);

// Services
router.get("/services", getServices);
router.post("/services", createService);
router.get("/services/:id", getServiceById);
router.put("/services/:id", updateService);
router.delete("/services/:id", deleteService);

// Stock movements & adjustments
router.post("/stock-in", stockIn);
router.post("/stock/in", stockIn);
router.post("/stock-out", stockOut);
router.post("/stock/out", stockOut);
router.post("/adjust", stockAdjust);
router.post("/stock/adjust", stockAdjust);
router.get("/movements", getMovements);

// Guest billing integration
router.get("/invoices/:id/items", getInvoiceItems);
router.post("/invoices/:id/items", addItemToInvoice);

module.exports = router;
