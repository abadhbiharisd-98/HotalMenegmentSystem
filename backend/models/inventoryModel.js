const { query, pool } = require("../config/db");

/**
 * Format number to 2 decimal places
 */
function toNum(val, defaultVal = 0.0) {
  const n = parseFloat(val);
  return isNaN(n) ? defaultVal : parseFloat(n.toFixed(2));
}

const Inventory = {
  // =========================================================================
  // 1. ITEM CATEGORIES
  // =========================================================================

  async getCategories({ search, status } = {}) {
    let sql = `
      SELECT 
        c.*,
        COUNT(i.id)::int AS item_count,
        COALESCE(SUM(i.current_stock), 0)::int AS total_stock_count
      FROM item_categories c
      LEFT JOIN hotel_items i ON c.id = i.category_id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      sql += ` AND c.status = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (c.name ILIKE $${params.length} OR c.description ILIKE $${params.length})`;
    }

    sql += " GROUP BY c.id ORDER BY c.name ASC;";
    const res = await query(sql, params);
    return res.rows;
  },

  async getCategoryById(id) {
    const res = await query(
      `SELECT c.*, COUNT(i.id)::int AS item_count 
       FROM item_categories c 
       LEFT JOIN hotel_items i ON c.id = i.category_id 
       WHERE c.id = $1 
       GROUP BY c.id;`,
      [parseInt(id, 10)]
    );
    return res.rows[0] || null;
  },

  async createCategory({ name, description, status = "active" }) {
    if (!name || !name.trim()) {
      throw new Error("Category name is required.");
    }
    const cleanName = name.trim();
    const cleanStatus = status.toLowerCase() === "inactive" ? "inactive" : "active";

    // Check duplicate name
    const dup = await query("SELECT id FROM item_categories WHERE name ILIKE $1;", [cleanName]);
    if (dup.rows.length > 0) {
      throw new Error(`Item category with name '${cleanName}' already exists.`);
    }

    const insertSql = `
      INSERT INTO item_categories (name, description, status, created_at, updated_at)
      VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *;
    `;
    const res = await query(insertSql, [cleanName, description ? description.trim() : null, cleanStatus]);
    return res.rows[0];
  },

  async updateCategory(id, { name, description, status }) {
    const catId = parseInt(id, 10);
    const existing = await this.getCategoryById(catId);
    if (!existing) {
      throw new Error(`Category #${id} not found.`);
    }

    let updatedName = existing.name;
    if (name && name.trim()) {
      const cleanName = name.trim();
      const dup = await query("SELECT id FROM item_categories WHERE name ILIKE $1 AND id != $2;", [cleanName, catId]);
      if (dup.rows.length > 0) {
        throw new Error(`Category name '${cleanName}' is already in use.`);
      }
      updatedName = cleanName;
    }

    const updatedDesc = description !== undefined ? (description ? description.trim() : null) : existing.description;
    const updatedStatus = status ? (status.toLowerCase() === "inactive" ? "inactive" : "active") : existing.status;

    const sql = `
      UPDATE item_categories
      SET name = $1, description = $2, status = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *;
    `;
    const res = await query(sql, [updatedName, updatedDesc, updatedStatus, catId]);
    return res.rows[0];
  },

  async deleteCategory(id) {
    const catId = parseInt(id, 10);
    const existing = await this.getCategoryById(catId);
    if (!existing) {
      throw new Error(`Category #${id} not found.`);
    }

    if (existing.item_count > 0) {
      throw new Error(
        `Cannot delete category with associated items: Category '${existing.name}' has ${existing.item_count} items assigned. Please reassign items or deactivate the category.`
      );
    }

    const res = await query("DELETE FROM item_categories WHERE id = $1 RETURNING *;", [catId]);
    return res.rows[0];
  },

  // =========================================================================
  // 2. HOTEL ITEMS
  // =========================================================================

  async getItems({ search, categoryId, status, lowStockOnly, sortBy = "name_asc", page = 1, limit = 50 } = {}) {
    let baseSql = `
      FROM hotel_items i
      JOIN item_categories c ON i.category_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (categoryId && categoryId !== "all") {
      params.push(parseInt(categoryId, 10));
      baseSql += ` AND i.category_id = $${params.length}`;
    }

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      baseSql += ` AND i.status = $${params.length}`;
    }

    if (lowStockOnly === true || lowStockOnly === "true") {
      baseSql += " AND i.current_stock <= i.min_stock_level";
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      baseSql += ` AND (i.name ILIKE $${params.length} OR i.sku ILIKE $${params.length} OR c.name ILIKE $${params.length})`;
    }

    // Count query
    const countRes = await query(`SELECT COUNT(*)::int AS total ${baseSql}`, params);
    const totalCount = countRes.rows[0]?.total || 0;

    let sortClause = "ORDER BY i.name ASC";
    if (sortBy === "name_desc") sortClause = "ORDER BY i.name DESC";
    else if (sortBy === "stock_asc") sortClause = "ORDER BY i.current_stock ASC";
    else if (sortBy === "stock_desc") sortClause = "ORDER BY i.current_stock DESC";
    else if (sortBy === "price_asc") sortClause = "ORDER BY i.selling_price ASC";
    else if (sortBy === "price_desc") sortClause = "ORDER BY i.selling_price DESC";
    else if (sortBy === "created_desc") sortClause = "ORDER BY i.created_at DESC";

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (p - 1) * l;

    const selectSql = `
      SELECT 
        i.*,
        c.name AS category_name,
        c.status AS category_status,
        (i.current_stock <= i.min_stock_level) AS is_low_stock,
        (i.current_stock * i.purchase_price)::numeric AS total_cost_value,
        (i.current_stock * i.selling_price)::numeric AS total_retail_value
      ${baseSql}
      ${sortClause}
      LIMIT ${l} OFFSET ${offset};
    `;
    const res = await query(selectSql, params);

    return {
      items: res.rows,
      pagination: {
        total: totalCount,
        page: p,
        limit: l,
        totalPages: Math.ceil(totalCount / l) || 1,
      },
    };
  },

  async getItemById(id) {
    const sql = `
      SELECT 
        i.*,
        c.name AS category_name,
        (i.current_stock <= i.min_stock_level) AS is_low_stock,
        (i.current_stock * i.purchase_price)::numeric AS total_cost_value,
        (i.current_stock * i.selling_price)::numeric AS total_retail_value
      FROM hotel_items i
      JOIN item_categories c ON i.category_id = c.id
      WHERE i.id = $1;
    `;
    const res = await query(sql, [parseInt(id, 10)]);
    if (res.rows.length === 0) return null;

    const item = res.rows[0];
    // Fetch recent 10 inventory movements
    const movementsRes = await query(
      `SELECT m.*, u.full_name AS authorized_user
       FROM inventory_movements m
       LEFT JOIN users u ON m.authorized_by = u.id
       WHERE m.item_id = $1
       ORDER BY m.created_at DESC
       LIMIT 10;`,
      [item.id]
    );
    item.recentMovements = movementsRes.rows;
    return item;
  },

  async createItem(data, extraUserId) {
    const categoryId = data.categoryId || data.category_id;
    const name = data.name;
    const sku = data.sku;
    const description = data.description;
    const purchasePrice = data.purchasePrice !== undefined ? data.purchasePrice : (data.purchase_price !== undefined ? data.purchase_price : 0.0);
    const sellingPrice = data.sellingPrice !== undefined ? data.sellingPrice : (data.selling_price !== undefined ? data.selling_price : 0.0);
    const currentStock = data.currentStock !== undefined ? data.currentStock : (data.current_stock !== undefined ? data.current_stock : 0);
    const minStockLevel = data.minStockLevel !== undefined ? data.minStockLevel : (data.min_stock_level !== undefined ? data.min_stock_level : 5);
    const unit = data.unit || "piece";
    const status = data.status || "active";
    const userId = data.userId || data.user_id || extraUserId;

    if (!name || !name.trim()) throw new Error("Item name is required.");
    if (!sku || !sku.trim()) throw new Error("Item SKU is required.");
    if (!categoryId) throw new Error("Category ID is required.");

    const catId = parseInt(categoryId, 10);
    const catCheck = await query("SELECT id, name FROM item_categories WHERE id = $1;", [catId]);
    if (catCheck.rows.length === 0) {
      throw new Error(`Category #${categoryId} does not exist.`);
    }

    const cleanSku = sku.trim().toUpperCase();
    const cleanName = name.trim();
    const pPrice = toNum(purchasePrice);
    const sPrice = toNum(sellingPrice);
    const stock = Math.max(0, parseInt(currentStock, 10) || 0);
    const minStock = Math.max(0, parseInt(minStockLevel, 10) || 0);

    if (pPrice < 0 || sPrice < 0) {
      throw new Error("Prices cannot be negative.");
    }

    // Check duplicate SKU
    const skuDup = await query("SELECT id FROM hotel_items WHERE sku = $1;", [cleanSku]);
    if (skuDup.rows.length > 0) {
      throw new Error(`Item with SKU '${cleanSku}' already exists.`);
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const insertSql = `
        INSERT INTO hotel_items (
          category_id, name, sku, description, purchase_price, selling_price,
          current_stock, min_stock_level, unit, status, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING *;
      `;
      const itemRes = await client.query(insertSql, [
        catId,
        cleanName,
        cleanSku,
        description ? description.trim() : null,
        pPrice,
        sPrice,
        stock,
        minStock,
        unit || "piece",
        status || "active",
      ]);
      const createdItem = itemRes.rows[0];

      // If initial stock was provided, record opening stock movement
      if (stock > 0) {
        await client.query(
          `INSERT INTO inventory_movements (
            item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason, authorized_by
          )
          VALUES ($1, 'purchase_in', $2, $3, 0, $2, $4, 'Initial opening stock upon item creation', $5);`,
          [createdItem.id, stock, pPrice, `INIT-${cleanSku}`, userId || null]
        );
      }

      await client.query("COMMIT");
      return createdItem;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async updateItem(id, data) {
    const itemId = parseInt(id, 10);
    const existing = await this.getItemById(itemId);
    if (!existing) {
      throw new Error(`Item #${id} not found.`);
    }

    let catId = existing.category_id;
    const incomingCatId = data.categoryId || data.category_id;
    if (incomingCatId) {
      catId = parseInt(incomingCatId, 10);
      const catCheck = await query("SELECT id FROM item_categories WHERE id = $1;", [catId]);
      if (catCheck.rows.length === 0) throw new Error(`Category #${incomingCatId} not found.`);
    }

    let cleanSku = existing.sku;
    if (data.sku && data.sku.trim()) {
      cleanSku = data.sku.trim().toUpperCase();
      const skuCheck = await query("SELECT id FROM hotel_items WHERE sku = $1 AND id != $2;", [cleanSku, itemId]);
      if (skuCheck.rows.length > 0) throw new Error(`SKU '${cleanSku}' is already taken.`);
    }

    const cleanName = data.name !== undefined ? data.name.trim() : existing.name;
    const desc = data.description !== undefined ? (data.description ? data.description.trim() : null) : existing.description;
    const pPrice = data.purchasePrice !== undefined ? toNum(data.purchasePrice) : (data.purchase_price !== undefined ? toNum(data.purchase_price) : toNum(existing.purchase_price));
    const sPrice = data.sellingPrice !== undefined ? toNum(data.sellingPrice) : (data.selling_price !== undefined ? toNum(data.selling_price) : toNum(existing.selling_price));
    const minStock = data.minStockLevel !== undefined ? Math.max(0, parseInt(data.minStockLevel, 10)) : (data.min_stock_level !== undefined ? Math.max(0, parseInt(data.min_stock_level, 10)) : existing.min_stock_level);
    const unit = data.unit !== undefined ? data.unit : existing.unit;
    const status = data.status !== undefined ? data.status : existing.status;

    if (pPrice < 0 || sPrice < 0) {
      throw new Error("Prices cannot be negative.");
    }

    const updateSql = `
      UPDATE hotel_items
      SET category_id = $1, name = $2, sku = $3, description = $4,
          purchase_price = $5, selling_price = $6, min_stock_level = $7,
          unit = $8, status = $9, updated_at = CURRENT_TIMESTAMP
      WHERE id = $10
      RETURNING *;
    `;
    const res = await query(updateSql, [
      catId,
      cleanName,
      cleanSku,
      desc,
      pPrice,
      sPrice,
      minStock,
      unit,
      status,
      itemId,
    ]);
    return res.rows[0];
  },

  async deleteItem(id) {
    const itemId = parseInt(id, 10);
    const existing = await this.getItemById(itemId);
    if (!existing) {
      throw new Error(`Item #${id} not found.`);
    }

    // Preserve audit and billing integrity by soft-deleting (deactivating) if referenced in movements or invoices
    const movCheck = await query("SELECT COUNT(*)::int AS count FROM inventory_movements WHERE item_id = $1;", [itemId]);
    const invCheck = await query("SELECT COUNT(*)::int AS count FROM invoice_items WHERE item_id = $1;", [itemId]);
    const hasHistory = (movCheck.rows[0]?.count || 0) > 0 || (invCheck.rows[0]?.count || 0) > 0;

    if (hasHistory) {
      const res = await query(
        "UPDATE hotel_items SET status = 'inactive', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;",
        [itemId]
      );
      return { ...res.rows[0], softDeleted: true };
    }

    const res = await query("DELETE FROM hotel_items WHERE id = $1 RETURNING *;", [itemId]);
    return { ...res.rows[0], softDeleted: false };
  },

  // =========================================================================
  // 3. HOTEL SERVICES
  // =========================================================================

  async getServices({ search, status } = {}) {
    let sql = `
      SELECT 
        s.*,
        COUNT(ii.id)::int AS times_billed,
        COALESCE(SUM(ii.total_amount), 0)::numeric AS total_revenue
      FROM hotel_services s
      LEFT JOIN invoice_items ii ON s.id = ii.service_id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== "all") {
      params.push(status.toLowerCase().trim());
      sql += ` AND s.status = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (s.name ILIKE $${params.length} OR s.description ILIKE $${params.length})`;
    }

    sql += " GROUP BY s.id ORDER BY s.name ASC;";
    const res = await query(sql, params);
    return res.rows;
  },

  async getServiceById(id) {
    const res = await query("SELECT * FROM hotel_services WHERE id = $1;", [parseInt(id, 10)]);
    return res.rows[0] || null;
  },

  async createService(data) {
    const name = data.name || data.service_name || data.serviceName;
    const description = data.description;
    const servicePrice = data.servicePrice !== undefined ? data.servicePrice : data.service_price;
    const taxRate = data.taxRate !== undefined ? data.taxRate : (data.tax_rate !== undefined ? data.tax_rate : 0.0);
    const status = data.status || "active";

    if (!name || !name.trim()) throw new Error("Service name is required.");
    const price = toNum(servicePrice);
    const tax = toNum(taxRate);

    if (price < 0) throw new Error("Service price cannot be negative.");
    if (tax < 0 || tax > 100) throw new Error("Applicable tax rate must be between 0% and 100%.");

    const cleanName = name.trim();
    const dup = await query("SELECT id FROM hotel_services WHERE name ILIKE $1;", [cleanName]);
    if (dup.rows.length > 0) {
      throw new Error(`Hotel service with name '${cleanName}' already exists.`);
    }

    const sql = `
      INSERT INTO hotel_services (name, description, service_price, tax_rate, status, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *;
    `;
    const res = await query(sql, [cleanName, description ? description.trim() : null, price, tax, status || "active"]);
    return res.rows[0];
  },

  async updateService(id, data) {
    const sId = parseInt(id, 10);
    const existing = await this.getServiceById(sId);
    if (!existing) throw new Error(`Service #${id} not found.`);

    const name = data.name || data.service_name || data.serviceName;
    const description = data.description;
    const servicePrice = data.servicePrice !== undefined ? data.servicePrice : data.service_price;
    const taxRate = data.taxRate !== undefined ? data.taxRate : data.tax_rate;
    const status = data.status;

    let cleanName = existing.name;
    if (name && name.trim()) {
      cleanName = name.trim();
      const dup = await query("SELECT id FROM hotel_services WHERE name ILIKE $1 AND id != $2;", [cleanName, sId]);
      if (dup.rows.length > 0) throw new Error(`Service name '${cleanName}' already exists.`);
    }

    const price = servicePrice !== undefined ? toNum(servicePrice) : toNum(existing.service_price);
    const tax = taxRate !== undefined ? toNum(taxRate) : toNum(existing.tax_rate);
    const desc = description !== undefined ? (description ? description.trim() : null) : existing.description;
    const cleanStatus = status !== undefined ? status : existing.status;

    if (price < 0) throw new Error("Service price cannot be negative.");
    if (tax < 0 || tax > 100) throw new Error("Tax rate must be between 0% and 100%.");

    const sql = `
      UPDATE hotel_services
      SET name = $1, description = $2, service_price = $3, tax_rate = $4, status = $5, updated_at = CURRENT_TIMESTAMP
      WHERE id = $6
      RETURNING *;
    `;
    const res = await query(sql, [cleanName, desc, price, tax, cleanStatus, sId]);
    return res.rows[0];
  },

  async deleteService(id) {
    const sId = parseInt(id, 10);
    const existing = await this.getServiceById(sId);
    if (!existing) throw new Error(`Service #${id} not found.`);

    const billCheck = await query("SELECT COUNT(*)::int AS count FROM invoice_items WHERE service_id = $1;", [sId]);
    if (billCheck.rows[0]?.count > 0) {
      const res = await query(
        "UPDATE hotel_services SET status = 'inactive', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *;",
        [sId]
      );
      return { ...res.rows[0], softDeleted: true };
    }

    const res = await query("DELETE FROM hotel_services WHERE id = $1 RETURNING *;", [sId]);
    return { ...res.rows[0], softDeleted: false };
  },

  // =========================================================================
  // 4. INVENTORY STOCK OPERATIONS (STOCK IN / OUT / ADJUST)
  // =========================================================================

  /**
   * Stock purchase / Stock In
   */
  async stockIn(data, extraUserId) {
    const itemId = data.itemId || data.item_id;
    const quantity = data.quantity;
    const unitPrice = data.unitPrice !== undefined ? data.unitPrice : data.unit_price;
    const referenceNo = data.referenceNo || data.reference_no;
    const reason = data.reason;
    const userId = data.userId || data.user_id || extraUserId;

    const itId = parseInt(itemId, 10);
    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty <= 0) {
      throw new Error("Stock In quantity must be a positive integer greater than zero.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Lock row for update
      const itemRes = await client.query("SELECT * FROM hotel_items WHERE id = $1 FOR UPDATE;", [itId]);
      const item = itemRes.rows[0];
      if (!item) throw new Error(`Item #${itId} not found.`);

      const prevStock = item.current_stock;
      const newStock = prevStock + qty;
      const uPrice = unitPrice !== undefined ? toNum(unitPrice) : toNum(item.purchase_price);

      // Update item stock and optionally purchase price
      await client.query(
        "UPDATE hotel_items SET current_stock = $1, purchase_price = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3;",
        [newStock, uPrice > 0 ? uPrice : item.purchase_price, itId]
      );

      // Record movement
      const movRes = await client.query(
        `INSERT INTO inventory_movements (
          item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason, authorized_by
        )
        VALUES ($1, 'purchase_in', $2, $3, $4, $5, $6, $7, $8)
        RETURNING *;`,
        [
          itId,
          qty,
          uPrice,
          prevStock,
          newStock,
          referenceNo ? referenceNo.trim() : "PO-INBOUND",
          reason ? reason.trim() : "Stock purchase receipt",
          userId || null,
        ]
      );

      await client.query("COMMIT");
      return {
        ...movRes.rows[0],
        current_stock: newStock,
        movement: movRes.rows[0],
        item: { ...item, current_stock: newStock, purchase_price: uPrice > 0 ? uPrice : item.purchase_price },
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Stock issue / Stock Out (Internal hotel consumption or department issue)
   */
  async stockOut(data, extraUserId) {
    const itemId = data.itemId || data.item_id;
    const quantity = data.quantity;
    const referenceNo = data.referenceNo || data.reference_no;
    const reason = data.reason;
    const userId = data.userId || data.user_id || extraUserId;

    const itId = parseInt(itemId, 10);
    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty <= 0) {
      throw new Error("Stock Out quantity must be a positive integer greater than zero.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const itemRes = await client.query("SELECT * FROM hotel_items WHERE id = $1 FOR UPDATE;", [itId]);
      const item = itemRes.rows[0];
      if (!item) throw new Error(`Item #${itId} not found.`);

      const prevStock = item.current_stock;
      if (prevStock < qty) {
        throw new Error(
          `Cannot issue ${qty} unit(s) of '${item.name}' (${item.sku}): Insufficient stock. Only ${prevStock} available. Negative stock is strictly prohibited.`
        );
      }

      const newStock = prevStock - qty;

      await client.query(
        "UPDATE hotel_items SET current_stock = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;",
        [newStock, itId]
      );

      const movRes = await client.query(
        `INSERT INTO inventory_movements (
          item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason, authorized_by
        )
        VALUES ($1, 'issue_out', $2, $3, $4, $5, $6, $7, $8)
        RETURNING *;`,
        [
          itId,
          qty,
          item.purchase_price,
          prevStock,
          newStock,
          referenceNo ? referenceNo.trim() : "REQ-OUT",
          reason ? reason.trim() : "Internal department issue",
          userId || null,
        ]
      );

      await client.query("COMMIT");
      return {
        ...movRes.rows[0],
        current_stock: newStock,
        movement: movRes.rows[0],
        item: { ...item, current_stock: newStock },
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Manual Stock Adjustment with mandatory audit reason
   */
  async stockAdjust(data, extraUserId) {
    const itemId = data.itemId || data.item_id;
    const adjustmentType = data.adjustmentType || data.adjustment_type;
    const quantity = data.quantity;
    const reason = data.reason;
    const referenceNo = data.referenceNo || data.reference_no;
    const userId = data.userId || data.user_id || extraUserId;

    const itId = parseInt(itemId, 10);
    const qty = parseInt(quantity, 10);
    const type = (adjustmentType || "").toLowerCase().trim();

    if (!["add", "subtract"].includes(type)) {
      throw new Error("Adjustment type must be either 'add' or 'subtract'.");
    }
    if (isNaN(qty) || qty <= 0) {
      throw new Error("Adjustment quantity must be greater than zero.");
    }
    if (!reason || !reason.trim()) {
      throw new Error("Mandatory reason required for manual inventory adjustments.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const itemRes = await client.query("SELECT * FROM hotel_items WHERE id = $1 FOR UPDATE;", [itId]);
      const item = itemRes.rows[0];
      if (!item) throw new Error(`Item #${itId} not found.`);

      const prevStock = item.current_stock;
      let newStock = prevStock;

      if (type === "add") {
        newStock = prevStock + qty;
      } else {
        if (prevStock < qty) {
          throw new Error(
            `Cannot adjust stock downwards by ${qty}: Item only has ${prevStock} units in stock. Negative stock is strictly prohibited.`
          );
        }
        newStock = prevStock - qty;
      }

      await client.query(
        "UPDATE hotel_items SET current_stock = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;",
        [newStock, itId]
      );

      const movType = type === "add" ? "adjustment_add" : "adjustment_sub";
      const movRes = await client.query(
        `INSERT INTO inventory_movements (
          item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason, authorized_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *;`,
        [itId, movType, qty, item.purchase_price, prevStock, newStock, referenceNo ? referenceNo.trim() : "AUDIT-ADJ", reason.trim(), userId || null]
      );

      await client.query("COMMIT");
      return {
        ...movRes.rows[0],
        current_stock: newStock,
        movement: movRes.rows[0],
        item: { ...item, current_stock: newStock },
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Get all inventory movements with item and user details
   */
  async getMovements({ itemId, movementType, startDate, endDate, page = 1, limit = 50 } = {}) {
    let baseSql = `
      FROM inventory_movements m
      JOIN hotel_items i ON m.item_id = i.id
      JOIN item_categories c ON i.category_id = c.id
      LEFT JOIN users u ON m.authorized_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (itemId) {
      params.push(parseInt(itemId, 10));
      baseSql += ` AND m.item_id = $${params.length}`;
    }

    if (movementType && movementType !== "all") {
      params.push(movementType.toLowerCase().trim());
      baseSql += ` AND m.movement_type = $${params.length}`;
    }

    if (startDate) {
      params.push(startDate);
      baseSql += ` AND m.created_at >= $${params.length}::timestamp`;
    }

    if (endDate) {
      params.push(endDate);
      baseSql += ` AND m.created_at <= $${params.length}::timestamp`;
    }

    const countRes = await query(`SELECT COUNT(*)::int AS total ${baseSql}`, params);
    const totalCount = countRes.rows[0]?.total || 0;

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (p - 1) * l;

    const selectSql = `
      SELECT 
        m.*,
        i.name AS item_name,
        i.sku AS item_sku,
        i.unit AS item_unit,
        c.name AS category_name,
        u.full_name AS authorized_user
      ${baseSql}
      ORDER BY m.created_at DESC
      LIMIT ${l} OFFSET ${offset};
    `;
    const res = await query(selectSql, params);

    return {
      movements: res.rows,
      pagination: {
        total: totalCount,
        page: p,
        limit: l,
        totalPages: Math.ceil(totalCount / l) || 1,
      },
    };
  },

  /**
   * Low Stock Items Alert List
   */
  async getLowStockAlerts() {
    const sql = `
      SELECT 
        i.*,
        c.name AS category_name,
        (i.min_stock_level - i.current_stock) AS shortage_quantity,
        (i.min_stock_level - i.current_stock) AS deficit
      FROM hotel_items i
      JOIN item_categories c ON i.category_id = c.id
      WHERE i.current_stock <= i.min_stock_level AND i.status = 'active'
      ORDER BY i.current_stock ASC, i.name ASC;
    `;
    const res = await query(sql);
    return res.rows;
  },

  // =========================================================================
  // 5. GUEST BILLING INTEGRATION
  // =========================================================================

  /**
   * Catalog of active items and services for quick billing lookup
   */
  async getBillableCatalog() {
    const itemsRes = await query(`
      SELECT i.id, i.name, i.sku, i.selling_price AS price, i.current_stock, i.unit, c.name AS category
      FROM hotel_items i
      JOIN item_categories c ON i.category_id = c.id
      WHERE i.status = 'active' AND i.current_stock > 0
      ORDER BY c.name ASC, i.name ASC;
    `);

    const servicesRes = await query(`
      SELECT s.id, s.name, s.service_price AS price, s.tax_rate, 'Service' AS category
      FROM hotel_services s
      WHERE s.status = 'active'
      ORDER BY s.name ASC;
    `);

    return {
      items: itemsRes.rows,
      services: servicesRes.rows,
    };
  },

  /**
   * Add Item or Service line item to a guest invoice with safe stock deduction
   */
  async addItemToInvoice(arg1, arg2, arg3) {
    let params = {};
    if (typeof arg1 === "object" && arg1 !== null) {
      params = { ...arg1 };
      if (arg2) params.userId = arg2;
    } else {
      params = { ...(arg2 || {}), invoiceId: arg1, userId: arg3 || arg2?.userId };
    }

    const invId = parseInt(params.invoiceId || params.invoice_id, 10);
    const qty = parseFloat(params.quantity);
    const type = (params.itemType || params.item_type || "").toLowerCase().trim();
    const itemId = params.itemId || params.item_id;
    const serviceId = params.serviceId || params.service_id;
    const customPrice = params.customPrice !== undefined ? params.customPrice : (params.unit_price !== undefined ? params.unit_price : params.unitPrice);
    const customTaxRate = params.customTaxRate !== undefined ? params.customTaxRate : (params.tax_rate !== undefined ? params.tax_rate : params.taxRate);
    const userId = params.userId || params.user_id;

    if (!["item", "service"].includes(type)) {
      throw new Error("Item type must be either 'item' or 'service'.");
    }
    if (isNaN(qty) || qty <= 0) {
      throw new Error("Quantity must be a positive number greater than zero.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Lock invoice
      const invRes = await client.query("SELECT * FROM invoices WHERE id = $1 FOR UPDATE;", [invId]);
      const invoice = invRes.rows[0];
      if (!invoice) throw new Error(`Invoice #${invId} not found.`);

      // Disallow modifications on finalized 'paid' invoices
      if (invoice.payment_status === "paid") {
        throw new Error(
          `Cannot add bill items to Invoice #${invId} (${invoice.invoice_number}): Invoice is already marked as 'paid'. Finalized invoices cannot be modified silently.`
        );
      }

      let lineName = "";
      let unitPrice = 0.0;
      let taxRate = 0.0;
      let itId = null;
      let sId = null;
      let isStockDeducted = false;

      if (type === "item") {
        itId = parseInt(itemId, 10);
        if (isNaN(itId)) throw new Error("Item ID is required for hotel item line item.");

        // Lock item row
        const itemRes = await client.query("SELECT * FROM hotel_items WHERE id = $1 FOR UPDATE;", [itId]);
        const item = itemRes.rows[0];
        if (!item) throw new Error(`Hotel item #${itId} not found.`);
        if (item.status !== "active") throw new Error(`Hotel item '${item.name}' is inactive.`);

        // Deduct inventory
        const intQty = Math.ceil(qty);
        if (item.current_stock < intQty) {
          throw new Error(
            `Insufficient stock for item '${item.name}': Required ${intQty}, available ${item.current_stock}. Stock cannot be negative.`
          );
        }

        const newStock = item.current_stock - intQty;
        await client.query(
          "UPDATE hotel_items SET current_stock = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2;",
          [newStock, itId]
        );

        // Record inventory movement
        await client.query(
          `INSERT INTO inventory_movements (
            item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason, authorized_by
          )
          VALUES ($1, 'guest_billing', $2, $3, $4, $5, $6, $7, $8);`,
          [
            itId,
            intQty,
            item.selling_price,
            item.current_stock,
            newStock,
            invoice.invoice_number,
            `Billed to Guest Invoice #${invoice.invoice_number}`,
            userId || null,
          ]
        );

        lineName = item.name;
        unitPrice = customPrice !== undefined ? toNum(customPrice) : toNum(item.selling_price);
        taxRate = customTaxRate !== undefined ? toNum(customTaxRate) : 0.0; // Default 0% or custom GST
        isStockDeducted = true;
      } else {
        sId = parseInt(serviceId, 10);
        if (isNaN(sId)) throw new Error("Service ID is required for service line item.");

        const servRes = await client.query("SELECT * FROM hotel_services WHERE id = $1;", [sId]);
        const service = servRes.rows[0];
        if (!service) throw new Error(`Hotel service #${sId} not found.`);
        if (service.status !== "active") throw new Error(`Hotel service '${service.name}' is inactive.`);

        lineName = service.name;
        unitPrice = customPrice !== undefined ? toNum(customPrice) : toNum(service.service_price);
        taxRate = customTaxRate !== undefined ? toNum(customTaxRate) : toNum(service.tax_rate);
        isStockDeducted = false;
      }

      const subtotal = toNum(unitPrice * qty);
      const taxAmount = toNum((subtotal * taxRate) / 100);
      const totalAmount = toNum(subtotal + taxAmount);

      // Insert line item
      const insertLineSql = `
        INSERT INTO invoice_items (
          invoice_id, item_type, item_id, service_id, name, quantity, unit_price,
          tax_rate, tax_amount, subtotal, total_amount, is_stock_deducted, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP)
        RETURNING *;
      `;
      const lineRes = await client.query(insertLineSql, [
        invId,
        type,
        itId,
        sId,
        lineName,
        qty,
        unitPrice,
        taxRate,
        taxAmount,
        subtotal,
        totalAmount,
        isStockDeducted,
      ]);
      const createdLineItem = lineRes.rows[0];

      // Update parent invoice subtotal, tax_amount, total_amount, and payment_status
      const newSubtotal = toNum(parseFloat(invoice.subtotal) + subtotal);
      const newTaxAmount = toNum(parseFloat(invoice.tax_amount) + taxAmount);
      const discount = toNum(parseFloat(invoice.discount_amount) || 0);
      const newTotalAmount = toNum(Math.max(0, newSubtotal + newTaxAmount - discount));

      // Reconcile payments
      const payQuery = await client.query(
        "SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payments WHERE reservation_id = $1 AND payment_status = 'completed';",
        [invoice.reservation_id]
      );
      const totalPaid = toNum(payQuery.rows[0].total_paid || 0);

      let newStatus = "unpaid";
      if (totalPaid >= newTotalAmount && newTotalAmount > 0) {
        newStatus = "paid";
      } else if (totalPaid > 0) {
        newStatus = "partial";
      }

      const updateInvSql = `
        UPDATE invoices
        SET subtotal = $1, tax_amount = $2, total_amount = $3, payment_status = $4
        WHERE id = $5
        RETURNING *;
      `;
      const updatedInvRes = await client.query(updateInvSql, [newSubtotal, newTaxAmount, newTotalAmount, newStatus, invId]);

      await client.query("COMMIT");
      return {
        lineItem: createdLineItem,
        invoiceItem: createdLineItem,
        invoice: updatedInvRes.rows[0],
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Fetch line items for an invoice
   */
  async getInvoiceItems(invoiceId) {
    const sql = `
      SELECT ii.*, i.sku, i.unit
      FROM invoice_items ii
      LEFT JOIN hotel_items i ON ii.item_id = i.id
      WHERE ii.invoice_id = $1
      ORDER BY ii.created_at ASC;
    `;
    const res = await query(sql, [parseInt(invoiceId, 10)]);
    return res.rows;
  },

  // =========================================================================
  // 6. DASHBOARD STATISTICS
  // =========================================================================

  async getStats() {
    // 1. Total Active Items
    const itemsCountRes = await query("SELECT COUNT(*)::int AS count FROM hotel_items WHERE status = 'active';");
    const totalActiveItems = itemsCountRes.rows[0]?.count || 0;

    // 2. Total Active Services
    const servicesCountRes = await query("SELECT COUNT(*)::int AS count FROM hotel_services WHERE status = 'active';");
    const totalActiveServices = servicesCountRes.rows[0]?.count || 0;

    // 3. Total Stock Value
    const stockValRes = await query("SELECT COALESCE(SUM(current_stock * purchase_price), 0)::numeric AS total_cost_value FROM hotel_items;");
    const totalStockValue = toNum(stockValRes.rows[0]?.total_cost_value);

    // 4. Low Stock Items Count
    const lowStockRes = await query("SELECT COUNT(*)::int AS count FROM hotel_items WHERE current_stock <= min_stock_level AND status = 'active';");
    const lowStockItems = lowStockRes.rows[0]?.count || 0;

    // 5. Today's Item Sales from guest billing
    const itemSalesRes = await query(`
      SELECT COALESCE(SUM(total_amount), 0)::numeric AS today_sales
      FROM invoice_items
      WHERE item_type = 'item' AND created_at >= CURRENT_DATE;
    `);
    const todayItemSales = toNum(itemSalesRes.rows[0]?.today_sales);

    // 6. Today's Service Sales
    const servSalesRes = await query(`
      SELECT COALESCE(SUM(total_amount), 0)::numeric AS today_sales
      FROM invoice_items
      WHERE item_type = 'service' AND created_at >= CURRENT_DATE;
    `);
    const todayServiceSales = toNum(servSalesRes.rows[0]?.today_sales);

    return {
      totalActiveItems,
      activeItemsCount: totalActiveItems,
      totalActiveServices,
      activeServicesCount: totalActiveServices,
      totalStockValue,
      totalStockValuation: totalStockValue,
      lowStockItems,
      lowStockCount: lowStockItems,
      todayItemSales,
      todayServiceSales,
    };
  },
};

module.exports = Inventory;
