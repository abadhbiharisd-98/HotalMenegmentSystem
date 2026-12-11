/**
 * Live HTTP & PostgreSQL E2E Test Suite:
 * Reports & Analytics, Settings, Digital Register, Housekeeping, Maintenance
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api';
let adminToken = '';
let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    failed++;
    throw new Error(`Assertion failed: ${msg}`);
  }
}

async function req(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log('========================================================================');
  console.log('LIVE HTTP E2E SUITE: REPORTS, SETTINGS, REGISTER, HOUSEKEEPING, MAINT.');
  console.log('========================================================================\n');

  let createdRegId = null;
  let createdHkId = null;
  let createdMaintId = null;
  let originalSettings = null;
  let testRoom = null;

  try {
    const adminRes = await pool.query("SELECT * FROM users WHERE role IN ('SUPER_ADMIN', 'admin') LIMIT 1;");
    const admin = adminRes.rows[0];
    assert(!!admin, 'Admin user exists in PostgreSQL');
    adminToken = generateToken({ id: admin.id, email: admin.email, role: admin.role, fullName: admin.full_name });

    // Auth guard test
    const unauth = await fetch(`${BASE_URL}/reports/overview`);
    assert(unauth.status === 401, 'Unauthenticated request to /api/reports/overview rejected with 401');

    // 1. REPORTS & ANALYTICS
    console.log('\n--- 1. REPORTS & ANALYTICS ---');
    const repOv = await req('/reports/overview?startDate=2026-01-01&endDate=2026-12-31');
    assert(repOv.status === 200 && repOv.data.success === true, 'GET /reports/overview returned 200');
    assert(typeof repOv.data.data.financials?.netRevenue === 'number', 'Financials netRevenue returned as number');
    assert(typeof repOv.data.data.occupancy?.occupancyRate === 'number', 'Occupancy rate calculated');
    assert(Array.isArray(repOv.data.data.breakdowns?.dailyTrend), 'Daily trend series returned');

    const repBk = await req('/reports/bookings?startDate=2026-01-01&endDate=2026-12-31');
    assert(repBk.status === 200 && Array.isArray(repBk.data.data), 'GET /reports/bookings returned 200 with array');

    // 2. SETTINGS
    console.log('\n--- 2. SETTINGS ---');
    const getSet = await req('/settings');
    assert(getSet.status === 200 && getSet.data.data?.hotel_name, 'GET /settings returned hotel configuration');
    originalSettings = getSet.data.data;

    const updSet = await req('/settings', {
      method: 'PUT',
      body: { ...originalSettings, default_room_gst_rate: 15, invoice_footer_note: 'Audit Test Note' },
    });
    assert(updSet.status === 200 && Number(updSet.data.data.default_room_gst_rate) === 15, 'PUT /settings persisted GST rate update');

    const badSet = await req('/settings', {
      method: 'PUT',
      body: { ...originalSettings, default_room_gst_rate: 150 },
    });
    assert(badSet.status === 400, 'Invalid GST rate (>100%) rejected with 400');

    // 3. DIGITAL REGISTER
    console.log('\n--- 3. DIGITAL REGISTER ---');
    const regCreate = await req('/digital-register', {
      method: 'POST',
      body: {
        register_type: 'visitor',
        person_name: 'E2E Test Visitor',
        phone: '9876543210',
        purpose: 'Delivering banquet floral arrangement',
        vehicle_number: 'RJ14-TEST-01',
      },
    });
    assert(regCreate.status === 201 && regCreate.data.data?.id, 'POST /digital-register created entry (201)');
    createdRegId = regCreate.data.data.id;

    const regSearch = await req('/digital-register?search=RJ14-TEST-01');
    assert(regSearch.status === 200 && regSearch.data.data.some((e) => e.id === createdRegId), 'GET /digital-register search found entry');

    const regUpd = await req(`/digital-register/${createdRegId}`, {
      method: 'PUT',
      body: { status: 'checked_out' },
    });
    assert(regUpd.status === 200 && regUpd.data.data.status === 'checked_out' && regUpd.data.data.out_time, 'PUT /digital-register checked out visitor and stamped out_time');

    const regStats = await req('/digital-register/stats');
    assert(regStats.status === 200 && typeof regStats.data.data.total_entries === 'number', 'GET /digital-register/stats returned live counts');

    const regDel = await req(`/digital-register/${createdRegId}`, { method: 'DELETE' });
    assert(regDel.status === 200, 'DELETE /digital-register/:id removed test entry');
    createdRegId = null;

    // 4. HOUSEKEEPING
    console.log('\n--- 4. HOUSEKEEPING ---');
    const rmRes = await pool.query("SELECT * FROM rooms WHERE status = 'available' LIMIT 1;");
    testRoom = rmRes.rows[0];
    assert(!!testRoom, 'Found available room for housekeeping/maintenance sync test');

    const hkCreate = await req('/housekeeping', {
      method: 'POST',
      body: {
        room_id: testRoom.id,
        task_type: 'deep_cleaning',
        priority: 'high',
        status: 'in_progress',
        notes: 'E2E Housekeeping test',
        sync_room_status: true,
      },
    });
    assert(hkCreate.status === 201 && hkCreate.data.data?.id, 'POST /housekeeping assigned task (201)');
    createdHkId = hkCreate.data.data.id;

    const rmDuringHk = await pool.query('SELECT status FROM rooms WHERE id = $1;', [testRoom.id]);
    assert(rmDuringHk.rows[0].status === 'cleaning', 'Room status synced to "cleaning" when task started');

    const hkComplete = await req(`/housekeeping/${createdHkId}`, {
      method: 'PUT',
      body: { status: 'completed' },
    });
    assert(hkComplete.status === 200 && hkComplete.data.data.status === 'completed', 'PUT /housekeeping marked task completed');

    const rmAfterHk = await pool.query('SELECT status FROM rooms WHERE id = $1;', [testRoom.id]);
    assert(rmAfterHk.rows[0].status === 'available', 'Room status restored to "available" upon completion');

    const hkDel = await req(`/housekeeping/${createdHkId}`, { method: 'DELETE' });
    assert(hkDel.status === 200, 'DELETE /housekeeping/:id cleaned up test task');
    createdHkId = null;

    // 5. MAINTENANCE
    console.log('\n--- 5. MAINTENANCE ---');
    const mCreate = await req('/maintenance', {
      method: 'POST',
      body: {
        room_id: testRoom.id,
        category: 'hvac',
        title: 'E2E AC Cooling Check',
        priority: 'high',
        status: 'open',
        estimated_cost: 500,
        mark_room_maintenance: true,
      },
    });
    assert(mCreate.status === 201 && mCreate.data.data?.ticket_number, 'POST /maintenance created ticket (201)');
    createdMaintId = mCreate.data.data.id;

    const rmDuringMaint = await pool.query('SELECT status FROM rooms WHERE id = $1;', [testRoom.id]);
    assert(rmDuringMaint.rows[0].status === 'maintenance', 'Room status synced to "maintenance" when ticket opened');

    const mResolve = await req(`/maintenance/${createdMaintId}`, {
      method: 'PUT',
      body: { status: 'resolved', actual_cost: 450, resolution_notes: 'Filter cleaned' },
    });
    assert(mResolve.status === 200 && mResolve.data.data.status === 'resolved', 'PUT /maintenance resolved ticket');

    const rmAfterMaint = await pool.query('SELECT status FROM rooms WHERE id = $1;', [testRoom.id]);
    assert(rmAfterMaint.rows[0].status === 'available', 'Room status restored to "available" when ticket resolved');

    const mDel = await req(`/maintenance/${createdMaintId}`, { method: 'DELETE' });
    assert(mDel.status === 200, 'DELETE /maintenance/:id cleaned up test ticket');
    createdMaintId = null;

    console.log('\n========================================================================');
    console.log(`FINAL MODULES E2E SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('Test failed:', err.message);
    process.exitCode = 1;
  } finally {
    if (originalSettings) {
      await req('/settings', { method: 'PUT', body: originalSettings }).catch(() => {});
    }
    if (createdRegId) await pool.query('DELETE FROM digital_register WHERE id = $1', [createdRegId]).catch(() => {});
    if (createdHkId) await pool.query('DELETE FROM housekeeping_tasks WHERE id = $1', [createdHkId]).catch(() => {});
    if (createdMaintId) await pool.query('DELETE FROM maintenance_requests WHERE id = $1', [createdMaintId]).catch(() => {});
    if (testRoom) await pool.query('UPDATE rooms SET status = $1 WHERE id = $2', [testRoom.status, testRoom.id]).catch(() => {});
    await pool.end();
  }
}

runTests();
