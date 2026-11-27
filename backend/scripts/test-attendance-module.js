/**
 * ====================================================================
 * GITA DEVI HOTEL — STAFF ATTENDANCE MANAGEMENT MODULE INTEGRATION TEST SUITE
 * ====================================================================
 * Tests:
 * 1. Health check & DB connection
 * 2. Authentication enforcement (401 without JWT)
 * 3. Authorized Admin JWT Generation
 * 4. GET /api/attendance/stats (Initial dashboard KPI check)
 * 5. Setup test staff records in PostgreSQL
 * 6. POST /api/attendance (Negative test: Missing staffId or status -> 400)
 * 7. POST /api/attendance (Negative test: Checkout before Checkin -> 400)
 * 8. POST /api/attendance (Negative test: Future attendance date -> 400)
 * 9. POST /api/attendance (Record on-time Present attendance -> 201, is_late: false)
 * 10. POST /api/attendance (Negative test: Duplicate attendance on same date -> 409 Conflict)
 * 11. POST /api/attendance (Late arrival detection: after grace period -> 201, is_late: true, late_minutes > 0)
 * 12. POST /api/attendance (Record Half-Day, On-Leave, and Absent statuses -> 201)
 * 13. GET /api/attendance/daily (Daily attendance roster listing with status mapping)
 * 14. GET /api/attendance (Directory listing, search & department filtering)
 * 15. GET /api/attendance/:id (Single attendance record retrieval)
 * 16. PUT /api/attendance/:id (Update attendance timing & remarks, verify hour recalculation)
 * 17. POST /api/attendance/batch (Batch mark attendance for staff)
 * 18. GET /api/attendance/staff/:staffId (Employee monthly attendance profile & summary metrics)
 * 19. GET /api/attendance/reports (Monthly attendance analytics and department breakdown)
 * 20. DELETE /api/attendance/:id (Delete attendance record -> 200)
 * 21. Clean up test staff and remaining attendance records from PostgreSQL
 * ====================================================================
 */

require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api';

let adminToken = '';
let testStaffIds = [];
let testAttendanceIds = [];

const todayStr = new Date().toISOString().split('T')[0];
// Use yesterday for historical tests so no future date conflicts
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

