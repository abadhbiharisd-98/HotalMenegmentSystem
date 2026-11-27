require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function migrate() {
  console.log('--- Applying Safe Staff Table Enhancements ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Add missing columns if they don't already exist
    await client.query(`
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50) UNIQUE;
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS full_name VARCHAR(120);
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS email VARCHAR(150);
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS phone VARCHAR(25);
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS address TEXT;
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS gender VARCHAR(20) DEFAULT 'Male';
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS date_of_birth DATE;
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS designation VARCHAR(80);
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS employment_type VARCHAR(40) DEFAULT 'Full-time';
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS emergency_contact VARCHAR(100);
      ALTER TABLE staff ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    // Update status constraint to allow 'inactive'
    await client.query(`
      ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_status_check;
      ALTER TABLE staff ADD CONSTRAINT staff_status_check CHECK (status IN ('active', 'inactive', 'on_leave', 'terminated'));
    `);

    // Indexes
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_staff_employee_id ON staff(employee_id);
      CREATE INDEX IF NOT EXISTS idx_staff_status ON staff(status);
    `);

    await client.query('COMMIT');
    console.log('✅ Staff table schema successfully updated without data loss.');

    // Verify columns
    const cols = await client.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'staff' 
      ORDER BY ordinal_position;
    `);
    console.table(cols.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
