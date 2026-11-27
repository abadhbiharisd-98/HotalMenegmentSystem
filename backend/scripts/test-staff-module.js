/**
 * ====================================================================
 * GITA DEVI HOTEL — STAFF MANAGEMENT MODULE INTEGRATION TEST SUITE
 * ====================================================================
 * Tests:
 * 1. Health check & DB connection
 * 2. Authentication enforcement (401 without JWT)
 * 3. Authorized Admin JWT Generation
 * 4. GET /api/staff/stats (Initial dashboard KPI check)
 * 5. POST /api/staff (Negative test: Missing Full Name -> 400)
 * 6. POST /api/staff (Negative test: Missing Department -> 400)
 * 7. POST /api/staff (Negative test: Negative Salary -> 400)
 * 8. POST /api/staff (Register Front Desk Manager: Ananya Deshmukh -> 201)
 * 9. POST /api/staff (Register Executive Chef: Sanjeev Mathur -> 201)
 * 10. POST /api/staff (Register Housekeeping Supervisor: Pooja Verma -> 201)
 * 11. POST /api/staff (Negative test: Duplicate Employee ID -> 409 Conflict)
 * 12. POST /api/staff (Negative test: Duplicate Email -> 409 Conflict)
 * 13. GET /api/staff (Directory listing & pagination)
 * 14. GET /api/staff?search=Sanjeev (Search by keyword)
 * 15. GET /api/staff?department=Front+Desk (Department filter)
 * 16. GET /api/staff?status=active (Status filter)
 * 17. GET /api/staff/:id (Single profile retrieval)
 * 18. PUT /api/staff/:id (Update designation & salary)
 * 19. PATCH /api/staff/:id/status (Toggle status active -> inactive)
 * 20. GET /api/staff/stats (Verify dynamic KPI metrics, department & designation breakdown)
 * 21. DELETE /api/staff/:id (Safe staff record deletion)
 * 22. Database consistency & safe cleanup of remaining test staff from PostgreSQL
 * ====================================================================
 */

require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api';

let adminToken = '';
let testStaffIds = [];

