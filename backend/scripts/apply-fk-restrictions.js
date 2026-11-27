/**
 * Update foreign key constraints on staff_payroll and payroll_payments to RESTRICT
 * to preserve financial history and prevent accidental cascaded deletion.
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function applyRestrictions() {
  console.log('--- Applying Financial History Protection Constraints ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    console.log('1. Altering staff_payroll constraint...');
    await client.query(`
      ALTER TABLE staff_payroll DROP CONSTRAINT IF EXISTS staff_payroll_staff_id_fkey;
      ALTER TABLE staff_payroll 
        ADD CONSTRAINT staff_payroll_staff_id_fkey 
        FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE RESTRICT;
    `);

    console.log('2. Altering payroll_payments constraint...');
    await client.query(`
      ALTER TABLE payroll_payments DROP CONSTRAINT IF EXISTS payroll_payments_staff_id_fkey;
      ALTER TABLE payroll_payments 
        ADD CONSTRAINT payroll_payments_staff_id_fkey 
        FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE RESTRICT;

      ALTER TABLE payroll_payments DROP CONSTRAINT IF EXISTS payroll_payments_payroll_id_fkey;
      ALTER TABLE payroll_payments 
        ADD CONSTRAINT payroll_payments_payroll_id_fkey 
        FOREIGN KEY (payroll_id) REFERENCES staff_payroll(id) ON DELETE RESTRICT;
    `);

    console.log('3. Altering payroll_adjustments constraint...');
    await client.query(`
      ALTER TABLE payroll_adjustments DROP CONSTRAINT IF EXISTS payroll_adjustments_payroll_id_fkey;
      ALTER TABLE payroll_adjustments 
        ADD CONSTRAINT payroll_adjustments_payroll_id_fkey 
        FOREIGN KEY (payroll_id) REFERENCES staff_payroll(id) ON DELETE RESTRICT;
    `);

    await client.query('COMMIT');
    console.log('✅ Financial history protection applied successfully: ON DELETE RESTRICT enabled.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Failed to update constraints:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

applyRestrictions();
