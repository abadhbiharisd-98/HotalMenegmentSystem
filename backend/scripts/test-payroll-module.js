/**
 * ====================================================================
 * GITA DEVI HOTEL — STAFF PAYROLL & SALARY MANAGEMENT INTEGRATION TEST SUITE
 * ====================================================================
 * Tests:
 * 1. Health check & DB connection
 * 2. Authentication enforcement (401 without JWT)
 * 3. Authorized Admin JWT Generation
 * 4. GET /api/payroll/stats (Initial dashboard KPI check)
 * 5. Setup temporary test staff members in PostgreSQL
 * 6. Setup live attendance records for test staff in PostgreSQL
 * 7. GET /api/payroll/preview (Transparent calculation rule verification)
 * 8. POST /api/payroll/generate (Negative test: Missing records -> 400)
 * 9. POST /api/payroll/generate (Generate draft monthly payroll -> 201)
 * 10. POST /api/payroll/:id/pay (Negative test: Payment on draft payroll -> 400)
 * 11. POST /api/payroll/:id/approve (Single payroll approval -> 200)
 * 12. POST /api/payroll/batch-approve (Batch approve draft payrolls -> 200)
 * 13. GET /api/payroll (Directory query with search, filter, and pagination)
 * 14. GET /api/payroll/:id (Single payroll record with joined details)
 * 15. POST /api/payroll/:id/pay (Negative test: Excess disbursement -> 400)
 * 16. POST /api/payroll/:id/pay (Partial salary disbursement via UPI -> 201, partially_paid)
 * 17. POST /api/payroll/:id/pay (Final salary settlement via Bank Transfer -> 201, paid)
 * 18. POST /api/payroll/:id/adjust (Authorized audit adjustment -> 201)
 * 19. GET /api/payroll/:id/slip (Official printable salary slip folio retrieval)
 * 20. GET /api/payroll/staff/:staffId (Employee lifetime salary profile & history)
 * 21. DELETE /api/payroll/:id (Negative test: Deleting finalized payroll -> 400)
 * 22. DELETE /api/payroll/:id (Safe deletion of draft payroll -> 200)
 * 23. Database consistency & safe cleanup of temporary records from PostgreSQL
 * ====================================================================
 */

require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api';

let adminToken = '';
let testStaffIds = [];
let testPayrollIds = [];
const testMonth = 10; // October
const testYear = 2026;