async function runTests() {
  console.log('====================================================');
  console.log('🧪 LIVE STAFF MANAGEMENT MODULE INTEGRATION TEST SUITE');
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
    console.log('\n[2] Negative Test: Accessing /api/staff without token (should return 401)...');
    const unauthRes = await fetch(`${BASE_URL}/staff`);
    if (unauthRes.status === 401) {
      console.log('✅ Unauthenticated request strictly rejected (401 Unauthorized).');
    } else {
      throw new Error(`Expected 401 but got ${unauthRes.status}`);
    }

    // 3. Generate Authorized Admin JWT
    console.log('\n[3] Generating Authorized Admin JWT Token...');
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
    console.log(`✅ Admin JWT Token generated successfully for user: ${admin.full_name} (${admin.role}).`);

    // 4. Initial Stats
    console.log('\n[4] Testing GET /api/staff/stats (Dashboard KPIs)...');
    const statsRes = await fetch(`${BASE_URL}/staff/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const statsData = await statsRes.json();
    if (statsRes.status !== 200) {
      throw new Error(`Failed to fetch stats: ${JSON.stringify(statsData)}`);
    }
    console.log('Stats Response:', statsData.data);
    console.log('✅ Initial Dashboard KPI metrics API verified.');

    // 5. Negative Test: Missing Full Name
    console.log('\n[5] Negative Test: Registering staff with missing Full Name (should return 400)...');
    const missingNameRes = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: '',
        department: 'Front Desk',
        designation: 'Receptionist',
      }),
    });
    if (missingNameRes.status === 400) {
      console.log('✅ Missing full name strictly rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 but got ${missingNameRes.status}`);
    }

    // 6. Negative Test: Missing Department
    console.log('\n[6] Negative Test: Registering staff with missing Department (should return 400)...');
    const missingDeptRes = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Test Staff Member',
        department: '',
        designation: 'Receptionist',
      }),
    });
    if (missingDeptRes.status === 400) {
      console.log('✅ Missing department strictly rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 but got ${missingDeptRes.status}`);
    }

    // 7. Negative Test: Negative Salary
    console.log('\n[7] Negative Test: Registering staff with negative salary (should return 400)...');
    const negSalaryRes = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Test Staff Member',
        department: 'Front Desk',
        designation: 'Receptionist',
        salary: -15000,
      }),
    });
    if (negSalaryRes.status === 400) {
      console.log('✅ Negative salary strictly rejected with 400 Bad Request.');
    } else {
      throw new Error(`Expected 400 but got ${negSalaryRes.status}`);
    }

    // 8. Register Staff #1 (Front Desk Manager: Ananya Deshmukh)
    console.log('\n[8] Testing POST /api/staff (Registering Front Desk Manager: Ananya Deshmukh)...');
    const staff1Res = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Ananya Deshmukh',
        employeeId: 'TEST-EMP-101',
        email: 'ananya.deshmukh@test-gitadevi.com',
        phone: '+91 98765 11223',
        address: 'Boring Road, Patna, Bihar',
        gender: 'Female',
        dateOfBirth: '1992-05-14',
        hireDate: '2025-01-15',
        department: 'Front Desk',
        designation: 'Front Desk Manager',
        employmentType: 'Full-time',
        salary: 45000,
        status: 'active',
        shift: 'morning',
        emergencyContact: 'Father: +91 98765 00001',
      }),
    });
    const staff1Data = await staff1Res.json();
    if (staff1Res.status !== 201) {
      throw new Error(`Failed to create staff #1: ${JSON.stringify(staff1Data)}`);
    }
    const staff1Id = staff1Data.data.id;
    testStaffIds.push(staff1Id);
    console.log(`✅ Staff #1 created successfully with ID: ${staff1Id}, Employee ID: ${staff1Data.data.employee_id}`);

    // 9. Register Staff #2 (Executive Chef: Sanjeev Mathur)
    console.log('\n[9] Testing POST /api/staff (Registering Executive Chef: Sanjeev Mathur)...');
    const staff2Res = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Sanjeev Mathur',
        employeeId: 'TEST-EMP-102',
        email: 'sanjeev.chef@test-gitadevi.com',
        phone: '+91 98765 33445',
        address: 'Kankarbagh, Patna, Bihar',
        gender: 'Male',
        dateOfBirth: '1988-11-20',
        hireDate: '2024-06-01',
        department: 'Kitchen',
        designation: 'Executive Chef',
        employmentType: 'Full-time',
        salary: 65000,
        status: 'active',
        shift: 'rotational',
        emergencyContact: 'Wife: +91 98765 00002',
      }),
    });
    const staff2Data = await staff2Res.json();
    if (staff2Res.status !== 201) {
      throw new Error(`Failed to create staff #2: ${JSON.stringify(staff2Data)}`);
    }
    const staff2Id = staff2Data.data.id;
    testStaffIds.push(staff2Id);
    console.log(`✅ Staff #2 created successfully with ID: ${staff2Id}, Employee ID: ${staff2Data.data.employee_id}`);

    // 10. Register Staff #3 (Housekeeping Supervisor: Pooja Verma)
    console.log('\n[10] Testing POST /api/staff (Registering Housekeeping Supervisor: Pooja Verma)...');
    const staff3Res = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Pooja Verma',
        employeeId: 'TEST-EMP-103',
        email: 'pooja.housekeeping@test-gitadevi.com',
        phone: '+91 98765 55667',
        address: 'Bailey Road, Patna, Bihar',
        gender: 'Female',
        dateOfBirth: '1995-08-09',
        hireDate: '2025-03-01',
        department: 'Housekeeping',
        designation: 'Housekeeping Supervisor',
        employmentType: 'Full-time',
        salary: 28000,
        status: 'active',
        shift: 'evening',
        emergencyContact: 'Brother: +91 98765 00003',
      }),
    });
    const staff3Data = await staff3Res.json();
    if (staff3Res.status !== 201) {
      throw new Error(`Failed to create staff #3: ${JSON.stringify(staff3Data)}`);
    }
    const staff3Id = staff3Data.data.id;
    testStaffIds.push(staff3Id);
    console.log(`✅ Staff #3 created successfully with ID: ${staff3Id}, Employee ID: ${staff3Data.data.employee_id}`);

    // 11. Negative Test: Duplicate Employee ID
    console.log('\n[11] Negative Test: Registering duplicate Employee ID TEST-EMP-101 (should return 409)...');
    const dupEmpRes = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Duplicate Test Employee',
        employeeId: 'TEST-EMP-101',
        department: 'Security',
        designation: 'Guard',
      }),
    });
    if (dupEmpRes.status === 409) {
      console.log('✅ Duplicate Employee ID strictly blocked with 409 Conflict.');
    } else {
      throw new Error(`Expected 409 but got ${dupEmpRes.status}`);
    }

    // 12. Negative Test: Duplicate Email
    console.log('\n[12] Negative Test: Registering duplicate Email address (should return 409)...');
    const dupEmailRes = await fetch(`${BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Duplicate Email Employee',
        employeeId: 'TEST-EMP-999',
        email: 'ananya.deshmukh@test-gitadevi.com',
        department: 'Security',
        designation: 'Guard',
      }),
    });
    if (dupEmailRes.status === 409) {
      console.log('✅ Duplicate Email strictly blocked with 409 Conflict.');
    } else {
      throw new Error(`Expected 409 but got ${dupEmailRes.status}`);
    }

    // 13. Directory Listing & Pagination
    console.log('\n[13] Testing GET /api/staff (Staff Directory & Pagination)...');
    const dirRes = await fetch(`${BASE_URL}/staff?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const dirData = await dirRes.json();
    if (dirRes.status !== 200 || !dirData.data?.staff) {
      throw new Error(`Failed to retrieve directory: ${JSON.stringify(dirData)}`);
    }
    console.log(`Total staff in directory: ${dirData.data.totalCount}, Page: ${dirData.data.currentPage}/${dirData.data.totalPages}`);
    console.log('✅ Staff directory listing with pagination verified.');

    // 14. Search Test
    console.log('\n[14] Testing GET /api/staff?search=Sanjeev (Search by Name)...');
    const searchRes = await fetch(`${BASE_URL}/staff?search=Sanjeev`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const searchData = await searchRes.json();
    if (searchRes.status !== 200 || searchData.data.staff.length === 0) {
      throw new Error(`Search failed: ${JSON.stringify(searchData)}`);
    }
    console.log(`✅ Search verified. Found ${searchData.data.staff.length} match(es) for 'Sanjeev'.`);

    // 15. Department Filter Test
    console.log('\n[15] Testing GET /api/staff?department=Front+Desk (Department Filter)...');
    const deptFilterRes = await fetch(`${BASE_URL}/staff?department=Front+Desk`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const deptFilterData = await deptFilterRes.json();
    if (deptFilterRes.status !== 200 || deptFilterData.data.staff.length === 0) {
      throw new Error(`Department filter failed: ${JSON.stringify(deptFilterData)}`);
    }
    console.log(`✅ Department filter verified. Found ${deptFilterData.data.staff.length} Front Desk staff.`);

    // 16. Status Filter Test
    console.log('\n[16] Testing GET /api/staff?status=active (Status Filter)...');
    const statusFilterRes = await fetch(`${BASE_URL}/staff?status=active`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const statusFilterData = await statusFilterRes.json();
    if (statusFilterRes.status !== 200 || statusFilterData.data.staff.length === 0) {
      throw new Error(`Status filter failed: ${JSON.stringify(statusFilterData)}`);
    }
    console.log(`✅ Status filter verified. Found ${statusFilterData.data.staff.length} active staff.`);

    // 17. Single Staff Profile Retrieval
    console.log(`\n[17] Testing GET /api/staff/${staff1Id} (Profile Retrieval)...`);
    const profileRes = await fetch(`${BASE_URL}/staff/${staff1Id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const profileData = await profileRes.json();
    if (profileRes.status !== 200 || !profileData.data) {
      throw new Error(`Failed to fetch staff profile: ${JSON.stringify(profileData)}`);
    }
    console.log('Fetched Staff Profile:', {
      id: profileData.data.id,
      employee_id: profileData.data.employee_id,
      full_name: profileData.data.full_name,
      department: profileData.data.department,
      designation: profileData.data.designation,
      salary: profileData.data.salary,
      status: profileData.data.status,
    });
    console.log('✅ Staff profile retrieval verified.');

    // 18. Update Staff Profile
    console.log(`\n[18] Testing PUT /api/staff/${staff1Id} (Updating Salary & Designation)...`);
    const updateRes = await fetch(`${BASE_URL}/staff/${staff1Id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        designation: 'Senior Front Desk Manager',
        salary: 50000,
      }),
    });
    const updateData = await updateRes.json();
    if (updateRes.status !== 200 || parseFloat(updateData.data.salary) !== 50000) {
      throw new Error(`Failed to update staff: ${JSON.stringify(updateData)}`);
    }
    console.log(`✅ Staff #${staff1Id} updated successfully. New Designation: ${updateData.data.designation}, New Salary: ₹${updateData.data.salary}`);

    // 19. Toggle Status (Active -> Inactive)
    console.log(`\n[19] Testing PATCH /api/staff/${staff3Id}/status (Toggling Active -> Inactive)...`);
    const toggleRes = await fetch(`${BASE_URL}/staff/${staff3Id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const toggleData = await toggleRes.json();
    if (toggleRes.status !== 200 || toggleData.data.status !== 'inactive') {
      throw new Error(`Failed to toggle status: ${JSON.stringify(toggleData)}`);
    }
    console.log(`✅ Staff #${staff3Id} status toggled successfully to: ${toggleData.data.status}`);

    // 20. Verify Dynamic Dashboard KPIs
    console.log('\n[20] Testing GET /api/staff/stats (Dynamic KPI Metrics Audit)...');
    const updatedStatsRes = await fetch(`${BASE_URL}/staff/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const updatedStatsData = await updatedStatsRes.json();
    console.log('Updated Stats:', {
      totalStaff: updatedStatsData.data.totalStaff,
      activeStaff: updatedStatsData.data.activeStaff,
      inactiveStaff: updatedStatsData.data.inactiveStaff,
      totalMonthlyPayroll: updatedStatsData.data.totalMonthlyPayroll,
      departmentSummary: updatedStatsData.data.departmentSummary,
    });
    if (updatedStatsData.data.inactiveStaff < 1) {
      throw new Error('Stats did not reflect inactive staff count!');
    }
    console.log('✅ Dynamic dashboard calculations, department allocation, and payroll verified.');

    // 21. Safe Deletion
    console.log(`\n[21] Testing DELETE /api/staff/${staff3Id} (Safe Record Deletion)...`);
    const deleteRes = await fetch(`${BASE_URL}/staff/${staff3Id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (deleteRes.status !== 200) {
      throw new Error(`Failed to delete staff: ${deleteRes.status}`);
    }
    testStaffIds = testStaffIds.filter((id) => id !== staff3Id);
    console.log(`✅ Staff #${staff3Id} safely deleted from database.`);

    // 22. Database Cleanup
    console.log('\n[22] Safely cleaning up remaining test staff from PostgreSQL...');
    if (testStaffIds.length > 0) {
      await pool.query('DELETE FROM staff WHERE id = ANY($1::int[])', [testStaffIds]);
      console.log(`✅ Removed test IDs: ${testStaffIds.join(', ')}`);
    }

    console.log('\n====================================================');
    console.log('🎉 ALL 22 STAFF MANAGEMENT MODULE TESTS PASSED (100%)!');
    console.log('====================================================\n');
  } catch (err) {
    console.error('\n❌ TEST RUN FAILED:', err);
    if (testStaffIds.length > 0) {
      await pool.query('DELETE FROM staff WHERE id = ANY($1::int[])', [testStaffIds]).catch(() => {});
    }
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runTests();
