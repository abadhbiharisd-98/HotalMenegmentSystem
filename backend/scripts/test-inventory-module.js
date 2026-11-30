/**
 * Comprehensive Integration Test Suite: Hotel Items, Services & Inventory Management Module
 * GITA DEVI HOTEL MANAGEMENT SYSTEM
 */
require('dotenv').config({ path: __dirname + '/../.env' })
const { pool } = require('../config/db')
const inventoryModel = require('../models/inventoryModel')
const invoiceModel = require('../models/invoiceModel')

let passedTests = 0
let failedTests = 0

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`)
    passedTests++
  } else {
    console.error(`  ✗ FAIL: ${message}`)
    failedTests++
  }
}

async function runInventoryTests() {
  console.log('========================================================================')
  console.log('STARTING INTEGRATION TESTS: HOTEL ITEMS, SERVICES & INVENTORY MODULE')
  console.log('========================================================================\n')

  // Keep track of created test IDs for safe cleanup
  const cleanupIds = {
    categoryIds: [],
    itemIds: [],
    serviceIds: [],
    movementIds: [],
    invoiceItemIds: [],
    invoiceIds: [],
    reservationIds: [],
    guestIds: [],
    roomIds: [],
  }

  // Fetch or create an admin user for audit trail
  const userRes = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
  const adminUserId = userRes.rows[0]?.id || null

  try {
    // -------------------------------------------------------------------------
    // TEST 1: CATEGORY MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: ITEM CATEGORY CRUD & VALIDATION ---')
    const testCatName = `TEST_CAT_${Date.now()}`
    const createdCat = await inventoryModel.createCategory({
      name: testCatName,
      description: 'Test Category for automated suite',
      status: 'active',
    })
    cleanupIds.categoryIds.push(createdCat.id)
    assert(createdCat && createdCat.id, 'Category created with valid ID')
    assert(createdCat.name === testCatName, 'Category name matches input')

    // Duplicate Category Name rejection
    try {
      await inventoryModel.createCategory({
        name: testCatName,
        description: 'Duplicate should fail',
      })
      assert(false, 'Duplicate category name must throw error')
    } catch (err) {
      assert(err.message.includes('already exists'), 'Duplicate category name correctly rejected')
    }

    // Read Categories
    const allCategories = await inventoryModel.getCategories()
    assert(allCategories.length > 0, `Fetched ${allCategories.length} categories`)

    // Update Category
    const updatedCat = await inventoryModel.updateCategory(createdCat.id, {
      name: `${testCatName}_UPDATED`,
      description: 'Updated description',
      status: 'active',
    })
    assert(updatedCat.name === `${testCatName}_UPDATED`, 'Category updated successfully')

    // -------------------------------------------------------------------------
    // TEST 2: HOTEL ITEMS CRUD & VALIDATIONS
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: HOTEL ITEMS MANAGEMENT & SKU UNIQUENESS ---')
    const testSku = `SKU-TEST-${Date.now().toString().slice(-6)}`
    const createdItem = await inventoryModel.createItem({
      category_id: createdCat.id,
      name: 'Luxury Test Shampoo 100ml',
      sku: testSku,
      description: 'Premium organic hotel shampoo',
      purchase_price: 45.0,
      selling_price: 120.0,
      current_stock: 50,
      min_stock_level: 10,
      unit: 'bottle',
      status: 'active',
    }, adminUserId)
    cleanupIds.itemIds.push(createdItem.id)
    assert(createdItem && createdItem.id, 'Hotel Item created with ID')
    assert(createdItem.sku === testSku, 'Item SKU saved properly')
    assert(Number(createdItem.current_stock) === 50, 'Initial stock is 50')

    // Verify initial stock movement logged
    const initialMovementRes = await pool.query(
      "SELECT * FROM inventory_movements WHERE item_id = $1 AND movement_type = 'purchase_in'",
      [createdItem.id]
    )
    assert(initialMovementRes.rows.length === 1, 'Initial stock movement automatically logged')
    assert(Number(initialMovementRes.rows[0].quantity) === 50, 'Movement quantity is 50')

    // Duplicate SKU rejection
    try {
      await inventoryModel.createItem({
        category_id: createdCat.id,
        name: 'Duplicate SKU item',
        sku: testSku,
        purchase_price: 10,
        selling_price: 20,
      })
      assert(false, 'Duplicate SKU must throw error')
    } catch (err) {
      assert(err.message.includes('already exists'), 'Duplicate SKU correctly rejected')
    }

    // Negative price validation
    try {
      await inventoryModel.createItem({
        category_id: createdCat.id,
        name: 'Negative price item',
        sku: `SKU-NEG-${Date.now()}`,
        purchase_price: -5,
        selling_price: 10,
      })
      assert(false, 'Negative price must throw error')
    } catch (err) {
      assert(err.message.includes('cannot be negative'), 'Negative price correctly rejected')
    }

    // Category deletion protection (category with items cannot be deleted)
    try {
      await inventoryModel.deleteCategory(createdCat.id)
      assert(false, 'Deleting category with assigned items must throw error')
    } catch (err) {
      assert(err.message.includes('Cannot delete category with associated items'), 'Category deletion protection verified')
    }

    // -------------------------------------------------------------------------
    // TEST 3: HOTEL SERVICES CRUD & GST CONFIGURATION
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: HOTEL SERVICES MANAGEMENT & GST RATES ---')
    const testServiceName = `Luxury Ayurvedic Spa ${Date.now()}`
    const createdService = await inventoryModel.createService({
      name: testServiceName,
      description: '60-minute relaxing full body massage',
      service_price: 2500.0,
      tax_rate: 18.0,
      status: 'active',
    })
    cleanupIds.serviceIds.push(createdService.id)
    assert(createdService && createdService.id, 'Hotel Service created with ID')
    assert(Number(createdService.service_price) === 2500, 'Service base price is ₹2,500')
    assert(Number(createdService.tax_rate) === 18, 'Service GST tax rate is 18%')

    // Update service
    const updatedService = await inventoryModel.updateService(createdService.id, {
      service_price: 2800.0,
      tax_rate: 18.0,
      status: 'active',
    })
    assert(Number(updatedService.service_price) === 2800, 'Service price updated to ₹2,800')

    // -------------------------------------------------------------------------
    // TEST 4: INVENTORY STOCK MOVEMENTS & NEGATIVE STOCK PREVENTION
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: STOCK OPERATIONS & NEGATIVE STOCK PREVENTION ---')
    // Stock In
    const stockInRes = await inventoryModel.stockIn({
      item_id: createdItem.id,
      quantity: 20,
      unit_price: 48.0,
      reference_no: 'PO-2026-TEST-01',
      reason: 'Fresh supplier delivery',
    }, adminUserId)
    assert(Number(stockInRes.current_stock) === 70, `Stock In 20 units: 50 -> ${stockInRes.current_stock}`)

    // Stock Out
    const stockOutRes = await inventoryModel.stockOut({
      item_id: createdItem.id,
      quantity: 15,
      reference_no: 'ISSUE-01',
      reason: 'Issued to Presidential Suite',
    }, adminUserId)
    assert(Number(stockOutRes.current_stock) === 55, `Stock Out 15 units: 70 -> ${stockOutRes.current_stock}`)

    // Negative Stock Prevention on Stock Out
    try {
      await inventoryModel.stockOut({
        item_id: createdItem.id,
        quantity: 100, // Available is 55
        reason: 'Attempting negative stock',
      }, adminUserId)
      assert(false, 'Over-issuing stock must fail')
    } catch (err) {
      assert(err.message.includes('Insufficient stock'), `Negative stock prevented on stockOut: ${err.message}`)
    }

    // Manual Stock Adjustment: Add
    const adjAddRes = await inventoryModel.stockAdjust({
      item_id: createdItem.id,
      adjustment_type: 'add',
      quantity: 5,
      reference_no: 'AUDIT-ADJ-01',
      reason: 'Physical count found 5 extra units',
    }, adminUserId)
    assert(Number(adjAddRes.current_stock) === 60, `Adjust Add 5 units: 55 -> ${adjAddRes.current_stock}`)

    // Manual Stock Adjustment: Subtract
    const adjSubRes = await inventoryModel.stockAdjust({
      item_id: createdItem.id,
      adjustment_type: 'subtract',
      quantity: 10,
      reference_no: 'AUDIT-ADJ-02',
      reason: 'Expired bottles removed from stock',
    }, adminUserId)
    assert(Number(adjSubRes.current_stock) === 50, `Adjust Sub 10 units: 60 -> ${adjSubRes.current_stock}`)

    // Negative Stock Prevention on Adjustment Subtract
    try {
      await inventoryModel.stockAdjust({
        item_id: createdItem.id,
        adjustment_type: 'subtract',
        quantity: 999,
        reason: 'Large subtract',
      }, adminUserId)
      assert(false, 'Adjust subtract below zero must fail')
    } catch (err) {
      assert(
        err.message.includes('Negative stock is strictly prohibited') || err.message.includes('stock downwards'),
        `Negative stock prevented on adjust: ${err.message}`
      )
    }

    // Adjustment Mandatory Reason Check
    try {
      await inventoryModel.stockAdjust({
        item_id: createdItem.id,
        adjustment_type: 'add',
        quantity: 5,
        reason: '', // Empty reason
      }, adminUserId)
      assert(false, 'Adjustment without reason must fail')
    } catch (err) {
      assert(err.message.includes('Mandatory reason required'), 'Adjustment without reason rejected')
    }

    // -------------------------------------------------------------------------
    // TEST 5: LOW STOCK ALERTS
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: LOW STOCK ALERTS & MONITORING ---')
    // Create an item with current_stock <= min_stock_level
    const lowStockSku = `SKU-LOW-${Date.now().toString().slice(-6)}`
    const lowStockItem = await inventoryModel.createItem({
      category_id: createdCat.id,
      name: 'Luxury Bath Towel Gold',
      sku: lowStockSku,
      purchase_price: 200,
      selling_price: 600,
      current_stock: 3,
      min_stock_level: 10,
      unit: 'piece',
      status: 'active',
    }, adminUserId)
    cleanupIds.itemIds.push(lowStockItem.id)

    const alerts = await inventoryModel.getLowStockAlerts()
    const foundAlert = alerts.find(a => a.id === lowStockItem.id)
    assert(foundAlert !== undefined, 'Low stock item detected in alerts')
    assert(Number(foundAlert.deficit) === 7, `Low stock deficit correctly calculated as 7 (min: 10, current: 3)`)

    // -------------------------------------------------------------------------
    // TEST 6: GUEST BILLING INTEGRATION & INVOICE HARMONY
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: GUEST BILLING INTEGRATION (ITEMS & SERVICES) ---')
    // Create a temporary guest, room, reservation and open invoice
    const guestRes = await pool.query(
      `INSERT INTO guests (first_name, last_name, email, phone, id_type, id_number, address)
       VALUES ('InventoryTest', 'Guest', 'invtest${Date.now()}@test.com', '9876500000', 'Passport', 'INV999', 'Test City')
       RETURNING id`
    )
    const testGuestId = guestRes.rows[0].id
    cleanupIds.guestIds.push(testGuestId)

    const roomRes = await pool.query("SELECT id FROM rooms WHERE status = 'available' LIMIT 1")
    const testRoomId = roomRes.rows[0]?.id

    const resRes = await pool.query(
      `INSERT INTO reservations (guest_id, room_id, check_in_date, check_out_date, number_of_guests, status, total_amount)
       VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + INTERVAL '2 days', 2, 'confirmed', 5000)
       RETURNING id`,
      [testGuestId, testRoomId]
    )
    const testResId = resRes.rows[0].id
    cleanupIds.reservationIds.push(testResId)

    // Generate an invoice for this reservation
    const invRes = await invoiceModel.generateInvoiceTransaction({
      reservationId: testResId,
      discountAmount: 0,
    })
    const testInvoiceId = invRes.id
    cleanupIds.invoiceIds.push(testInvoiceId)
    assert(invRes && invRes.invoice_number, `Open invoice generated: ${invRes.invoice_number}`)

    const initialInvSubtotal = Number(invRes.subtotal)
    const initialInvTotal = Number(invRes.total_amount)
    const itemStockBeforeBilling = Number((await inventoryModel.getItemById(createdItem.id)).current_stock)

    // Bill 2 units of the test item to this guest invoice
    const billItemRes = await inventoryModel.addItemToInvoice(testInvoiceId, {
      item_type: 'item',
      item_id: createdItem.id,
      quantity: 2,
      unit_price: 120.0,
      tax_rate: 18.0,
    }, adminUserId)
    cleanupIds.invoiceItemIds.push(billItemRes.invoiceItem.id)

    assert(billItemRes.invoiceItem.name === createdItem.name, 'Line item created with correct item name')
    assert(Number(billItemRes.invoiceItem.quantity) === 2, 'Line item quantity is 2')
    assert(billItemRes.invoiceItem.is_stock_deducted === true, 'Line item marked as stock deducted')

    // Verify stock was reduced by 2
    const itemStockAfterBilling = Number((await inventoryModel.getItemById(createdItem.id)).current_stock)
    assert(
      itemStockAfterBilling === itemStockBeforeBilling - 2,
      `Inventory stock deducted on billing: ${itemStockBeforeBilling} -> ${itemStockAfterBilling}`
    )

    // Verify inventory movement logged as guest_billing
    const billMovementRes = await pool.query(
      "SELECT * FROM inventory_movements WHERE item_id = $1 AND movement_type = 'guest_billing' ORDER BY id DESC LIMIT 1",
      [createdItem.id]
    )
    assert(billMovementRes.rows.length === 1, 'Guest billing inventory movement recorded')
    assert(Number(billMovementRes.rows[0].quantity) === 2, 'Movement quantity is 2')
    assert(billMovementRes.rows[0].reference_no === invRes.invoice_number, 'Reference number matches invoice number')

    // Bill a service to this guest invoice
    const billServiceRes = await inventoryModel.addItemToInvoice(testInvoiceId, {
      item_type: 'service',
      service_id: createdService.id,
      quantity: 1,
      unit_price: 2800.0,
      tax_rate: 18.0,
    }, adminUserId)
    cleanupIds.invoiceItemIds.push(billServiceRes.invoiceItem.id)

    assert(billServiceRes.invoiceItem.name === createdService.name, 'Service line item added to invoice')
    assert(billServiceRes.invoiceItem.is_stock_deducted === false, 'Service item has is_stock_deducted=false')

    // Verify parent invoice subtotal and tax amounts updated
    const updatedInvoice = await invoiceModel.getById(testInvoiceId)
    assert(Number(updatedInvoice.subtotal) > initialInvSubtotal, 'Parent invoice subtotal increased')
    assert(Number(updatedInvoice.total_amount) > initialInvTotal, 'Parent invoice total increased')
    assert(updatedInvoice.items.length === 2, `Invoice items attached to getById (count: ${updatedInvoice.items.length})`)

    // Negative Test: Attempt to bill item to fully PAID invoice must fail
    await pool.query("UPDATE invoices SET payment_status = 'paid' WHERE id = $1", [testInvoiceId])
    try {
      await inventoryModel.addItemToInvoice(testInvoiceId, {
        item_type: 'item',
        item_id: createdItem.id,
        quantity: 1,
      }, adminUserId)
      assert(false, 'Adding items to finalized paid invoice must fail')
    } catch (err) {
      assert(
        err.message.includes('paid') || err.message.includes('Finalized invoices cannot be modified'),
        'Adding items to paid invoice rejected properly'
      )
    }

    // -------------------------------------------------------------------------
    // TEST 7: DASHBOARD STATS METRICS
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 7: INVENTORY DASHBOARD STATS ---')
    const stats = await inventoryModel.getStats()
    assert(stats.activeItemsCount >= 2, `activeItemsCount: ${stats.activeItemsCount}`)
    assert(stats.activeServicesCount >= 1, `activeServicesCount: ${stats.activeServicesCount}`)
    assert(Number(stats.totalStockValuation) > 0, `totalStockValuation: ₹${stats.totalStockValuation}`)
    assert(stats.lowStockCount >= 1, `lowStockCount: ${stats.lowStockCount}`)
    console.log('  Stats Sample:', JSON.stringify(stats, null, 2))

  } catch (err) {
    console.error('FATAL ERROR DURING TEST SUITE:', err)
    failedTests++
  } finally {
    // -------------------------------------------------------------------------
    // CLEANUP TEST RECORDS (PRESERVING BUSINESS DATA)
    // -------------------------------------------------------------------------
    console.log('\n--- CLEANING UP TEST ARTIFACTS ---')
    try {
      if (cleanupIds.invoiceItemIds.length > 0) {
        await pool.query('DELETE FROM invoice_items WHERE id = ANY($1)', [cleanupIds.invoiceItemIds])
      }
      if (cleanupIds.invoiceIds.length > 0) {
        await pool.query('DELETE FROM invoices WHERE id = ANY($1)', [cleanupIds.invoiceIds])
      }
      if (cleanupIds.reservationIds.length > 0) {
        await pool.query('DELETE FROM reservations WHERE id = ANY($1)', [cleanupIds.reservationIds])
      }
      if (cleanupIds.guestIds.length > 0) {
        await pool.query('DELETE FROM guests WHERE id = ANY($1)', [cleanupIds.guestIds])
      }
      if (cleanupIds.itemIds.length > 0) {
        await pool.query('DELETE FROM inventory_movements WHERE item_id = ANY($1)', [cleanupIds.itemIds])
        await pool.query('DELETE FROM hotel_items WHERE id = ANY($1)', [cleanupIds.itemIds])
      }
      if (cleanupIds.serviceIds.length > 0) {
        await pool.query('DELETE FROM hotel_services WHERE id = ANY($1)', [cleanupIds.serviceIds])
      }
      if (cleanupIds.categoryIds.length > 0) {
        await pool.query('DELETE FROM item_categories WHERE id = ANY($1)', [cleanupIds.categoryIds])
      }
      console.log('  ✓ Test artifacts cleaned up safely.')
    } catch (cleanupErr) {
      console.error('Error during cleanup:', cleanupErr)
    }

    console.log('\n========================================================================')
    console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`)
    console.log('========================================================================\n')

    await pool.end()
    process.exit(failedTests > 0 ? 1 : 0)
  }
}

runInventoryTests()
