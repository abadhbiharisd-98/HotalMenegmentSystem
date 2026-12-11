/**
 * Security, Authentication & Authorization Verification Suite
 */
require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');
const { generateToken } = require('../utils/jwt');

const BASE_URL = 'http://localhost:5000/api';
let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    failed++;
    throw new Error(`Security Assertion Failed: ${msg}`);
  }
}

async function runSecurityTests() {
  console.log('========================================================================');
  console.log('SECURITY, AUTHENTICATION, RBAC & SQL INJECTION VERIFICATION');
  console.log('========================================================================\n');

  const testEmail = `sec_test_${Date.now()}@hotel.test`;
  const testPassword = 'SecureTestUser123!';
  let createdUserId = null;

  try {
    // 1. Weak password rejection
    const weakRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Weak Pass', email: testEmail, password: '123' }),
    });
    assert(weakRes.status === 400, `Short password (<6 chars) rejected with 400 (Got: ${weakRes.status})`);

    // 2. Privilege Escalation Prevention on public /register
    const blockedEscRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Security Test Escalation',
        email: `esc_${testEmail}`,
        password: testPassword,
        role: 'admin', // Attempt privilege escalation
      }),
    });
    assert(blockedEscRes.status === 403, `Public registration with role=admin blocked with 403 (Got: ${blockedEscRes.status})`);

    // Normal public registration assigns STAFF
    const escRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Security Test Staff',
        email: testEmail,
        password: testPassword,
      }),
    });
    const escData = await escRes.json();
    assert(escRes.status === 201, `User registered cleanly (Got: ${escRes.status})`);
    createdUserId = escData.data.user.id;
    assert(escData.data.user.role === 'STAFF', `Public registration assigned lowest-privilege role='STAFF' (Got: ${escData.data.user.role})`);

    // 3. Verify password hash in DB is bcrypt, NOT plaintext
    const dbUser = await pool.query('SELECT password_hash FROM users WHERE id = $1;', [createdUserId]);
    assert(dbUser.rows[0].password_hash.startsWith('$2'), 'Password stored as bcrypt hash in PostgreSQL');

    // 4. Login verification (valid + wrong password)
    const badLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'WrongPassword!' }),
    });
    assert(badLogin.status === 401, `Wrong password rejected with 401 (Got: ${badLogin.status})`);

    const goodLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const loginData = await goodLogin.json();
    assert(goodLogin.status === 200 && loginData.data?.token, 'Valid login returned 200 with JWT token');
    const staffToken = loginData.data.token;

    // 5. Protected endpoints reject missing/tampered tokens
    const noTokenRes = await fetch(`${BASE_URL}/settings`);
    assert(noTokenRes.status === 401, 'Missing JWT rejected with 401');

    const badTokenRes = await fetch(`${BASE_URL}/settings`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert(badTokenRes.status === 401, 'Invalid/tampered JWT rejected with 401');

    // 6. RBAC Enforcement: 'staff' cannot access admin-only endpoints
    const staffUsersRes = await fetch(`${BASE_URL}/auth/users`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(staffUsersRes.status === 403, `RBAC blocked 'staff' from /api/auth/users with 403 (Got: ${staffUsersRes.status})`);

    const staffSettingsPut = await fetch(`${BASE_URL}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
      body: JSON.stringify({ hotel_name: 'Hacked' }),
    });
    assert(staffSettingsPut.status === 403, `RBAC blocked 'staff' from PUT /api/settings with 403 (Got: ${staffSettingsPut.status})`);

    // 7. SQL Injection parameterization test
    const adminRes = await pool.query("SELECT * FROM users WHERE role IN ('SUPER_ADMIN', 'admin') LIMIT 1;");
    const admin = adminRes.rows[0];
    const adminToken = generateToken({ id: admin.id, email: admin.email, role: admin.role });
    const sqliRes = await fetch(`${BASE_URL}/guests?search=${encodeURIComponent("' OR '1'='1'; DROP TABLE guests; --")}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(sqliRes.status === 200, 'SQL injection payload safely parameterized without error');
    const guestsCheck = await pool.query('SELECT COUNT(*)::int AS cnt FROM guests;');
    assert(guestsCheck.rows[0].cnt >= 0, 'Guests table intact after SQL injection probe');

    console.log('\n========================================================================');
    console.log(`SECURITY AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('Security suite error:', err.message);
    process.exitCode = 1;
  } finally {
    if (createdUserId) {
      await pool.query('DELETE FROM users WHERE id = $1;', [createdUserId]).catch(() => {});
    }
    await pool.end();
  }
}

runSecurityTests();
