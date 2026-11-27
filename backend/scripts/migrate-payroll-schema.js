/**
 * GITA DEVI HOTEL - STAFF PAYROLL & SALARY MANAGEMENT SCHEMA MIGRATION
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function runMigration() {
  console.log('--- Starting Staff Payroll & Salary Management Schema Migration ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. staff_payroll table
    console.log('Creating staff_payroll table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff_payroll (
        id SERIAL PRIMARY KEY,
        staff_id INT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        payroll_month INT NOT NULL CHECK (payroll_month BETWEEN 1 AND 12),
        payroll_year INT NOT NULL CHECK (payroll_year >= 2020),
        total_month_days INT NOT NULL DEFAULT 30 CHECK (total_month_days > 0),
        payable_days NUMERIC(4, 1) NOT NULL DEFAULT 0.0 CHECK (payable_days >= 0),
        present_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (present_days >= 0),
        absent_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (absent_days >= 0),
        half_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (half_days >= 0),
        paid_leave_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (paid_leave_days >= 0),
        unpaid_leave_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (unpaid_leave_days >= 0),
        overtime_hours NUMERIC(6, 2) DEFAULT 0.00 CHECK (overtime_hours >= 0),
        
        basic_salary NUMERIC(10, 2) NOT NULL CHECK (basic_salary >= 0),
        per_day_salary NUMERIC(10, 2) NOT NULL CHECK (per_day_salary >= 0),
        allowances NUMERIC(10, 2) DEFAULT 0.00 CHECK (allowances >= 0),
        bonus NUMERIC(10, 2) DEFAULT 0.00 CHECK (bonus >= 0),
        overtime_pay NUMERIC(10, 2) DEFAULT 0.00 CHECK (overtime_pay >= 0),
        incentives NUMERIC(10, 2) DEFAULT 0.00 CHECK (incentives >= 0),
        gross_salary NUMERIC(10, 2) NOT NULL CHECK (gross_salary >= 0),
        
        absence_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (absence_deduction >= 0),
        tax_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (tax_deduction >= 0),
        other_deductions NUMERIC(10, 2) DEFAULT 0.00 CHECK (other_deductions >= 0),
        advance_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (advance_deduction >= 0),
        total_deductions NUMERIC(10, 2) DEFAULT 0.00 CHECK (total_deductions >= 0),
        
        net_salary NUMERIC(10, 2) NOT NULL CHECK (net_salary >= 0),
        status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid', 'partially_paid', 'cancelled')),
        payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
        total_paid NUMERIC(10, 2) DEFAULT 0.00 CHECK (total_paid >= 0),
        remaining_balance NUMERIC(10, 2) DEFAULT 0.00 CHECK (remaining_balance >= 0),
        payslip_number VARCHAR(60) UNIQUE NOT NULL,
        notes TEXT,
        generated_by INT REFERENCES users(id) ON DELETE SET NULL,
        approved_by INT REFERENCES users(id) ON DELETE SET NULL,
        approved_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_staff_payroll_month UNIQUE (staff_id, payroll_month, payroll_year)
      );
    `);

    // Indexes for staff_payroll
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_staff_payroll_staff ON staff_payroll(staff_id);
      CREATE INDEX IF NOT EXISTS idx_staff_payroll_month_year ON staff_payroll(payroll_month, payroll_year);
      CREATE INDEX IF NOT EXISTS idx_staff_payroll_status ON staff_payroll(status);
      CREATE INDEX IF NOT EXISTS idx_staff_payroll_payment_status ON staff_payroll(payment_status);
      CREATE INDEX IF NOT EXISTS idx_staff_payroll_payslip ON staff_payroll(payslip_number);
    `);

    // 2. payroll_payments table
    console.log('Creating payroll_payments table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS payroll_payments (
        id SERIAL PRIMARY KEY,
        payroll_id INT NOT NULL REFERENCES staff_payroll(id) ON DELETE CASCADE,
        staff_id INT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
        payment_method VARCHAR(40) NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'cheque')),
        payment_status VARCHAR(30) NOT NULL DEFAULT 'completed' CHECK (payment_status IN ('completed', 'failed', 'refunded')),
        payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        transaction_reference VARCHAR(120),
        remarks TEXT,
        paid_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_payroll_payments_payroll ON payroll_payments(payroll_id);
      CREATE INDEX IF NOT EXISTS idx_payroll_payments_staff ON payroll_payments(staff_id);
      CREATE INDEX IF NOT EXISTS idx_payroll_payments_date ON payroll_payments(payment_date);
    `);

    // 3. payroll_adjustments table
    console.log('Creating payroll_adjustments table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS payroll_adjustments (
        id SERIAL PRIMARY KEY,
        payroll_id INT NOT NULL REFERENCES staff_payroll(id) ON DELETE CASCADE,
        adjustment_type VARCHAR(30) NOT NULL CHECK (adjustment_type IN ('addition', 'deduction')),
        amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
        reason TEXT NOT NULL,
        authorized_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_payroll_adj_payroll ON payroll_adjustments(payroll_id);
    `);

    await client.query('COMMIT');
    console.log('✅ Staff Payroll schema migrated successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