async function runTests() {
  console.log('====================================================');
  console.log('🧪 LIVE STAFF PAYROLL & SALARY MODULE INTEGRATION TEST SUITE');
  console.log('====================================================\n');

  try {
    // 1. Health check
    console.log('[1] Checking Backend & PostgreSQL Health...');
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthData = await healthRes.json();
    const isDbConnected = healthData.database?.connected ?? healthData.dbConnected;
    if (healthRes.status !== 200 || !isDbConnected) {
      throw new Error(`Backend not ready: ${JSON.stringify(healthData)}`);
    }
    console.log(`Backend Health Status: ${healthRes.status}, DB Connected: ${isDbConnected}`);

    // 2. Authentication enforcement
    console.log('\n[2] Negative Test: Accessing /api/payroll without token (should return 401)...');
    const unauthRes = await fetch(`${BASE_URL}/payroll`);
    if (unauthRes.status === 401) {
      console.log('✅ Unauthenticated request strictly rejected (401 Unauthorized).');
    } else {
      throw new Error(`Expected 401, got ${unauthRes.status}`);
    }

    // 3. Admin JWT Generation
    console.log('\n[3] Generating Admin JWT...');
    adminToken = generateToken({ id: 1, username: 'admin', role: 'admin' });
    console.log('✅ Admin JWT successfully created.');

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    };

    // 4. Initial KPI check
    console.log('\n[4] GET /api/payroll/stats (Initial KPI check)...');
    const statsRes = await fetch(`${BASE_URL}/payroll/stats?month=${testMonth}&year=${testYear}`, { headers });
    const statsData = await statsRes.json();
    if (statsRes.status !== 200 || !statsData.data) {
      throw new Error(`Failed to fetch payroll stats: ${JSON.stringify(statsData)}`);
    }
    console.log(`✅ Stats retrieved: Total Monthly Payroll: ₹${statsData.data.totalMonthlyPayroll}, Total Paid: ₹${statsData.data.totalPaidSalary}, Pending: ₹${statsData.data.pendingSalary}`);

    // 5. Setup temporary test staff members in PostgreSQL
    console.log('\n[5] Setting up temporary test staff members in PostgreSQL...');
    const staff1Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-PAY-001', 'Ankit Verma', 'ankit.test.pay@gitadevi.com', '9811199911', 'Front Desk', 'Front Desk Executive', 'Front Desk Executive', 'morning', 30000, 'active')
      RETURNING id, employee_id, full_name, salary;
    `);
    const staff2Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-PAY-002', 'Priya Nair', 'priya.test.pay@gitadevi.com', '9822299922', 'Housekeeping', 'Housekeeping Associate', 'Housekeeping Associate', 'morning', 24000, 'active')
      RETURNING id, employee_id, full_name, salary;
    `);
    const staff3Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-PAY-003', 'Rajesh Gupta', 'rajesh.test.pay@gitadevi.com', '9833399933', 'Kitchen', 'Sous Chef', 'Sous Chef', 'evening', 40000, 'active')
      RETURNING id, employee_id, full_name, salary;
    `);

    const staff1 = staff1Res.rows[0];
    const staff2 = staff2Res.rows[0];
    const staff3 = staff3Res.rows[0];
    testStaffIds.push(staff1.id, staff2.id, staff3.id);
    console.log(`✅ Test Staff Created: ID ${staff1.id} (${staff1.full_name}, ₹${staff1.salary}), ID ${staff2.id} (${staff2.full_name}, ₹${staff2.salary}), ID ${staff3.id} (${staff3.full_name}, ₹${staff3.salary})`);

    // 6. Setup live attendance records for Staff 1 in October 2026
    console.log('\n[6] Setting up live attendance records in PostgreSQL for Staff 1...');
    // 20 present days (8 hrs/day)
    for (let day = 1; day <= 20; day++) {
      const dateStr = `2026-10-${String(day).padStart(2, '0')}`;
      await pool.query(`
        INSERT INTO staff_attendance (staff_id, attendance_date, status, check_in_time, check_out_time, total_hours)
        VALUES ($1, $2::date, 'present', '09:00:00', '17:00:00', 8.00)
        ON CONFLICT (staff_id, attendance_date) DO NOTHING;
      `, [staff1.id, dateStr]);
    }
    // 2 overtime days (10 hrs/day -> 2 hrs overtime each = 4 hrs overtime)
    for (let day = 21; day <= 22; day++) {
      const dateStr = `2026-10-${String(day).padStart(2, '0')}`;
      await pool.query(`
        INSERT INTO staff_attendance (staff_id, attendance_date, status, check_in_time, check_out_time, total_hours)
        VALUES ($1, $2::date, 'present', '09:00:00', '19:00:00', 10.00)
        ON CONFLICT (staff_id, attendance_date) DO NOTHING;
      `, [staff1.id, dateStr]);
    }
    // 2 half-days
    for (let day = 23; day <= 24; day++) {
      const dateStr = `2026-10-${String(day).padStart(2, '0')}`;
      await pool.query(`
        INSERT INTO staff_attendance (staff_id, attendance_date, status, check_in_time, check_out_time, total_hours)
        VALUES ($1, $2::date, 'half_day', '09:00:00', '13:00:00', 4.00)
        ON CONFLICT (staff_id, attendance_date) DO NOTHING;
      `, [staff1.id, dateStr]);
    }
    // 1 approved on_leave day
    await pool.query(`
      INSERT INTO staff_attendance (staff_id, attendance_date, status)
      VALUES ($1, '2026-10-25'::date, 'on_leave')
      ON CONFLICT (staff_id, attendance_date) DO NOTHING;
    `, [staff1.id]);
    // 2 unpaid absent days
    for (let day = 26; day <= 27; day++) {
      const dateStr = `2026-10-${String(day).padStart(2, '0')}`;
      await pool.query(`
        INSERT INTO staff_attendance (staff_id, attendance_date, status)
        VALUES ($1, $2::date, 'absent')
        ON CONFLICT (staff_id, attendance_date) DO NOTHING;
      `, [staff1.id, dateStr]);
    }
    console.log('✅ Live Attendance logged: 22 Present (4 hrs Overtime), 2 Half-Days, 1 Leave, 2 Absences.');

    // 7. Test Attendance-Integrated Preview Calculation
    console.log('\n[7] GET /api/payroll/preview (Transparent calculation rule verification)...');
    const previewRes = await fetch(`${BASE_URL}/payroll/preview?month=${testMonth}&year=${testYear}&staffId=${staff1.id}`, { headers });
    const previewData = await previewRes.json();
    if (previewRes.status !== 200 || !previewData.data?.previews) {
      throw new Error(`Failed to fetch payroll preview: ${JSON.stringify(previewData)}`);
    }
    const emp1Preview = previewData.data.previews.find(p => p.staffId === staff1.id);
    if (!emp1Preview) {
      throw new Error('Staff 1 preview calculation not returned');
    }
    console.log(`✅ Calculation Breakdown for ${emp1Preview.fullName}:`);
    console.log(`   Basic Salary: ₹${emp1Preview.basicSalary} (Month Days: ${emp1Preview.totalMonthDays}, Per Day: ₹${emp1Preview.perDaySalary})`);
    console.log(`   Present: ${emp1Preview.presentDays} d, Half-Days: ${emp1Preview.halfDays} d, Leave: ${emp1Preview.paidLeaveDays} d, Absent: ${emp1Preview.absentDays} d`);
    console.log(`   Payable Days: ${emp1Preview.payableDays} d`);
    console.log(`   Absence Deduction: ₹${emp1Preview.absenceDeduction}`);
    console.log(`   Overtime Hours: ${emp1Preview.overtimeHours} hrs, Overtime Pay: ₹${emp1Preview.overtimePay}`);
    console.log(`   Calculated Net Salary: ₹${emp1Preview.netSalary}`);

    if (emp1Preview.presentDays !== 22 || emp1Preview.absentDays !== 2 || emp1Preview.halfDays !== 2) {
      throw new Error(`Unexpected attendance metrics in preview: ${JSON.stringify(emp1Preview)}`);
    }

    // 8. Negative Test: Missing records array
    console.log('\n[8] Negative Test: Generating payroll without records array -> 400...');
    const emptyGenRes = await fetch(`${BASE_URL}/payroll/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ month: testMonth, year: testYear, records: [] })
    });
    const emptyGenData = await emptyGenRes.json();
    if (emptyGenRes.status === 400) {
      console.log(`✅ Correctly rejected with 400: ${emptyGenData.message}`);
    } else {
      throw new Error(`Expected 400, got ${emptyGenRes.status}`);
    }

    // 9. Generate Monthly Payroll for Staff 1 and Staff 2
    console.log('\n[9] POST /api/payroll/generate (Generating draft monthly payroll)...');
    const genRes = await fetch(`${BASE_URL}/payroll/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        month: testMonth,
        year: testYear,
        records: [
          {
            staffId: staff1.id,
            basicSalary: emp1Preview.basicSalary,
            presentDays: emp1Preview.presentDays,
            absentDays: emp1Preview.absentDays,
            halfDays: emp1Preview.halfDays,
            paidLeaveDays: emp1Preview.paidLeaveDays,
            unpaidLeaveDays: emp1Preview.unpaidLeaveDays,
            payableDays: emp1Preview.payableDays,
            overtimeHours: emp1Preview.overtimeHours,
            overtimePay: emp1Preview.overtimePay,
            absenceDeduction: emp1Preview.absenceDeduction,
            allowances: 2000.00,
            bonus: 1500.00,
            notes: 'October festival bonus included'
          },
          {
            staffId: staff2.id,
            basicSalary: 24000.00,
            presentDays: 31,
            payableDays: 31,
            overtimeHours: 0,
            absenceDeduction: 0,
            notes: 'Full attendance'
          }
        ]
      })
    });
    const genData = await genRes.json();
    if (genRes.status !== 201 || !genData.data) {
      throw new Error(`Failed to generate payroll: ${JSON.stringify(genData)}`);
    }
    const p1 = genData.data.find(p => p.staff_id === staff1.id);
    const p2 = genData.data.find(p => p.staff_id === staff2.id);
    testPayrollIds.push(p1.id, p2.id);
    console.log(`✅ Draft Payroll Created:`);
    console.log(`   Slip #1: ID ${p1.id}, Payslip: ${p1.payslip_number}, Net: ₹${p1.net_salary}, Status: ${p1.status}`);
    console.log(`   Slip #2: ID ${p2.id}, Payslip: ${p2.payslip_number}, Net: ₹${p2.net_salary}, Status: ${p2.status}`);

    // 10. Negative Test: Payment on draft payroll
    console.log('\n[10] Negative Test: Disbursing payment on draft payroll -> 400...');
    const draftPayRes = await fetch(`${BASE_URL}/payroll/${p1.id}/pay`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 5000, paymentMethod: 'bank_transfer' })
    });
    const draftPayData = await draftPayRes.json();
    if (draftPayRes.status === 400) {
      console.log(`✅ Correctly blocked with 400: ${draftPayData.message}`);
    } else {
      throw new Error(`Expected 400, got ${draftPayRes.status}`);
    }

    // 11. Single Payroll Approval
    console.log(`\n[11] POST /api/payroll/${p1.id}/approve (Single payroll approval)...`);
    const appRes = await fetch(`${BASE_URL}/payroll/${p1.id}/approve`, {
      method: 'POST',
      headers
    });
    const appData = await appRes.json();
    if (appRes.status !== 200 || appData.data.status !== 'approved') {
      throw new Error(`Failed to approve payroll: ${JSON.stringify(appData)}`);
    }
    console.log(`✅ Payroll #${p1.id} successfully approved. Status: ${appData.data.status}`);

    // 12. Batch Payroll Approval
    console.log('\n[12] POST /api/payroll/batch-approve (Batch approve remaining draft payrolls)...');
    const batchAppRes = await fetch(`${BASE_URL}/payroll/batch-approve`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ month: testMonth, year: testYear })
    });
    const batchAppData = await batchAppRes.json();
    if (batchAppRes.status !== 200 || !batchAppData.data) {
      throw new Error(`Failed to batch approve: ${JSON.stringify(batchAppData)}`);
    }
    console.log(`✅ Batch approved ${batchAppData.data.length} draft payroll records.`);

    // 13. Directory Query with search & filters
    console.log('\n[13] GET /api/payroll (Directory listing with search & filters)...');
    const dirRes = await fetch(`${BASE_URL}/payroll?month=${testMonth}&year=${testYear}&search=Ankit`, { headers });
    const dirData = await dirRes.json();
    if (dirRes.status !== 200 || !dirData.data?.records) {
      throw new Error(`Failed to query payroll directory: ${JSON.stringify(dirData)}`);
    }
    console.log(`✅ Filtered Directory returned ${dirData.data.records.length} records (Total: ${dirData.data.totalCount}).`);
    if (dirData.data.records[0].full_name !== 'Ankit Verma') {
      throw new Error('Expected to find Ankit Verma in search');
    }

    // 14. Single Payroll Record Retrieval
    console.log(`\n[14] GET /api/payroll/${p1.id} (Single payroll record with joined details)...`);
    const singleRes = await fetch(`${BASE_URL}/payroll/${p1.id}`, { headers });
    const singleData = await singleRes.json();
    if (singleRes.status !== 200 || !singleData.data) {
      throw new Error(`Failed to fetch payroll record: ${JSON.stringify(singleData)}`);
    }
    console.log(`✅ Retrieved Payroll: Payslip: ${singleData.data.payslip_number}, Employee: ${singleData.data.full_name}, Net: ₹${singleData.data.net_salary}`);

    // 15. Negative Test: Excess disbursement beyond remaining balance
    console.log('\n[15] Negative Test: Disbursing payment exceeding remaining balance -> 400...');
    const excessPayRes = await fetch(`${BASE_URL}/payroll/${p1.id}/pay`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 999999.00, paymentMethod: 'bank_transfer' })
    });
    const excessPayData = await excessPayRes.json();
    if (excessPayRes.status === 400) {
      console.log(`✅ Correctly rejected excess payment with 400: ${excessPayData.message}`);
    } else {
      throw new Error(`Expected 400, got ${excessPayRes.status}`);
    }

    // 16. Partial Salary Payment
    console.log(`\n[16] POST /api/payroll/${p1.id}/pay (Partial salary disbursement: ₹10,000 via UPI)...`);
    const partialPayRes = await fetch(`${BASE_URL}/payroll/${p1.id}/pay`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amount: 10000.00,
        paymentMethod: 'upi',
        transactionReference: 'UPI-TEST-998811',
        remarks: 'Advance salary installment 1'
      })
    });
    const partialPayData = await partialPayRes.json();
    if (partialPayRes.status !== 201 || !partialPayData.data?.payroll) {
      throw new Error(`Failed to record partial payment: ${JSON.stringify(partialPayData)}`);
    }
    const partialPayroll = partialPayData.data.payroll;
    console.log(`✅ Partial Payment Recorded: Total Paid: ₹${partialPayroll.total_paid}, Remaining Balance: ₹${partialPayroll.remaining_balance}, Status: ${partialPayroll.payment_status}`);
    if (partialPayroll.payment_status !== 'partially_paid') {
      throw new Error(`Expected partially_paid, got ${partialPayroll.payment_status}`);
    }

    // 17. Final Settlement Salary Payment
    console.log(`\n[17] POST /api/payroll/${p1.id}/pay (Final salary settlement via Bank Transfer)...`);
    const remainingAmt = parseFloat(partialPayroll.remaining_balance);
    const finalPayRes = await fetch(`${BASE_URL}/payroll/${p1.id}/pay`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amount: remainingAmt,
        paymentMethod: 'bank_transfer',
        transactionReference: 'NEFT-TEST-SETTLE-001',
        remarks: 'Final salary settlement for October'
      })
    });
    const finalPayData = await finalPayRes.json();
    if (finalPayRes.status !== 201 || !finalPayData.data?.payroll) {
      throw new Error(`Failed to record final payment: ${JSON.stringify(finalPayData)}`);
    }
    const settledPayroll = finalPayData.data.payroll;
    console.log(`✅ Final Settlement Recorded: Total Paid: ₹${settledPayroll.total_paid}, Remaining Balance: ₹${settledPayroll.remaining_balance}, Status: ${settledPayroll.payment_status}`);
    if (settledPayroll.payment_status !== 'paid' || parseFloat(settledPayroll.remaining_balance) !== 0) {
      throw new Error(`Expected paid with remaining_balance 0, got status: ${settledPayroll.payment_status}, balance: ${settledPayroll.remaining_balance}`);
    }

    // 18. Authorized Post-Finalization Adjustment
    console.log(`\n[18] POST /api/payroll/${p2.id}/adjust (Post-finalization adjustment: ₹1000 festive bonus)...`);
    const adjRes = await fetch(`${BASE_URL}/payroll/${p2.id}/adjust`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        adjustmentType: 'addition',
        amount: 1000.00,
        reason: 'Authorized management Diwali incentive'
      })
    });
    const adjData = await adjRes.json();
    if (adjRes.status !== 201 || !adjData.data?.payroll) {
      throw new Error(`Failed to add adjustment: ${JSON.stringify(adjData)}`);
    }
    console.log(`✅ Adjustment Applied: New Net Salary: ₹${adjData.data.payroll.net_salary}, Remaining Balance: ₹${adjData.data.payroll.remaining_balance}`);

    // 19. Official Printable Salary Slip Folio
    console.log(`\n[19] GET /api/payroll/${p1.id}/slip (Official printable salary slip folio)...`);
    const slipRes = await fetch(`${BASE_URL}/payroll/${p1.id}/slip`, { headers });
    const slipData = await slipRes.json();
    if (slipRes.status !== 200 || !slipData.data?.hotel) {
      throw new Error(`Failed to fetch salary slip folio: ${JSON.stringify(slipData)}`);
    }
    const slip = slipData.data;
    console.log(`✅ Official Salary Slip Generated:`);
    console.log(`   Hotel: ${slip.hotel.name} (${slip.hotel.gstin})`);
    console.log(`   Payslip: ${slip.payslipNumber} for ${slip.monthName} ${slip.payrollYear}`);
    console.log(`   Employee: ${slip.employee.fullName} (${slip.employee.employeeId}, ${slip.employee.department})`);
    console.log(`   Gross Earnings: ₹${slip.earnings.grossSalary}, Total Deductions: ₹${slip.deductions.totalDeductions}`);
    console.log(`   Net Payable: ₹${slip.netPayable}, Payment Status: ${slip.paymentStatus}`);
    console.log(`   Disbursements Recorded: ${slip.paymentSummary.payments.length} transactions`);

    // 20. Employee Lifetime Salary Profile & History
    console.log(`\n[20] GET /api/payroll/staff/${staff1.id} (Employee lifetime salary profile & history)...`);
    const empHistRes = await fetch(`${BASE_URL}/payroll/staff/${staff1.id}`, { headers });
    const empHistData = await empHistRes.json();
    if (empHistRes.status !== 200 || !empHistData.data?.summary) {
      throw new Error(`Failed to fetch employee salary history: ${JSON.stringify(empHistData)}`);
    }
    const history = empHistData.data;
    console.log(`✅ Employee Profile: Lifetime Earned: ₹${history.summary.lifetimeEarned}, Lifetime Paid: ₹${history.summary.lifetimePaid}, Outstanding: ₹${history.summary.currentOutstanding}`);

    // 21. Negative Test: Cannot delete finalized/paid payroll
    console.log(`\n[21] Negative Test: Attempting to delete finalized/paid payroll #${p1.id} -> 400...`);
    const badDelRes = await fetch(`${BASE_URL}/payroll/${p1.id}`, {
      method: 'DELETE',
      headers
    });
    const badDelData = await badDelRes.json();
    if (badDelRes.status === 400) {
      console.log(`✅ Correctly blocked deletion of finalized payroll with 400: ${badDelData.message}`);
    } else {
      throw new Error(`Expected 400, got ${badDelRes.status}`);
    }

    // 22. Safe deletion of draft payroll
    console.log('\n[22] DELETE /api/payroll/:id (Safe deletion of draft payroll)...');
    // Generate draft for staff 3
    const draftGenRes = await fetch(`${BASE_URL}/payroll/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        month: testMonth,
        year: testYear,
        records: [{ staffId: staff3.id, basicSalary: 40000.00, payableDays: 31 }]
      })
    });
    const draftGenData = await draftGenRes.json();
    const draftRecord = draftGenData.data[0];
    const delRes = await fetch(`${BASE_URL}/payroll/${draftRecord.id}`, {
      method: 'DELETE',
      headers
    });
    const delData = await delRes.json();
    if (delRes.status !== 200) {
      throw new Error(`Failed to delete draft payroll: ${JSON.stringify(delData)}`);
    }
    console.log(`✅ Draft payroll #${draftRecord.id} safely deleted.`);

    // 23. Cleanup temporary records
    console.log('\n[23] Cleaning up temporary test records from PostgreSQL...');
    await pool.query('DELETE FROM payroll_adjustments WHERE payroll_id = ANY($1)', [testPayrollIds]);
    await pool.query('DELETE FROM payroll_payments WHERE payroll_id = ANY($1)', [testPayrollIds]);
    await pool.query('DELETE FROM staff_payroll WHERE staff_id = ANY($1)', [testStaffIds]);
    await pool.query('DELETE FROM staff_attendance WHERE staff_id = ANY($1)', [testStaffIds]);
    await pool.query('DELETE FROM staff WHERE id = ANY($1)', [testStaffIds]);
    console.log('✅ Temporary test staff, attendance, payroll, and payment records cleanly removed.');

    console.log('\n====================================================');
    console.log('🎉 ALL 23 STAFF PAYROLL INTEGRATION TESTS PASSED (100%)!');
    console.log('====================================================\n');

  } catch (err) {
    console.error('\n❌ TEST SUITE FAILED:', err.message);
    try {
      if (testStaffIds.length > 0) {
        await pool.query('DELETE FROM payroll_adjustments WHERE payroll_id = ANY($1)', [testPayrollIds]);
        await pool.query('DELETE FROM payroll_payments WHERE payroll_id = ANY($1)', [testPayrollIds]);
        await pool.query('DELETE FROM staff_payroll WHERE staff_id = ANY($1)', [testStaffIds]);
        await pool.query('DELETE FROM staff_attendance WHERE staff_id = ANY($1)', [testStaffIds]);
        await pool.query('DELETE FROM staff WHERE id = ANY($1)', [testStaffIds]);
        console.log('🧹 Cleaned up test records after error.');
      }
    } catch (cleanupErr) {
      console.error('Error during cleanup:', cleanupErr.message);
    }
    process.exit(1);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

runTests();
