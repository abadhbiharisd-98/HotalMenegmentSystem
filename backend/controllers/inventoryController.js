const Inventory = require("../models/inventoryModel");
const { sendSuccess, sendError } = require("../utils/response");

// =========================================================================
// DASHBOARD STATS
// =========================================================================

const getInventoryStats = async (req, res, next) => {
  try {
    const stats = await Inventory.getStats();
    return sendSuccess(res, stats, "Inventory metrics retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

// =========================================================================
// ITEM CATEGORIES
// =========================================================================

const getCategories = async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const categories = await Inventory.getCategories({ search, status });
    return sendSuccess(res, categories, "Categories retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getCategoryById = async (req, res, next) => {
  try {
    const category = await Inventory.getCategoryById(req.params.id);
    if (!category) return sendError(res, "Category not found.", 404);
    return sendSuccess(res, category, "Category retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const { name, description, status } = req.body;
    if (!name || !name.trim()) {
      return sendError(res, "Category name is required.", 400);
    }
    const category = await Inventory.createCategory({ name, description, status });
    return sendSuccess(res, category, `Category '${category.name}' created successfully.`, 201);
  } catch (err) {
    if (err.message.includes("already exists")) {
      return sendError(res, err.message, 409);
    }
    next(err);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    const { name, description, status } = req.body;
    const category = await Inventory.updateCategory(req.params.id, { name, description, status });
    return sendSuccess(res, category, "Category updated successfully.");
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("already in use")) return sendError(res, err.message, 409);
    next(err);
  }
};

const deleteCategory = async (req, res, next) => {
  try {
    const deleted = await Inventory.deleteCategory(req.params.id);
    return sendSuccess(res, deleted, `Category '${deleted.name}' deleted successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Cannot delete category")) return sendError(res, err.message, 400);
    next(err);
  }
};

// =========================================================================
// HOTEL ITEMS
// =========================================================================

const getItems = async (req, res, next) => {
  try {
    const search = req.query.search;
    const categoryId = req.query.categoryId || req.query.category_id;
    const status = req.query.status;
    const lowStockOnly = req.query.lowStockOnly === "true" || req.query.low_stock === "true";
    const outOfStockOnly = req.query.outOfStockOnly === "true" || req.query.out_of_stock === "true";
    const sortBy = req.query.sortBy || req.query.sort_by;
    const page = req.query.page;
    const limit = req.query.limit;

    const result = await Inventory.getItems({
      search,
      categoryId,
      status,
      lowStockOnly,
      outOfStockOnly,
      sortBy,
      page,
      limit,
    });
    return sendSuccess(res, result, "Items retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getItemById = async (req, res, next) => {
  try {
    const item = await Inventory.getItemById(req.params.id);
    if (!item) return sendError(res, "Item not found.", 404);
    return sendSuccess(res, item, "Item retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const createItem = async (req, res, next) => {
  try {
    const categoryId = req.body.categoryId || req.body.category_id;
    const name = req.body.name;
    const sku = req.body.sku;
    const description = req.body.description;
    const purchasePrice = req.body.purchasePrice !== undefined ? req.body.purchasePrice : req.body.purchase_price;
    const sellingPrice = req.body.sellingPrice !== undefined ? req.body.sellingPrice : req.body.selling_price;
    const currentStock = req.body.currentStock !== undefined ? req.body.currentStock : req.body.current_stock;
    const minStockLevel = req.body.minStockLevel !== undefined ? req.body.minStockLevel : req.body.min_stock_level;
    const unit = req.body.unit;
    const status = req.body.status;

    if (!name || !name.trim()) return sendError(res, "Item name is required.", 400);
    if (!sku || !sku.trim()) return sendError(res, "Item SKU is required.", 400);
    if (!categoryId) return sendError(res, "Category ID is required.", 400);

    const item = await Inventory.createItem({
      categoryId,
      name,
      sku,
      description,
      purchasePrice,
      sellingPrice,
      currentStock,
      minStockLevel,
      unit,
      status,
      userId: req.user ? req.user.id : null,
    });
    return sendSuccess(res, item, `Hotel item '${item.name}' created successfully.`, 201);
  } catch (err) {
    if (err.message.includes("already exists")) return sendError(res, err.message, 409);
    if (err.message.includes("does not exist") || err.message.includes("not found")) {
      return sendError(res, err.message, 404);
    }
    if (err.message.includes("negative") || err.message.includes("required")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateItem = async (req, res, next) => {
  try {
    const updated = await Inventory.updateItem(req.params.id, req.body);
    return sendSuccess(res, updated, `Hotel item '${updated.name}' updated successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("already taken")) return sendError(res, err.message, 409);
    if (err.message.includes("negative")) return sendError(res, err.message, 400);
    next(err);
  }
};

const deleteItem = async (req, res, next) => {
  try {
    const deleted = await Inventory.deleteItem(req.params.id);
    return sendSuccess(res, deleted, `Hotel item '${deleted.name}' deleted successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Cannot permanently delete")) return sendError(res, err.message, 400);
    next(err);
  }
};

// =========================================================================
// HOTEL SERVICES
// =========================================================================

const getServices = async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const services = await Inventory.getServices({ search, status });
    return sendSuccess(res, services, "Services retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getServiceById = async (req, res, next) => {
  try {
    const service = await Inventory.getServiceById(req.params.id);
    if (!service) return sendError(res, "Service not found.", 404);
    return sendSuccess(res, service, "Service retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const createService = async (req, res, next) => {
  try {
    const name = req.body.name;
    const description = req.body.description;
    const servicePrice = req.body.servicePrice !== undefined ? req.body.servicePrice : req.body.service_price;
    const taxRate = req.body.taxRate !== undefined ? req.body.taxRate : req.body.tax_rate;
    const status = req.body.status;

    if (!name || !name.trim()) return sendError(res, "Service name is required.", 400);
    if (servicePrice === undefined || servicePrice === null || servicePrice === "") {
      return sendError(res, "Service price is required.", 400);
    }

    const service = await Inventory.createService({ name, description, servicePrice, taxRate, status });
    return sendSuccess(res, service, `Hotel service '${service.name}' created successfully.`, 201);
  } catch (err) {
    if (err.message.includes("already exists")) return sendError(res, err.message, 409);
    if (err.message.includes("negative") || err.message.includes("required")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const updateService = async (req, res, next) => {
  try {
    const updated = await Inventory.updateService(req.params.id, req.body);
    return sendSuccess(res, updated, `Hotel service '${updated.name}' updated successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("already exists")) return sendError(res, err.message, 409);
    if (err.message.includes("negative")) return sendError(res, err.message, 400);
    next(err);
  }
};

const deleteService = async (req, res, next) => {
  try {
    const deleted = await Inventory.deleteService(req.params.id);
    return sendSuccess(res, deleted, `Hotel service '${deleted.name}' deleted successfully.`);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Cannot delete service")) return sendError(res, err.message, 400);
    next(err);
  }
};

// =========================================================================
// STOCK OPERATIONS & MOVEMENTS
// =========================================================================

const stockIn = async (req, res, next) => {
  try {
    const itemId = req.body.itemId || req.body.item_id;
    const quantity = req.body.quantity;
    const unitPrice = req.body.unitPrice !== undefined ? req.body.unitPrice : req.body.unit_price;
    const referenceNo = req.body.referenceNo || req.body.reference_no;
    const reason = req.body.reason;

    if (!itemId) return sendError(res, "Item ID is required for stock purchase.", 400);
    if (!quantity || parseInt(quantity, 10) <= 0) {
      return sendError(res, "Positive quantity is required.", 400);
    }

    const result = await Inventory.stockIn({
      itemId,
      quantity,
      unitPrice,
      referenceNo,
      reason,
      userId: req.user ? req.user.id : null,
    });
    return sendSuccess(res, result, `Successfully stocked in ${quantity} unit(s).`, 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("greater than zero") || err.message.includes("positive")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const stockOut = async (req, res, next) => {
  try {
    const itemId = req.body.itemId || req.body.item_id;
    const quantity = req.body.quantity;
    const referenceNo = req.body.referenceNo || req.body.reference_no;
    const reason = req.body.reason;

    if (!itemId) return sendError(res, "Item ID is required for stock issue.", 400);
    if (!quantity || parseInt(quantity, 10) <= 0) {
      return sendError(res, "Positive quantity is required.", 400);
    }

    const result = await Inventory.stockOut({
      itemId,
      quantity,
      referenceNo,
      reason,
      userId: req.user ? req.user.id : null,
    });
    return sendSuccess(res, result, `Successfully issued ${quantity} unit(s).`, 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Insufficient stock") || err.message.includes("Negative stock")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const stockAdjust = async (req, res, next) => {
  try {
    const itemId = req.body.itemId || req.body.item_id;
    const adjustmentType = req.body.adjustmentType || req.body.adjustment_type;
    const quantity = req.body.quantity;
    const reason = req.body.reason;
    const referenceNo = req.body.referenceNo || req.body.reference_no;

    if (!itemId) return sendError(res, "Item ID is required for adjustment.", 400);
    if (!adjustmentType) return sendError(res, "Adjustment type ('add' or 'subtract') is required.", 400);
    if (!quantity || parseInt(quantity, 10) <= 0) {
      return sendError(res, "Adjustment quantity must be greater than zero.", 400);
    }
    if (!reason || !reason.trim()) {
      return sendError(res, "Mandatory reason is required for manual stock adjustments.", 400);
    }

    const result = await Inventory.stockAdjust({
      itemId,
      adjustmentType,
      quantity,
      reason,
      referenceNo,
      userId: req.user ? req.user.id : null,
    });
    return sendSuccess(res, result, `Stock adjusted successfully (${adjustmentType} ${quantity}).`, 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Negative stock") || err.message.includes("must be") || err.message.includes("Mandatory reason")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const getMovements = async (req, res, next) => {
  try {
    const itemId = req.query.itemId || req.query.item_id;
    const movementType = req.query.movementType || req.query.movement_type;
    const startDate = req.query.startDate || req.query.start_date;
    const endDate = req.query.endDate || req.query.end_date;
    const page = req.query.page;
    const limit = req.query.limit;

    const result = await Inventory.getMovements({ itemId, movementType, startDate, endDate, page, limit });
    return sendSuccess(res, result, "Inventory movements retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

const getLowStockAlerts = async (req, res, next) => {
  try {
    const alerts = await Inventory.getLowStockAlerts();
    return sendSuccess(res, alerts, "Low stock alert items retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

// =========================================================================
// GUEST BILLING INTEGRATION
// =========================================================================

const getBillableCatalog = async (req, res, next) => {
  try {
    const catalog = await Inventory.getBillableCatalog();
    return sendSuccess(res, catalog, "Billable items and services catalog retrieved.");
  } catch (err) {
    next(err);
  }
};

const addItemToInvoice = async (req, res, next) => {
  try {
    const invId = req.params.id || req.body.invoiceId || req.body.invoice_id;
    const itemType = req.body.itemType || req.body.item_type;
    const itemId = req.body.itemId || req.body.item_id;
    const serviceId = req.body.serviceId || req.body.service_id;
    const quantity = req.body.quantity;
    const customPrice = req.body.customPrice !== undefined ? req.body.customPrice : (req.body.unit_price !== undefined ? req.body.unit_price : req.body.unitPrice);
    const customTaxRate = req.body.customTaxRate !== undefined ? req.body.customTaxRate : (req.body.tax_rate !== undefined ? req.body.tax_rate : req.body.taxRate);

    if (!invId) return sendError(res, "Invoice ID is required.", 400);
    if (!itemType) return sendError(res, "Item type ('item' or 'service') is required.", 400);

    const result = await Inventory.addItemToInvoice({
      invoiceId: invId,
      itemType,
      itemId,
      serviceId,
      quantity,
      customPrice,
      customTaxRate,
      userId: req.user ? req.user.id : null,
    });
    return sendSuccess(res, result, `Added ${result.lineItem.name} to invoice successfully.`, 201);
  } catch (err) {
    if (err.message.includes("not found")) return sendError(res, err.message, 404);
    if (err.message.includes("Insufficient stock") || err.message.includes("already marked as 'paid'") || err.message.includes("required")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};
    if (err.message.includes("Insufficient stock") || err.message.includes("already marked as 'paid'") || err.message.includes("required")) {
      return sendError(res, err.message, 400);
    }
    next(err);
  }
};

const getInvoiceItems = async (req, res, next) => {
  try {
    const items = await Inventory.getInvoiceItems(req.params.id);
    return sendSuccess(res, items, "Invoice line items retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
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
};
