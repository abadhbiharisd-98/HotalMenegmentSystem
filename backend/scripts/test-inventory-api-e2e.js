/**
 * ====================================================================
 * GITA DEVI HOTEL — INVENTORY & SERVICES MODULE LIVE HTTP E2E AUDIT TEST
 * ====================================================================
 * Validates the 4 reported issues directly over HTTP against backend API:
 * 1. Hotel Items – Create, Read, Update, Delete with snake_case & camelCase payloads
 * 2. Categories – Create, Read, Update, Delete with uniqueness enforcement
 * 3. Hotel Services – Create, Read, Update, Delete with tax rate & prices
 * 4. Stock Movements – Stock IN, Stock OUT, Stock Adjust, Movement History,
 *    and Negative Stock Prevention.
 * ====================================================================
 */

require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api/inventory';

let adminToken = '';
let testCategoryId = null;
let testItemId = null;
let testServiceId = null;
const createdCategoryIds = [];
const createdItemIds = [];
const createdServiceIds = [];

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedCount++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failedCount++;
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function runE2ETests() {
  console.log('========================================================================');
  console.log('STARTING LIVE HTTP E2E TEST: HOTEL ITEMS, SERVICES & INVENTORY');
  console.log('========================================================================\n');

  try {
    // Setup Admin Token
    const adminUser = await pool.query("SELECT * FROM users WHERE role = 'admin' LIMIT 1;");
    let admin = adminUser.rows[0];
    if (!admin) {
      const anyUser = await pool.query('SELECT * FROM users LIMIT 1;');
      admin = anyUser.rows[0];
    }
    adminToken = generateToken({
      id: admin.id,
      email: admin.email,
      role: admin.role,
      fullName: admin.full_name,
    });
    console.log(`Authorized admin token generated for: ${admin.email}\n`);

    // ----------------------------------------------------------------
    // SECTION 1: CATEGORIES CRUD & VALIDATION
    // ----------------------------------------------------------------
    console.log('--- SECTION 1: CATEGORY MANAGEMENT ---');

    // 1.1 Create Category (Frontend payload: { name, description })
    const uniqueSuffix = Date.now().toString().slice(-6);
    const catPayload = {
      name: `Luxury Toiletries ${uniqueSuffix}`,
      description: 'Premium bathroom amenities for hotel suites',
    };
    const createCatRes = await request('/categories', {
      method: 'POST',
      body: catPayload,
    });

    assert(createCatRes.status === 201, `Create category returned 201 Created (Got: ${createCatRes.status})`);
    assert(createCatRes.data.success === true, 'Response has success=true');
    assert(createCatRes.data.data?.id, 'Created category has a valid ID');
    testCategoryId = createCatRes.data.data.id;
    createdCategoryIds.push(testCategoryId);

    // 1.2 Duplicate Category Name Prevention
    const dupCatRes = await request('/categories', {
      method: 'POST',
      body: catPayload,
    });
    assert(dupCatRes.status === 409 || dupCatRes.status === 400, `Duplicate category rejected with 409 Conflict (Got: ${dupCatRes.status})`);

    // 1.3 Read All Categories
    const getCatsRes = await request('/categories');
    assert(getCatsRes.status === 200, 'GET /categories returned 200 OK');
    assert(Array.isArray(getCatsRes.data.data), 'GET /categories returns an array');
    const foundCat = getCatsRes.data.data.find((c) => c.id === testCategoryId);
    assert(!!foundCat, 'Newly created category is present in GET /categories list');

    // 1.4 Update Category
    const updateCatRes = await request(`/categories/${testCategoryId}`, {
      method: 'PUT',
      body: { name: `Luxury Toiletries Updated ${uniqueSuffix}`, description: 'Updated description' },
    });
    assert(updateCatRes.status === 200, 'PUT /categories/:id returned 200 OK');
    assert(updateCatRes.data.data.name.includes('Updated'), 'Category name successfully updated');

    // ----------------------------------------------------------------
    // SECTION 2: HOTEL ITEMS MANAGEMENT (Testing snake_case frontend payload)
    // ----------------------------------------------------------------
    console.log('\n--- SECTION 2: HOTEL ITEMS MANAGEMENT ---');

    // 2.1 Create Item with snake_case keys (category_id, purchase_price, selling_price, current_stock, min_stock_level)
    const itemSku = `SKU-E2E-${uniqueSuffix}`;
    const itemPayload = {
      name: `Organic Herbal Shampoo 50ml ${uniqueSuffix}`,
      sku: itemSku,
      category_id: testCategoryId,
      description: 'Organic guest shampoo',
      purchase_price: 25.0,
      selling_price: 60.0,
      current_stock: 40,
      min_stock_level: 10,
      unit: 'bottle',
    };

    const createItemRes = await request('/items', {
      method: 'POST',
      body: itemPayload,
    });

    assert(createItemRes.status === 201, `Create item with snake_case returned 201 Created (Got: ${createItemRes.status})`);
    assert(createItemRes.data.success === true, 'Response has success=true');
    assert(createItemRes.data.data?.id, 'Created item has a valid ID');
    testItemId = createItemRes.data.data.id;
    createdItemIds.push(testItemId);
    assert(Number(createItemRes.data.data.current_stock) === 40, 'Current stock is initialized to 40');
    assert(createItemRes.data.data.category_id === testCategoryId, 'Category ID correctly associated');

    // 2.2 Duplicate SKU Prevention
    const dupSkuRes = await request('/items', {
      method: 'POST',
      body: itemPayload,
    });
    assert(dupSkuRes.status === 409 || dupSkuRes.status === 400, `Duplicate SKU rejected with 409 Conflict (Got: ${dupSkuRes.status})`);

    // 2.3 Read Items (search and filtering)
    const getItemsRes = await request(`/items?category_id=${testCategoryId}`);
    assert(getItemsRes.status === 200, 'GET /items?category_id=... returned 200 OK');
    const itemsList = getItemsRes.data.data?.items || getItemsRes.data.data;
    assert(Array.isArray(itemsList), 'GET /items returns items array');
    const foundItem = itemsList.find((i) => i.id === testItemId);
    assert(!!foundItem, 'Created item found in filtered query');

    // 2.4 Update Item
    const updateItemRes = await request(`/items/${testItemId}`, {
      method: 'PUT',
      body: {
        name: `Organic Herbal Shampoo 50ml (Enhanced) ${uniqueSuffix}`,
        selling_price: 75.0,
        min_stock_level: 15,
      },
    });
    assert(updateItemRes.status === 200, 'PUT /items/:id returned 200 OK');
    assert(Number(updateItemRes.data.data.selling_price) === 75.0, 'Item selling price updated to ₹75');
    assert(Number(updateItemRes.data.data.min_stock_level) === 15, 'Item min stock level updated to 15');

    // ----------------------------------------------------------------
    // SECTION 3: HOTEL SERVICES MANAGEMENT (Testing snake_case frontend payload)
    // ----------------------------------------------------------------
    console.log('\n--- SECTION 3: HOTEL SERVICES MANAGEMENT ---');

    // 3.1 Create Service (Frontend payload: { service_name, description, service_price, tax_rate })
    const servicePayload = {
      service_name: `Express Dry Cleaning ${uniqueSuffix}`,
      description: 'Same day laundry and dry cleaning for guest apparel',
      service_price: 450.0,
      tax_rate: 18.0,
    };

    const createServiceRes = await request('/services', {
      method: 'POST',
      body: servicePayload,
    });

    assert(createServiceRes.status === 201, `Create service returned 201 Created (Got: ${createServiceRes.status})`);
    assert(createServiceRes.data.success === true, 'Response has success=true');
    assert(createServiceRes.data.data?.id, 'Created service has a valid ID');
    testServiceId = createServiceRes.data.data.id;
    createdServiceIds.push(testServiceId);
    assert(Number(createServiceRes.data.data.service_price) === 450.0, 'Service price is ₹450');
    assert(Number(createServiceRes.data.data.tax_rate) === 18.0, 'Tax rate is 18%');

    // 3.2 Read All Services
    const getServicesRes = await request('/services');
    assert(getServicesRes.status === 200, 'GET /services returned 200 OK');
    const foundService = getServicesRes.data.data.find((s) => s.id === testServiceId);
    assert(!!foundService, 'Newly created service is present in GET /services list');

    // 3.3 Update Service
    const updateServiceRes = await request(`/services/${testServiceId}`, {
      method: 'PUT',
      body: {
        service_price: 500.0,
        tax_rate: 18.0,
      },
    });
    assert(updateServiceRes.status === 200, 'PUT /services/:id returned 200 OK');
    assert(Number(updateServiceRes.data.data.service_price) === 500.0, 'Service price updated to ₹500');

    // ----------------------------------------------------------------
    // SECTION 4: STOCK OPERATIONS & MOVEMENTS HISTORY
    // ----------------------------------------------------------------
    console.log('\n--- SECTION 4: STOCK OPERATIONS & MOVEMENTS ---');

    // 4.1 Stock IN (Frontend endpoint: /stock-in, payload: { item_id, quantity, unit_price, reference_no, reason })
    const stockInPayload = {
      item_id: testItemId,
      quantity: 20,
      unit_price: 25.0,
      reference_no: `PO-E2E-${uniqueSuffix}`,
      reason: 'New batch received from supplier',
    };
    const stockInRes = await request('/stock-in', {
      method: 'POST',
      body: stockInPayload,
    });
    assert(stockInRes.status === 200 || stockInRes.status === 201, `Stock IN returned 201/200 OK (Got: ${stockInRes.status})`);
    const stockAfterIn = Number(stockInRes.data.data?.new_stock ?? stockInRes.data.data?.current_stock);
    assert(stockAfterIn === 60, `Stock IN increased stock from 40 to 60 (Got: ${stockAfterIn})`);

    // 4.2 Stock OUT (Frontend endpoint: /stock-out, payload: { item_id, quantity, reference_no, reason })
    const stockOutPayload = {
      item_id: testItemId,
      quantity: 15,
      reference_no: `ISSUE-E2E-${uniqueSuffix}`,
      reason: 'Issued to 3rd floor housekeeping pantry',
    };
    const stockOutRes = await request('/stock-out', {
      method: 'POST',
      body: stockOutPayload,
    });
    assert(stockOutRes.status === 200 || stockOutRes.status === 201, `Stock OUT returned 201/200 OK (Got: ${stockOutRes.status})`);
    const stockAfterOut = Number(stockOutRes.data.data?.new_stock ?? stockOutRes.data.data?.current_stock);
    assert(stockAfterOut === 45, `Stock OUT decreased stock from 60 to 45 (Got: ${stockAfterOut})`);

    // 4.3 Negative Stock Prevention on Stock OUT
    const overStockOutPayload = {
      item_id: testItemId,
      quantity: 100, // Only 45 available
      reference_no: 'OVER-OUT',
      reason: 'Attempting to issue more than available stock',
    };
    const overStockOutRes = await request('/stock-out', {
      method: 'POST',
      body: overStockOutPayload,
    });
    assert(overStockOutRes.status === 400, `Negative stock on stock OUT rejected with 400 (Got: ${overStockOutRes.status})`);
    assert(overStockOutRes.data.message.includes('Insufficient stock') || overStockOutRes.data.message.includes('Negative stock'), 'Error message specifically highlights insufficient/negative stock');

    // 4.4 Stock Adjust (Frontend endpoint: /adjust, payload: { item_id, adjustment_type, quantity, reason, reference_no })
    const adjustPayload = {
      item_id: testItemId,
      adjustment_type: 'add',
      quantity: 5,
      reason: 'Physical count audit found extra units',
      reference_no: `ADJ-AUDIT-${uniqueSuffix}`,
    };
    const adjustRes = await request('/adjust', {
      method: 'POST',
      body: adjustPayload,
    });
    assert(adjustRes.status === 200 || adjustRes.status === 201, `Stock Adjust returned 201/200 OK (Got: ${adjustRes.status})`);
    const stockAfterAdj = Number(adjustRes.data.data?.new_stock ?? adjustRes.data.data?.current_stock);
    assert(stockAfterAdj === 50, `Stock adjust increased stock from 45 to 50 (Got: ${stockAfterAdj})`);

    // 4.5 Negative Stock Prevention on Stock Adjust
    const overAdjustPayload = {
      item_id: testItemId,
      adjustment_type: 'subtract',
      quantity: 999,
      reason: 'Attempting excessive downwards adjustment',
    };
    const overAdjustRes = await request('/adjust', {
      method: 'POST',
      body: overAdjustPayload,
    });
    assert(overAdjustRes.status === 400, `Negative stock on stock adjust rejected with 400 (Got: ${overAdjustRes.status})`);

    // 4.6 Verify Movement History in PostgreSQL via API
    const movementsRes = await request(`/movements?item_id=${testItemId}`);
    assert(movementsRes.status === 200, 'GET /movements?item_id=... returned 200 OK');
    const movements = movementsRes.data.data?.movements || movementsRes.data.data;
    assert(Array.isArray(movements), 'Movements response is an array');
    assert(movements.length >= 4, `Found ${movements.length} logged movements for this item (expected >= 4)`);

    const hasPurchaseIn = movements.some((m) => m.movement_type === 'purchase_in' && Number(m.quantity) === 20);
    const hasInitialPurchaseIn = movements.some((m) => m.movement_type === 'purchase_in' && Number(m.quantity) === 40);
    const hasIssue = movements.some((m) => m.movement_type === 'issue_out' && Number(m.quantity) === 15);
    const hasAdjustment = movements.some((m) => m.movement_type === 'adjustment_add' && Number(m.quantity) === 5);

    assert(hasInitialPurchaseIn, 'Movement history includes initial stock ("purchase_in" qty 40)');
    assert(hasPurchaseIn, 'Movement history includes Stock IN ("purchase_in" qty 20)');
    assert(hasIssue, 'Movement history includes Stock OUT ("issue_out" qty 15)');
    assert(hasAdjustment, 'Movement history includes Stock Adjust ("adjustment_add" qty 5)');

    // ----------------------------------------------------------------
    // SECTION 5: DELETE OPERATIONS & INTEGRITY CONSTRAINTS
    // ----------------------------------------------------------------
    console.log('\n--- SECTION 5: DELETE OPERATIONS & CONSTRAINTS ---');

    // 5.1 Service Deletion
    const delServiceRes = await request(`/services/${testServiceId}`, {
      method: 'DELETE',
    });
    assert(delServiceRes.status === 200, 'DELETE /services/:id returned 200 OK');

    // 5.2 Category with Items Protection
    const delCatWithItemRes = await request(`/categories/${testCategoryId}`, {
      method: 'DELETE',
    });
    assert(delCatWithItemRes.status === 400, 'Deleting category with active items is protected and returns 400');

    // 5.3 Item Soft-Deactivation when historical movements exist
    const delItemRes = await request(`/items/${testItemId}`, {
      method: 'DELETE',
    });
    assert(delItemRes.status === 200, `DELETE /items/:id with history returned 200 OK (Got: ${delItemRes.status})`);
    assert(delItemRes.data.data?.status === 'inactive', 'Item with historical movements was deactivated (status=inactive)');

    // 5.4 Item Hard-Deletion when zero movements exist
    const emptyCatRes = await request('/categories', {
      method: 'POST',
      body: { name: `Empty Cat ${uniqueSuffix}`, description: 'For delete test' },
    });
    assert(emptyCatRes.status === 201, 'Created temporary category for delete test');
    const emptyCatId = emptyCatRes.data.data.id;
    createdCategoryIds.push(emptyCatId);

    const zeroStockItemRes = await request('/items', {
      method: 'POST',
      body: {
        name: `Zero Stock Item ${uniqueSuffix}`,
        sku: `SKU-ZERO-${uniqueSuffix}`,
        category_id: emptyCatId,
        purchase_price: 10,
        selling_price: 20,
        current_stock: 0,
        min_stock_level: 2,
      },
    });
    assert(zeroStockItemRes.status === 201, 'Created zero-movement item for hard delete test');
    const zeroItemId = zeroStockItemRes.data.data.id;
    createdItemIds.push(zeroItemId);

    const hardDelItemRes = await request(`/items/${zeroItemId}`, {
      method: 'DELETE',
    });
    assert(hardDelItemRes.status === 200, 'DELETE /items/:id without movements returned 200 OK');

    // 5.5 Empty Category Deletion
    const delEmptyCatRes = await request(`/categories/${emptyCatId}`, {
      method: 'DELETE',
    });
    assert(delEmptyCatRes.status === 200, 'DELETE empty /categories/:id returned 200 OK');

    console.log('\n========================================================================');
    console.log(`E2E AUDIT RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('Test execution aborted due to error:', err.message);
  } finally {
    // Clean up any remaining test records in DB safely
    for (const id of createdItemIds) {
      await pool.query('DELETE FROM inventory_movements WHERE item_id = $1', [id]).catch(() => {});
      await pool.query('DELETE FROM hotel_items WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdCategoryIds) {
      await pool.query('DELETE FROM item_categories WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdServiceIds) {
      await pool.query('DELETE FROM hotel_services WHERE id = $1', [id]).catch(() => {});
    }
    await pool.end();
  }
}

runE2ETests();
