/**
 * Database and calculation schema inspection tool for Payroll Audit
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function inspectSchema() {
  console.log('=== PAYROLL DATABASE SCHEMA AUDIT ===\n');

  try {
    // 1. Foreign keys on staff_payroll
    console.log('[1] Foreign Key Constraints on staff_payroll:');
    const fkPayroll = await pool.query(`
      SELECT
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.referential_constraints AS rc
        ON tc.constraint_name = rc.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      WHERE tc.table_name = 'staff_payroll';
    `);
    console.table(fkPayroll.rows);

    // 2. Foreign keys on payroll_payments
    console.log('\n[2] Foreign Key Constraints on payroll_payments:');
    const fkPayments = await pool.query(`
      SELECT
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.referential_constraints AS rc
        ON tc.constraint_name = rc.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      WHERE tc.table_name = 'payroll_payments';
    `);
    console.table(fkPayments.rows);

    // 3. Unique & Check constraints on staff_payroll
    console.log('\n[3] Unique and Check Constraints on staff_payroll:');
    const constraints = await pool.query(`
      SELECT conname, contype, pg_get_constraintdef(oid) as definition
      FROM pg_constraint
      WHERE conrelid = 'staff_payroll'::regclass;
    `);
    console.table(constraints.rows);

    // 4. Test Days in Month across all scenarios
    console.log('\n[4] Calendar Days Calculation Verification:');
    function getDays(month, year) {
      return new Date(year, month, 0).getDate();
    }
    const testCases = [
      { month: 2, year: 2024, type: 'February Leap Year (2024)', expected: 29 },
      { month: 2, year: 2025, type: 'February Non-Leap (2025)', expected: 28 },
      { month: 4, year: 2026, type: 'April (30 Days)', expected: 30 },
      { month: 6, year: 2026, type: 'June (30 Days)', expected: 30 },
      { month: 9, year: 2026, type: 'September (30 Days)', expected: 30 },
      { month: 11, year: 2026, type: 'November (30 Days)', expected: 30 },
      { month: 1, year: 2026, type: 'January (31 Days)', expected: 31 },
      { month: 7, year: 2026, type: 'July (31 Days)', expected: 31 },
      { month: 10, year: 2026, type: 'October (31 Days)', expected: 31 },
    ];
    testCases.forEach(tc => {
      const actual = getDays(tc.month, tc.year);
      console.log(`- ${tc.type}: Expected=${tc.expected}, Actual=${actual} -> ${tc.expected === actual ? 'MATCH (OK)' : 'MISMATCH'}`);
    });

  } catch (err) {
    console.error('Inspection failed:', err);
  } finally {
    await pool.end();
  }
}

inspectSchema();
