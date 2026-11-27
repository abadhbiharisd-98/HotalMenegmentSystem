/**
 * Database Migration: Hotel Items, Services & Inventory Management Module
 * GITA DEVI HOTEL MANAGEMENT SYSTEM
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function runMigration() {
  console.log('--- Starting Migration: Hotel Items, Services & Inventory Module ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Item Categories Table
    console.log('1. Creating item_categories table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS item_categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(80) UNIQUE NOT NULL,
        description TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_item_categories_name ON item_categories(name);
      CREATE INDEX IF NOT EXISTS idx_item_categories_status ON item_categories(status);
    `);

    // 2. Hotel Items Table
    console.log('2. Creating hotel_items table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS hotel_items (
        id SERIAL PRIMARY KEY,
        category_id INT NOT NULL REFERENCES item_categories(id) ON DELETE RESTRICT,
        name VARCHAR(120) NOT NULL,
        sku VARCHAR(50) UNIQUE NOT NULL,
        description TEXT,
        purchase_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
        selling_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (selling_price >= 0),
        current_stock INT NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
        min_stock_level INT NOT NULL DEFAULT 5 CHECK (min_stock_level >= 0),
        unit VARCHAR(30) NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece', 'packet', 'kg', 'litre', 'bottle', 'box', 'set', 'portion')),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_hotel_items_category ON hotel_items(category_id);
      CREATE INDEX IF NOT EXISTS idx_hotel_items_sku ON hotel_items(sku);
      CREATE INDEX IF NOT EXISTS idx_hotel_items_status ON hotel_items(status);
      CREATE INDEX IF NOT EXISTS idx_hotel_items_stock ON hotel_items(current_stock);
    `);

    // 3. Hotel Services Table
    console.log('3. Creating hotel_services table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS hotel_services (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) UNIQUE NOT NULL,
        description TEXT,
        service_price NUMERIC(10, 2) NOT NULL CHECK (service_price >= 0),
        tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_hotel_services_name ON hotel_services(name);
      CREATE INDEX IF NOT EXISTS idx_hotel_services_status ON hotel_services(status);
    `);

    // 4. Inventory Movements Table
    console.log('4. Creating inventory_movements table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS inventory_movements (
        id SERIAL PRIMARY KEY,
        item_id INT NOT NULL REFERENCES hotel_items(id) ON DELETE RESTRICT,
        movement_type VARCHAR(30) NOT NULL CHECK (movement_type IN ('purchase_in', 'issue_out', 'adjustment_add', 'adjustment_sub', 'guest_billing')),
        quantity INT NOT NULL CHECK (quantity > 0),
        unit_price NUMERIC(10, 2) DEFAULT 0.00 CHECK (unit_price >= 0),
        previous_stock INT NOT NULL CHECK (previous_stock >= 0),
        new_stock INT NOT NULL CHECK (new_stock >= 0),
        reference_no VARCHAR(100),
        reason TEXT,
        authorized_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(item_id);
      CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON inventory_movements(movement_type);
      CREATE INDEX IF NOT EXISTS idx_inventory_movements_date ON inventory_movements(created_at);
    `);

    // 5. Invoice Line Items Table (Connecting Items & Services to Invoices)
    console.log('5. Creating invoice_items table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS invoice_items (
        id SERIAL PRIMARY KEY,
        invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('item', 'service', 'room_charge')),
        item_id INT REFERENCES hotel_items(id) ON DELETE SET NULL,
        service_id INT REFERENCES hotel_services(id) ON DELETE SET NULL,
        name VARCHAR(150) NOT NULL,
        quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.0 CHECK (quantity > 0),
        unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
        tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0),
        tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
        subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
        total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
        is_stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_items_item ON invoice_items(item_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_items_service ON invoice_items(service_id);
    `);

    // 6. Seed Initial GITA DEVI Hotel Categories
    console.log('6. Seeding initial categories...');
    const catInsRes = await client.query(`
      INSERT INTO item_categories (name, description, status)
      VALUES 
        ('Food & Beverage', 'Guest snacks, beverages, minibar contents, and dining room consumables', 'active'),
        ('Toiletries & Amenities', 'Soaps, dental kits, shampoos, and room luxury amenities', 'active'),
        ('Housekeeping & Cleaning', 'Detergents, floor cleaners, disinfectants, and sanitizers', 'active'),
        ('Linen & Guest Comfort', 'Bed sheets, bath towels, pillow covers, and blankets', 'active'),
        ('Stationery & Office Supplies', 'Guest bill folios, keycard envelopes, pens, and desk pads', 'active')
      ON CONFLICT (name) DO NOTHING
      RETURNING id, name;
    `);

    // 7. Seed Initial Hotel Items
    console.log('7. Seeding initial hotel items...');
    await client.query(`
      INSERT INTO hotel_items (category_id, name, sku, description, purchase_price, selling_price, current_stock, min_stock_level, unit, status)
      SELECT 
        c.id, 'Bisleri Mineral Water 1L', 'SKU-BEV-001', 'Pure packaged drinking water bottle 1 litre', 15.00, 30.00, 120, 25, 'bottle', 'active'
      FROM item_categories c WHERE c.name = 'Food & Beverage'
      ON CONFLICT (sku) DO NOTHING;

      INSERT INTO hotel_items (category_id, name, sku, description, purchase_price, selling_price, current_stock, min_stock_level, unit, status)
      SELECT 
        c.id, 'Luxury Herbal Bath Soap 75g', 'SKU-TOI-001', 'Glycerine and almond oil organic guest soap', 18.00, 45.00, 80, 20, 'piece', 'active'
      FROM item_categories c WHERE c.name = 'Toiletries & Amenities'
      ON CONFLICT (sku) DO NOTHING;

      INSERT INTO hotel_items (category_id, name, sku, description, purchase_price, selling_price, current_stock, min_stock_level, unit, status)
      SELECT 
        c.id, 'Guest Dental Care Kit', 'SKU-TOI-002', 'Biodegradable bamboo toothbrush with herbal toothpaste', 22.00, 50.00, 60, 15, 'set', 'active'
      FROM item_categories c WHERE c.name = 'Toiletries & Amenities'
      ON CONFLICT (sku) DO NOTHING;

      INSERT INTO hotel_items (category_id, name, sku, description, purchase_price, selling_price, current_stock, min_stock_level, unit, status)
      SELECT 
        c.id, 'Darjeeling Roasted Cashews 100g', 'SKU-BEV-002', 'Crisp salted roasted cashews in airtight pouch', 70.00, 140.00, 40, 10, 'packet', 'active'
      FROM item_categories c WHERE c.name = 'Food & Beverage'
      ON CONFLICT (sku) DO NOTHING;

      INSERT INTO hotel_items (category_id, name, sku, description, purchase_price, selling_price, current_stock, min_stock_level, unit, status)
      SELECT 
        c.id, 'Disinfectant Multi-Surface Spray 500ml', 'SKU-HKP-001', 'Hospital grade anti-viral room disinfectant spray', 85.00, 0.00, 15, 5, 'bottle', 'active'
      FROM item_categories c WHERE c.name = 'Housekeeping & Cleaning'
      ON CONFLICT (sku) DO NOTHING;
    `);

    // 8. Seed Initial Hotel Services
    console.log('8. Seeding initial hotel services...');
    await client.query(`
      INSERT INTO hotel_services (name, description, service_price, tax_rate, status)
      VALUES
        ('Laundry & Dry Cleaning Service', 'Express washing, steam pressing, and dry cleaning per garment set', 250.00, 12.00, 'active'),
        ('Extra Rollaway Bed with Linens', 'Comfortable orthopedic extra single rollaway bed with fresh duvets', 800.00, 12.00, 'active'),
        ('Airport Transfer Luxury Sedan', 'Chauffeured Toyota Camry/Innova airport pickup or drop service', 1500.00, 5.00, 'active'),
        ('In-Room Dining Tray Service', 'Special customized private in-room meal service fee', 120.00, 5.00, 'active'),
        ('Doctor on Call / Medical Visit', 'Emergency visiting physician consultation assistance', 600.00, 0.00, 'active')
      ON CONFLICT (name) DO NOTHING;
    `);

    // Record initial movements for seeded items
    console.log('9. Recording initial stock movements for baseline inventory...');
    const itemsRes = await client.query('SELECT id, current_stock, purchase_price FROM hotel_items WHERE current_stock > 0;');
    for (const item of itemsRes.rows) {
      await client.query(`
        INSERT INTO inventory_movements (
          item_id, movement_type, quantity, unit_price, previous_stock, new_stock, reference_no, reason
        )
        SELECT $1, 'purchase_in', $2, $3, 0, $2, 'INIT-PO-001', 'Initial baseline inventory opening stock'
        WHERE NOT EXISTS (
          SELECT 1 FROM inventory_movements WHERE item_id = $1 AND reference_no = 'INIT-PO-001'
        );
      `, [item.id, item.current_stock, item.purchase_price]);
    }

    await client.query('COMMIT');
    console.log('✅ Migration completed successfully: 5 new tables, indexes, and baseline seeds established.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch(() => process.exit(1));