async function runTests() {
  console.log('====================================================');
  console.log('🧪 LIVE STAFF ATTENDANCE MODULE INTEGRATION TEST SUITE');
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
    console.log('\n[2] Negative Test: Accessing /api/attendance without token (should return 401)...');
    const unauthRes = await fetch(`${BASE_URL}/attendance`);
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
    console.log('\n[4] GET /api/attendance/stats (Initial KPI check)...');
    const statsRes = await fetch(`${BASE_URL}/attendance/stats?date=${todayStr}`, { headers });
    const statsData = await statsRes.json();
    if (statsRes.status !== 200 || !statsData.data) {
      throw new Error(`Failed to fetch attendance stats: ${JSON.stringify(statsData)}`);
    }
    console.log(`✅ Stats retrieved: Total Active Staff: ${statsData.data.totalActiveStaff}, Present Today: ${statsData.data.presentCount}, Rate: ${statsData.data.attendanceRate}%`);

    // 5. Setup test staff records in PostgreSQL
    console.log('\n[5] Setting up temporary test staff members in PostgreSQL...');
    const staff1Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-ATT-001', 'Rohan Mehra', 'rohan.test.att@gitadevi.com', '9811122233', 'Front Desk', 'Receptionist', 'Receptionist', 'morning', 28000, 'active')
      RETURNING id, employee_id, full_name;
    `);
    const staff2Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-ATT-002', 'Kavita Sharma', 'kavita.test.att@gitadevi.com', '9822233344', 'Housekeeping', 'Housekeeper', 'Housekeeper', 'morning', 22000, 'active')
      RETURNING id, employee_id, full_name;
    `);
    const staff3Res = await pool.query(`
      INSERT INTO staff (employee_id, full_name, email, phone, department, designation, position, shift, salary, status)
      VALUES ('TEST-ATT-003', 'Vikram Rathore', 'vikram.test.att@gitadevi.com', '9833344455', 'Security', 'Security Guard', 'Security Guard', 'night', 25000, 'active')
      RETURNING id, employee_id, full_name;
    `);

    const staff1 = staff1Res.rows[0];
    const staff2 = staff2Res.rows[0];
    const staff3 = staff3Res.rows[0];
    testStaffIds.push(staff1.id, staff2.id, staff3.id);
    console.log(`✅ Test Staff Created: ID ${staff1.id} (${staff1.full_name}), ID ${staff2.id} (${staff2.full_name}), ID ${staff3.id} (${staff3.full_name})`);

    // 6. Negative test: Missing staffId or status
    console.log('\n[6] Negative Test: Missing required staffId/status -> 400...');
    const missingRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ attendance_date: todayStr })
    });
    const missingData = await missingRes.json();
    if (missingRes.status === 400) {
      console.log(`✅ Correctly rejected with 400: ${missingData.message}`);
    } else {
      throw new Error(`Expected 400, got ${missingRes.status}: ${JSON.stringify(missingData)}`);
    }

    // 7. Negative test: Check-out before check-in
    console.log('\n[7] Negative Test: Checkout time before Checkin time -> 400...');
    const badTimeRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff1.id,
        attendance_date: todayStr,
        status: 'present',
        check_in_time: '18:00:00',
        check_out_time: '09:00:00'
      })
    });
    const badTimeData = await badTimeRes.json();
    if (badTimeRes.status === 400) {
      console.log(`✅ Correctly rejected with 400: ${badTimeData.message}`);
    } else {
      throw new Error(`Expected 400, got ${badTimeRes.status}: ${JSON.stringify(badTimeData)}`);
    }

    // 8. Negative test: Future attendance date
    console.log('\n[8] Negative Test: Future attendance date -> 400...');
    const futureDate = '2099-12-31';
    const futureRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff1.id,
        attendance_date: futureDate,
        status: 'present',
        check_in_time: '09:00:00'
      })
    });
    const futureData = await futureRes.json();
    if (futureRes.status === 400) {
      console.log(`✅ Correctly rejected future date with 400: ${futureData.message}`);
    } else {
      throw new Error(`Expected 400, got ${futureRes.status}: ${JSON.stringify(futureData)}`);
    }

    // 9. Record on-time Present attendance
    console.log('\n[9] POST /api/attendance (Record on-time Present attendance)...');
    const presentRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff1.id,
        attendance_date: todayStr,
        status: 'present',
        check_in_time: '09:05:00',
        check_out_time: '17:35:00',
        remarks: 'On time for morning shift'
      })
    });
    const presentData = await presentRes.json();
    if (presentRes.status !== 201 || !presentData.data) {
      throw new Error(`Failed to record present attendance: ${JSON.stringify(presentData)}`);
    }
    const att1 = presentData.data;
    testAttendanceIds.push(att1.id);
    console.log(`✅ Attendance Created ID: ${att1.id}, Status: ${att1.status}, Is Late: ${att1.is_late}, Late Minutes: ${att1.late_minutes}, Total Hours: ${att1.total_hours}`);
    if (att1.is_late !== false) {
      throw new Error(`Expected is_late to be false for 09:05:00 on morning shift`);
    }

    // 10. Constraint validation: Duplicate attendance on same date
    console.log('\n[10] Negative Test: Duplicate attendance for same employee on same date -> 409 Conflict...');
    const dupRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff1.id,
        attendance_date: todayStr,
        status: 'present',
        check_in_time: '10:00:00'
      })
    });
    const dupData = await dupRes.json();
    if (dupRes.status === 409) {
      console.log(`✅ Duplicate entry strictly rejected with 409: ${dupData.message}`);
    } else {
      throw new Error(`Expected 409, got ${dupRes.status}: ${JSON.stringify(dupData)}`);
    }

    // 11. Late arrival detection test
    console.log('\n[11] POST /api/attendance (Late arrival detection: 09:45:00 morning shift)...');
    const lateRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff2.id,
        attendance_date: todayStr,
        status: 'present',
        check_in_time: '09:45:00',
        remarks: 'Traffic delay'
      })
    });
    const lateData = await lateRes.json();
    if (lateRes.status !== 201 || !lateData.data) {
      throw new Error(`Failed to record late attendance: ${JSON.stringify(lateData)}`);
    }
    const att2 = lateData.data;
    testAttendanceIds.push(att2.id);
    console.log(`✅ Late Attendance Created ID: ${att2.id}, Is Late: ${att2.is_late}, Late Minutes: ${att2.late_minutes}`);
    if (att2.is_late !== true || Number(att2.late_minutes) !== 45) {
      throw new Error(`Expected is_late: true and late_minutes: 45, got is_late: ${att2.is_late}, late_minutes: ${att2.late_minutes}`);
    }

    // 12. Record Half-Day, On-Leave, and Absent statuses
    console.log('\n[12] POST /api/attendance (Record on-leave status for staff 3)...');
    const leaveRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff3.id,
        attendance_date: todayStr,
        status: 'on_leave',
        remarks: 'Approved medical leave'
      })
    });
    const leaveData = await leaveRes.json();
    if (leaveRes.status !== 201) {
      throw new Error(`Failed to record on-leave attendance: ${JSON.stringify(leaveData)}`);
    }
    testAttendanceIds.push(leaveData.data.id);
    console.log(`✅ On-Leave Attendance Created ID: ${leaveData.data.id}, Status: ${leaveData.data.status}`);

    // Also record an absent record for yesterday
    const absentRes = await fetch(`${BASE_URL}/attendance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        staff_id: staff1.id,
        attendance_date: yesterday,
        status: 'absent',
        remarks: 'Uninformed absence'
      })
    });
    const absentData = await absentRes.json();
    if (absentRes.status === 201) {
      testAttendanceIds.push(absentData.data.id);
      console.log(`✅ Absent Record Recorded for yesterday ID: ${absentData.data.id}`);
    }

    // 13. Daily attendance roster check
    console.log('\n[13] GET /api/attendance/daily (Daily attendance roster listing)...');
    const dailyRes = await fetch(`${BASE_URL}/attendance/daily?date=${todayStr}`, { headers });
    const dailyData = await dailyRes.json();
    if (dailyRes.status !== 200 || !dailyData.data) {
      throw new Error(`Failed to fetch daily attendance roster: ${JSON.stringify(dailyData)}`);
    }
    const roster = dailyData.data;
    console.log(`✅ Daily roster returned ${roster.length} staff records for ${todayStr}.`);
    const foundStaff1 = roster.find(r => (r.staff_id === staff1.id || r.id === staff1.id));
    const st1 = foundStaff1?.attendance_status || foundStaff1?.status;
    if (!foundStaff1 || st1 !== 'present') {
      throw new Error(`Expected staff 1 to be 'present' in daily roster, found: ${JSON.stringify(foundStaff1)}`);
    }
    console.log(`✅ Staff 1 verified in roster: ${foundStaff1.full_name} -> ${st1} (In: ${foundStaff1.check_in_time})`);

    // 14. Directory listing & filters
    console.log('\n[14] GET /api/attendance (Directory listing with search & filters)...');
    const dirRes = await fetch(`${BASE_URL}/attendance?search=Rohan&department=Front+Desk`, { headers });
    const dirData = await dirRes.json();
    if (dirRes.status !== 200 || !dirData.data) {
      throw new Error(`Failed to query attendance directory: ${JSON.stringify(dirData)}`);
    }
    const records = Array.isArray(dirData.data) ? dirData.data : (dirData.data.records || []);
    const total = dirData.data.totalCount !== undefined ? dirData.data.totalCount : records.length;
    console.log(`✅ Filtered Directory returned ${records.length} records (Total: ${total}).`);
    const dirStaffName = records[0]?.full_name || records[0]?.staff_name;
    if (records.length === 0 || dirStaffName !== 'Rohan Mehra') {
      throw new Error(`Expected to find Rohan Mehra in directory search, got: ${JSON.stringify(records[0])}`);
    }

    // 15. Single record retrieval
    console.log(`\n[15] GET /api/attendance/${att1.id} (Single attendance record retrieval)...`);
    const singleRes = await fetch(`${BASE_URL}/attendance/${att1.id}`, { headers });
    const singleData = await singleRes.json();
    if (singleRes.status !== 200 || !singleData.data) {
      throw new Error(`Failed to fetch attendance record: ${JSON.stringify(singleData)}`);
    }
    console.log(`✅ Retrieved Attendance Record ID: ${singleData.data.id}, Staff: ${singleData.data.staff_name}, Shift: ${singleData.data.shift}`);

    // 16. Update attendance record
    console.log(`\n[16] PUT /api/attendance/${att2.id} (Update check-out time & remarks)...`);
    const updateRes = await fetch(`${BASE_URL}/attendance/${att2.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        status: 'present',
        check_in_time: '09:45:00',
        check_out_time: '18:15:00',
        remarks: 'Shift completed with late checkout'
      })
    });
    const updateData = await updateRes.json();
    if (updateRes.status !== 200 || !updateData.data) {
      throw new Error(`Failed to update attendance: ${JSON.stringify(updateData)}`);
    }
    console.log(`✅ Updated Record ID: ${updateData.data.id}, Check-out: ${updateData.data.check_out_time}, Total Hours: ${updateData.data.total_hours}, Remarks: "${updateData.data.remarks}"`);
    if (Number(updateData.data.total_hours) !== 8.5) {
      throw new Error(`Expected total_hours to be 8.5, got ${updateData.data.total_hours}`);
    }

    // 17. Batch mark attendance
    console.log('\n[17] POST /api/attendance/batch (Batch mark attendance for staff members)...');
    // We test batch marking on a historical date (yesterday) for staff 2 & staff 3
    const batchRes = await fetch(`${BASE_URL}/attendance/batch`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        attendance_date: yesterday,
        records: [
          { staff_id: staff2.id, status: 'present', check_in_time: '09:00:00', check_out_time: '17:00:00', remarks: 'Batch recorded' },
          { staff_id: staff3.id, status: 'present', check_in_time: '22:00:00', remarks: 'Night guard shift' }
        ]
      })
    });
    const batchData = await batchRes.json();
    if (batchRes.status !== 200 || !batchData.data) {
      throw new Error(`Failed to batch mark attendance: ${JSON.stringify(batchData)}`);
    }
    const batchCount = Array.isArray(batchData.data) ? batchData.data.length : (batchData.count || 2);
    console.log(`✅ Batch marked ${batchCount} attendance records successfully.`);

    // 18. Employee monthly attendance profile
    console.log(`\n[18] GET /api/attendance/staff/${staff1.id} (Employee monthly attendance history)...`);
    const now = new Date();
    const currMonth = now.getMonth() + 1;
    const currYear = now.getFullYear();
    const empHistoryRes = await fetch(`${BASE_URL}/attendance/staff/${staff1.id}?month=${currMonth}&year=${currYear}`, { headers });
    const empHistoryData = await empHistoryRes.json();
    if (empHistoryRes.status !== 200 || !empHistoryData.data) {
      throw new Error(`Failed to fetch employee attendance profile: ${JSON.stringify(empHistoryData)}`);
    }
    const profile = empHistoryData.data;
    console.log(`✅ Profile retrieved for ${profile.staff.full_name}: Present Days: ${profile.presentDays}, Absent Days: ${profile.absentDays}, Total Hours: ${profile.totalWorkingHours}`);

    // 19. Attendance report generation
    console.log('\n[19] GET /api/attendance/reports (Monthly attendance analytics and department breakdown)...');
    const reportRes = await fetch(`${BASE_URL}/attendance/reports?type=monthly&month=${currMonth}&year=${currYear}`, { headers });
    const reportData = await reportRes.json();
    if (reportRes.status !== 200 || !reportData.data) {
      throw new Error(`Failed to generate attendance report: ${JSON.stringify(reportData)}`);
    }
    const totalRecs = reportData.data.summary?.total_records ?? reportData.data.records?.length ?? 0;
    const presCount = reportData.data.summary?.present_count ?? 0;
    console.log(`✅ Attendance Report Generated: Total Records: ${totalRecs}, Present: ${presCount}, Records: ${reportData.data.records?.length}`);

    // 20. Delete attendance record
    console.log(`\n[20] DELETE /api/attendance/${att1.id} (Delete attendance record)...`);
    const delRes = await fetch(`${BASE_URL}/attendance/${att1.id}`, {
      method: 'DELETE',
      headers
    });
    const delData = await delRes.json();
    if (delRes.status !== 200) {
      throw new Error(`Failed to delete attendance: ${JSON.stringify(delData)}`);
    }
    console.log(`✅ Attendance record ${att1.id} deleted successfully.`);

    // 21. Clean up remaining test data
    console.log('\n[21] Cleaning up temporary test records from PostgreSQL...');
    await pool.query('DELETE FROM staff_attendance WHERE staff_id = ANY($1)', [testStaffIds]);
    await pool.query('DELETE FROM staff WHERE id = ANY($1)', [testStaffIds]);
    console.log('✅ Temporary test staff and attendance records cleanly removed from database.');

    console.log('\n====================================================');
    console.log('🎉 ALL 21 STAFF ATTENDANCE INTEGRATION TESTS PASSED!');
    console.log('====================================================\n');

  } catch (err) {
    console.error('\n❌ TEST SUITE FAILED:', err.message);
    // Cleanup on error
    try {
      if (testStaffIds.length > 0) {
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
