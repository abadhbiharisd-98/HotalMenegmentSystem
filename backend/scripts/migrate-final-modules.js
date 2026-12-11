/**
 * Database Migration: Settings, Digital Register, Housekeeping & Maintenance Modules
 * GITA DEVI HOTEL MANAGEMENT SYSTEM
 * Non-destructive migration (preserves all existing tables and business data)
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function runMigration() {
  console.log('--- Starting Migration: Final Hotel Operations & Settings Modules ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Hotel Settings Table
    console.log('1. Creating hotel_settings table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS hotel_settings (
        id SERIAL PRIMARY KEY,
        hotel_name VARCHAR(150) NOT NULL DEFAULT 'GITA DEVI HOTEL',
        tagline VARCHAR(200) DEFAULT 'Luxury Palace & Resort',
        email VARCHAR(150) DEFAULT 'reservations@gitadevihotel.com',
        phone VARCHAR(40) DEFAULT '+91 98765 43210',
        website VARCHAR(150) DEFAULT 'https://gitadevihotel.com',
        address TEXT DEFAULT 'Royal Heritage Road, Main Boulevard',
        city VARCHAR(80) DEFAULT 'Jaipur',
        state VARCHAR(80) DEFAULT 'Rajasthan',
        country VARCHAR(80) DEFAULT 'India',
        pincode VARCHAR(20) DEFAULT '302001',
        gst_number VARCHAR(50) DEFAULT '',
        pan_number VARCHAR(30) DEFAULT '',
        default_room_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 12.00 CHECK (default_room_gst_rate >= 0 AND default_room_gst_rate <= 100),
        default_service_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (default_service_gst_rate >= 0 AND default_service_gst_rate <= 100),
        default_item_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (default_item_gst_rate >= 0 AND default_item_gst_rate <= 100),
        currency_code VARCHAR(10) NOT NULL DEFAULT 'INR',
        currency_symbol VARCHAR(10) NOT NULL DEFAULT '₹',
        check_in_time VARCHAR(10) NOT NULL DEFAULT '14:00',
        check_out_time VARCHAR(10) NOT NULL DEFAULT '11:00',
        invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-',
        invoice_terms TEXT DEFAULT '1. All disputes subject to local jurisdiction.\n2. Check-out time is 11:00 AM.\n3. Thank you for staying at Gita Devi Hotel.',
        invoice_footer_note VARCHAR(255) DEFAULT 'Thank you for choosing Gita Devi Hotel & Resort.',
        low_stock_alert_threshold INT NOT NULL DEFAULT 5 CHECK (low_stock_alert_threshold >= 0),
        enable_auto_gst BOOLEAN NOT NULL DEFAULT TRUE,
        enable_low_stock_alerts BOOLEAN NOT NULL DEFAULT TRUE,
        updated_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      INSERT INTO hotel_settings (hotel_name)
      SELECT 'GITA DEVI HOTEL'
      WHERE NOT EXISTS (SELECT 1 FROM hotel_settings);
    `);

    // 2. Digital Register Table
    console.log('2. Creating digital_register table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS digital_register (
        id SERIAL PRIMARY KEY,
        register_type VARCHAR(40) NOT NULL CHECK (register_type IN (
          'guest_entry', 'visitor', 'parcel_delivery', 'vehicle', 'lost_found', 'shift_handover', 'key_log', 'incident'
        )),
        entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
        entry_time TIME DEFAULT CURRENT_TIME,
        person_name VARCHAR(120) NOT NULL,
        phone VARCHAR(30),
        id_proof_type VARCHAR(50),
        id_proof_number VARCHAR(100),
        room_id INT REFERENCES rooms(id) ON DELETE SET NULL,
        purpose TEXT NOT NULL,
        reference_number VARCHAR(100),
        vehicle_number VARCHAR(40),
        in_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        out_time TIMESTAMP WITH TIME ZONE,
        status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'checked_out', 'resolved', 'closed')),
        remarks TEXT,
        recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_digital_register_type ON digital_register(register_type);
      CREATE INDEX IF NOT EXISTS idx_digital_register_date ON digital_register(entry_date);
      CREATE INDEX IF NOT EXISTS idx_digital_register_status ON digital_register(status);
      CREATE INDEX IF NOT EXISTS idx_digital_register_room ON digital_register(room_id);
    `);

    // 3. Housekeeping Tasks Table
    console.log('3. Creating housekeeping_tasks table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS housekeeping_tasks (
        id SERIAL PRIMARY KEY,
        room_id INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        task_type VARCHAR(40) NOT NULL CHECK (task_type IN (
          'daily_cleaning', 'checkout_cleaning', 'deep_cleaning', 'turndown_service', 'inspection', 'linen_change'
        )),
        priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
        status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'verified', 'cancelled')),
        assigned_to INT REFERENCES staff(id) ON DELETE SET NULL,
        scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
        started_at TIMESTAMP WITH TIME ZONE,
        completed_at TIMESTAMP WITH TIME ZONE,
        notes TEXT,
        sync_room_status BOOLEAN NOT NULL DEFAULT TRUE,
        created_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_hk_tasks_room ON housekeeping_tasks(room_id);
      CREATE INDEX IF NOT EXISTS idx_hk_tasks_status ON housekeeping_tasks(status);
      CREATE INDEX IF NOT EXISTS idx_hk_tasks_date ON housekeeping_tasks(scheduled_date);
      CREATE INDEX IF NOT EXISTS idx_hk_tasks_assigned ON housekeeping_tasks(assigned_to);
    `);

    // 4. Maintenance Requests Table
    console.log('4. Creating maintenance_requests table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS maintenance_requests (
        id SERIAL PRIMARY KEY,
        ticket_number VARCHAR(50) UNIQUE NOT NULL,
        room_id INT REFERENCES rooms(id) ON DELETE SET NULL,
        location_area VARCHAR(120),
        category VARCHAR(40) NOT NULL CHECK (category IN (
          'electrical', 'plumbing', 'hvac', 'carpentry', 'appliance', 'it_wifi', 'civil', 'other'
        )),
        title VARCHAR(150) NOT NULL,
        description TEXT,
        priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
        status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'on_hold', 'resolved', 'closed')),
        assigned_to INT REFERENCES staff(id) ON DELETE SET NULL,
        estimated_cost NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (estimated_cost >= 0),
        actual_cost NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (actual_cost >= 0),
        reported_date DATE NOT NULL DEFAULT CURRENT_DATE,
        resolved_at TIMESTAMP WITH TIME ZONE,
        resolution_notes TEXT,
        mark_room_maintenance BOOLEAN NOT NULL DEFAULT FALSE,
        reported_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_maint_ticket ON maintenance_requests(ticket_number);
      CREATE INDEX IF NOT EXISTS idx_maint_room ON maintenance_requests(room_id);
      CREATE INDEX IF NOT EXISTS idx_maint_status ON maintenance_requests(status);
      CREATE INDEX IF NOT EXISTS idx_maint_priority ON maintenance_requests(priority);
      CREATE INDEX IF NOT EXISTS idx_maint_date ON maintenance_requests(reported_date);
    `);

    await client.query('COMMIT');
    console.log('--- Migration Completed Successfully! ---');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
