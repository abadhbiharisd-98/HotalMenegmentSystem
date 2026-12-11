const http = require('http');
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { generateToken } = require('../utils/jwt');
const { query, pool } = require('../config/db');

// Helper to make HTTP requests
function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, 'http://localhost:5000');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      url,
      {
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runCheckInOutTests() {
  console.log('====================================================');
  console.log('🧪 LIVE CHECK-IN / CHECK-OUT MODULE INTEGRATION TESTS');
  console.log('====================================================\n');

  let testGuestId = null;
  let testRoomId = null;
  let testRoomNumber = null;
  let testReservationId = null;
  let testStayId = null;
  const extraReservationIds = [];
  const extraStayIds = [];

  try {
    // 1. Health & DB Check
    console.log('[1] Checking Backend & PostgreSQL Health...');
    const health = await request('GET', '/api/health');
    console.log(`Backend Health Status: ${health.status}, DB Connected: ${health.body?.database?.connected}`);
    if (!health.body?.database?.connected) throw new Error('Database is not connected');

    // 2. Generate Admin JWT
    console.log('\n[2] Generating Authorized Admin JWT Token...');
    const token = generateToken({ id: 1, email: 'admin@hotel.com', role: 'admin' });
    console.log('✅ Admin JWT Token generated successfully.');

    // 3. Create Test Guest
    console.log('\n[3] Setting up Test Guest in PostgreSQL...');
    const guestRes = await request('POST', '/api/guests', {
      firstName: 'Arjun',
      lastName: 'Kapoor',
      email: 'arjun.checkin.test@example.com',
      phone: '+91 9988776655',
      idType: 'Driving License',
      idNumber: 'DL-04-2022-0099',
      address: '77 Connaught Place, New Delhi',
      nationality: 'Indian',
    }, token);

    if (guestRes.status === 201) {
      testGuestId = guestRes.body?.data?.id;
    } else {
      const existing = await query("SELECT id FROM guests WHERE email = 'arjun.checkin.test@example.com' LIMIT 1");
      testGuestId = existing.rows[0].id;
    }
    console.log(`✅ Using Test Guest ID: ${testGuestId}`);

    // 4. Select an available room
    console.log('\n[4] Querying available room in PostgreSQL...');
    const roomRes = await query("SELECT id, room_number, price_per_night, status FROM rooms WHERE status = 'available' LIMIT 1");
    if (roomRes.rows.length === 0) {
      throw new Error('No available rooms found for testing.');
    }
    testRoomId = roomRes.rows[0].id;
    testRoomNumber = roomRes.rows[0].room_number;
    console.log(`✅ Selected Test Room: ID ${testRoomId}, Room #${testRoomNumber}`);

    // 5. Create Test Reservation
    console.log('\n[5] Creating Test Reservation for Check-in...');
    const createRes = await request('POST', '/api/reservations', {
      guestId: testGuestId,
      roomId: testRoomId,
      checkInDate: '2027-02-01',
      checkOutDate: '2027-02-03',
      totalAmount: 2400,
      advanceAmount: 1000,
      paymentMethod: 'upi',
      notes: 'Check-in test booking',
    }, token);

    if (createRes.status !== 201 || !createRes.body?.data?.id) {
      throw new Error('Failed to create reservation: ' + JSON.stringify(createRes.body));
    }
    testReservationId = createRes.body.data.id;
    console.log(`✅ Test Reservation created successfully with ID: ${testReservationId}`);

    // 6. Verify Rule #5: Room MUST NOT be marked occupied before physical check-in
    console.log('\n[6] VERIFYING RULE #5: Room status prior to physical check-in...');
    const preCheckRoom = await query('SELECT status FROM rooms WHERE id = $1', [testRoomId]);
    console.log(`Room #${testRoomNumber} status: '${preCheckRoom.rows[0].status}'`);
    if (preCheckRoom.rows[0].status !== 'available') {
      throw new Error(`Expected room to remain 'available', but found '${preCheckRoom.rows[0].status}'`);
    }
    console.log('✅ Rule #5 PASSED: Room is not marked occupied before check-in.');

    // 7. Test Summary Metrics Endpoint
    console.log('\n[7] Testing GET /api/check-in-out/summary...');
    const summaryRes = await request('GET', '/api/check-in-out/summary', null, token);
    console.log(`Summary Status: ${summaryRes.status}, Data:`, summaryRes.body?.data);
    if (summaryRes.status !== 200 || typeof summaryRes.body?.data?.activeStays !== 'number') {
      throw new Error('Failed to retrieve summary metrics: ' + JSON.stringify(summaryRes.body));
    }
    console.log('✅ Summary metrics API verified.');

    // 8. Test Eligible Reservations Endpoint
    console.log('\n[8] Testing GET /api/check-in-out/eligible (Pending Arrivals)...');
    const eligibleRes = await request('GET', '/api/check-in-out/eligible', null, token);
    console.log(`Eligible Status: ${eligibleRes.status}, Count: ${eligibleRes.body?.data?.length}`);
    const foundEligible = eligibleRes.body?.data?.find((r) => r.id === testReservationId);
    if (!foundEligible) {
      throw new Error(`Expected reservation #${testReservationId} in eligible arrivals list.`);
    }
    console.log(`✅ Reservation #${testReservationId} found in eligible arrivals.`);

    // 9. Negative Test: Checkout without Check-in Rejection
    console.log('\n[9] Negative Test: Attempting Checkout before Check-in (should return 400)...');
    const earlyCheckoutRes = await request('POST', '/api/check-in-out/check-out', {
      reservationId: testReservationId,
    }, token);
    console.log(`Checkout without checkin status: ${earlyCheckoutRes.status} (Expected: 400)`);
    if (earlyCheckoutRes.status !== 400) {
      throw new Error(`Expected 400 for early checkout, got ${earlyCheckoutRes.status}`);
    }
    console.log('✅ Premature checkout strictly rejected.');

    // 9b. Negative Tests: Input Validation (Invalid IDs, Dates, Key Status)
    console.log('\n[9b] Negative Tests: Input Validation on Check-in & Status Endpoints...');
    const badIdCheckIn = await request('POST', '/api/check-in-out/check-in', { reservationId: 'abc' }, token);
    if (badIdCheckIn.status !== 400) throw new Error(`Expected 400 for non-numeric reservationId, got ${badIdCheckIn.status}`);

    const negIdCheckIn = await request('POST', '/api/check-in-out/check-in', { reservationId: -5 }, token);
    if (negIdCheckIn.status !== 400) throw new Error(`Expected 400 for negative reservationId, got ${negIdCheckIn.status}`);

    const badParamStatus = await request('GET', '/api/check-in-out/notanid', null, token);
    if (badParamStatus.status !== 400) throw new Error(`Expected 400 for invalid :reservationId param, got ${badParamStatus.status}`);

    const badDateCheckIn = await request('POST', '/api/check-in-out/check-in', {
      reservationId: testReservationId,
      checkInTime: 'not-a-valid-date',
    }, token);
    if (badDateCheckIn.status !== 400) throw new Error(`Expected 400 for invalid checkInTime, got ${badDateCheckIn.status}`);

    const badKeyCheckIn = await request('POST', '/api/check-in-out/check-in', {
      reservationId: testReservationId,
      roomKeyStatus: 'broken_key',
    }, token);
    if (badKeyCheckIn.status !== 400) throw new Error(`Expected 400 for invalid roomKeyStatus, got ${badKeyCheckIn.status}`);
    console.log('✅ Invalid IDs, dates, and roomKeyStatus strictly rejected with HTTP 400.');

    // 9c. Negative Tests: Reject Unavailable Rooms (maintenance, cleaning, occupied)
    console.log('\n[9c] Negative Tests: Rejecting maintenance, cleaning, and occupied rooms...');
    for (const blockedStatus of ['maintenance', 'cleaning', 'occupied']) {
      await query('UPDATE rooms SET status = $1 WHERE id = $2', [blockedStatus, testRoomId]);
      const blockedRes = await request('POST', '/api/check-in-out/check-in', {
        reservationId: testReservationId,
        roomKeyStatus: 'issued',
      }, token);
      if (blockedRes.status !== 400) {
        await query("UPDATE rooms SET status = 'available' WHERE id = $1", [testRoomId]);
        throw new Error(`Expected 400 when room is '${blockedStatus}', got ${blockedRes.status}: ${JSON.stringify(blockedRes.body)}`);
      }
      console.log(`  ✔ Room status '${blockedStatus}' rejected (400): ${blockedRes.body?.message}`);
    }
    await query("UPDATE rooms SET status = 'available' WHERE id = $1", [testRoomId]);
    console.log('✅ Unavailable room validation passed.');

    // 10. Perform Check-in (Transaction Test)
    console.log('\n[10] Testing POST /api/check-in-out/check-in (Physical Arrival & Key Card Issuance)...');
    const checkInRes = await request('POST', '/api/check-in-out/check-in', {
      reservationId: testReservationId,
      roomKeyStatus: 'issued',
      notes: 'Keycard RFID-101 issued. VIP Welcome beverage served.',
    }, token);

    console.log(`POST /check-in status: ${checkInRes.status}`);
    if (checkInRes.status !== 201 || !checkInRes.body?.data?.id) {
      throw new Error('Failed to perform check-in: ' + JSON.stringify(checkInRes.body));
    }
    testStayId = checkInRes.body.data.id;
    console.log(`✅ Check-in recorded with Stay ID: ${testStayId}`);

    // 11. Verify Room Status Changed to OCCUPIED
    console.log('\n[11] Verifying Room Status updated to OCCUPIED in PostgreSQL...');
    const postCheckRoom = await query('SELECT status FROM rooms WHERE id = $1', [testRoomId]);
    console.log(`Current Room #${testRoomNumber} status: '${postCheckRoom.rows[0].status}'`);
    if (postCheckRoom.rows[0].status !== 'occupied') {
      throw new Error(`Expected room status to be 'occupied', got '${postCheckRoom.rows[0].status}'`);
    }
    console.log('✅ Room status successfully transitioned to OCCUPIED.');

    // 12. Negative Test: Double Check-in Prevention
    console.log('\n[12] Negative Test: Attempting Duplicate Check-in for Same Reservation (should return 409)...');
    const dupCheckInRes = await request('POST', '/api/check-in-out/check-in', {
      reservationId: testReservationId,
    }, token);
    console.log(`Duplicate check-in status: ${dupCheckInRes.status} (Expected: 409)`);
    if (dupCheckInRes.status !== 409) {
      throw new Error(`Expected 409 for duplicate check-in, got ${dupCheckInRes.status}`);
    }
    console.log(`Duplicate rejection message: "${dupCheckInRes.body?.message}"`);
    console.log('✅ Double check-in strictly prevented.');

    // 13. Test Active In-House Stays Listing
    console.log('\n[13] Testing GET /api/check-in-out/active (In-House Stays)...');
    const activeRes = await request('GET', '/api/check-in-out/active', null, token);
    console.log(`Active Stays Status: ${activeRes.status}, Count: ${activeRes.body?.data?.length}`);
    const foundStay = activeRes.body?.data?.find((s) => s.id === testStayId);
    if (!foundStay) {
      throw new Error(`Stay ID ${testStayId} not found in active stays list.`);
    }
    console.log(`✅ Stay #${testStayId} verified in active in-house stays:`, {
      guest: `${foundStay.first_name} ${foundStay.last_name}`,
      room: foundStay.room_number,
      key_status: foundStay.room_key_status,
      room_status: foundStay.room_status,
    });

    // 13b. Negative Tests: Check-out Settlement Validation & Rollback Verification
    console.log('\n[13b] Negative Tests & Rollback Verification: Negative/Excessive Settlement Amounts...');
    const negSettleRes = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: testStayId,
      reservationId: testReservationId,
      settlePayment: -100,
    }, token);
    if (negSettleRes.status !== 400) {
      throw new Error(`Expected 400 for negative settlePayment, got ${negSettleRes.status}`);
    }

    const excessSettleRes = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: testStayId,
      reservationId: testReservationId,
      settlePayment: 5000, // Remaining balance is 1400
      paymentMethod: 'cash',
    }, token);
    if (excessSettleRes.status !== 400) {
      throw new Error(`Expected 400 for excessive settlePayment, got ${excessSettleRes.status}`);
    }

    const badMethodSettleRes = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: testStayId,
      reservationId: testReservationId,
      settlePayment: 100,
      paymentMethod: 'crypto_coin',
    }, token);
    if (badMethodSettleRes.status !== 400) {
      throw new Error(`Expected 400 for invalid paymentMethod, got ${badMethodSettleRes.status}`);
    }

    const earlyOutTimeRes = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: testStayId,
      reservationId: testReservationId,
      checkOutTime: '2000-01-01T00:00:00.000Z',
    }, token);
    if (earlyOutTimeRes.status !== 400) {
      throw new Error(`Expected 400 for checkOutTime earlier than checkInTime, got ${earlyOutTimeRes.status}`);
    }

    // Verify rollback preserved active stay, room occupied, reservation confirmed, and zero extra payment
    const rollbackStay = await query('SELECT actual_check_out FROM check_in_out WHERE id = $1', [testStayId]);
    const rollbackRoom = await query('SELECT status FROM rooms WHERE id = $1', [testRoomId]);
    const rollbackPay = await query('SELECT COUNT(*)::int AS cnt FROM payments WHERE reservation_id = $1', [testReservationId]);
    if (rollbackStay.rows[0].actual_check_out !== null || rollbackRoom.rows[0].status !== 'occupied' || rollbackPay.rows[0].cnt !== 1) {
      throw new Error('Transaction rollback failed to preserve original DB state after invalid checkout!');
    }
    console.log('✅ Negative settlement, excessive settlement, invalid method/date rejected AND rollback verified intact.');

    // 14. Perform Check-out with Folio Settlement
    console.log('\n[14] Testing POST /api/check-in-out/check-out (Departure & Folio Settlement)...');
    // Balance was 2400 - 1000 = 1400. Settle full 1400 via UPI
    const settleAmt = 1400;
    const checkOutRes = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: testStayId,
      reservationId: testReservationId,
      roomKeyStatus: 'returned',
      settlePayment: settleAmt,
      paymentMethod: 'upi',
      notes: 'Minibar cleared. Keycard returned in good order.',
    }, token);

    console.log(`POST /check-out status: ${checkOutRes.status}`);
    if (checkOutRes.status !== 200 || !checkOutRes.body?.data?.actual_check_out) {
      throw new Error('Failed to perform checkout: ' + JSON.stringify(checkOutRes.body));
    }
    console.log('✅ Checkout completed successfully.');

    // 15. Verify Settlement Payment persisted in payments table
    console.log('\n[15] Verifying Settlement Payment in PostgreSQL `payments` table...');
    const settlePaymentCheck = await query(
      "SELECT * FROM payments WHERE reservation_id = $1 AND amount = $2",
      [testReservationId, settleAmt]
    );
    if (settlePaymentCheck.rows.length === 0) {
      throw new Error('Checkout settlement payment was not recorded in payments table.');
    }
    console.log(`✅ Settlement payment of ₹${settleAmt} confirmed in payments table.`);

    // 16. Verify Reservation Status updated to 'completed'
    console.log('\n[16] Verifying Reservation Status updated to COMPLETED in PostgreSQL...');
    const resCheck = await query('SELECT status FROM reservations WHERE id = $1', [testReservationId]);
    console.log(`Reservation #${testReservationId} status: '${resCheck.rows[0].status}'`);
    if (resCheck.rows[0].status !== 'completed') {
      throw new Error(`Expected reservation status 'completed', got '${resCheck.rows[0].status}'`);
    }
    console.log('✅ Reservation marked COMPLETED.');

    // 17. Verify Safe Room Availability Release
    console.log('\n[17] Verifying Safe Room Availability Release in PostgreSQL...');
    const postCheckoutRoom = await query('SELECT status FROM rooms WHERE id = $1', [testRoomId]);
    console.log(`Room #${testRoomNumber} status after departure: '${postCheckoutRoom.rows[0].status}'`);
    if (postCheckoutRoom.rows[0].status !== 'available') {
      throw new Error(`Expected room to be released to 'available', got '${postCheckoutRoom.rows[0].status}'`);
    }
    console.log('✅ Room successfully returned to AVAILABLE.');

    // 18. Verify Stay History
    console.log('\n[18] Testing GET /api/check-in-out/history (Stay Archive)...');
    const historyRes = await request('GET', '/api/check-in-out/history?status=completed', null, token);
    console.log(`History status: ${historyRes.status}, Completed count: ${historyRes.body?.data?.length}`);
    const foundHistory = historyRes.body?.data?.find((h) => h.id === testStayId);
    if (!foundHistory) {
      throw new Error(`Stay ID ${testStayId} not found in completed history.`);
    }
    console.log('✅ Stay verified in departure history archive.');

    // 19. Concurrent Room Allocation Protection Test
    console.log('\n[19] Concurrent Check-in Race Condition Test (Two Reservations Targeting Same Room)...');
    const resA = await request('POST', '/api/reservations', {
      guestId: testGuestId,
      roomId: testRoomId,
      checkInDate: '2027-03-01',
      checkOutDate: '2027-03-03',
      totalAmount: 2400,
    }, token);
    const resB = await request('POST', '/api/reservations', {
      guestId: testGuestId,
      roomId: testRoomId,
      checkInDate: '2027-03-04',
      checkOutDate: '2027-03-06',
      totalAmount: 2400,
    }, token);
    if (resA.status !== 201 || resB.status !== 201) {
      throw new Error('Failed to create concurrent test reservations.');
    }
    const idA = resA.body.data.id;
    const idB = resB.body.data.id;
    extraReservationIds.push(idA, idB);

    const [concA, concB] = await Promise.all([
      request('POST', '/api/check-in-out/check-in', { reservationId: idA }, token),
      request('POST', '/api/check-in-out/check-in', { reservationId: idB }, token),
    ]);

    const statuses = [concA.status, concB.status].sort((a, b) => a - b);
    console.log(`Concurrent check-in HTTP statuses: [${statuses.join(', ')}] (Expected: [201, 400])`);
    if (statuses[0] !== 201 || statuses[1] !== 400) {
      throw new Error(`Expected one 201 and one 400 for concurrent same-room check-in, got [${concA.status}, ${concB.status}]`);
    }
    if (concA.body?.data?.id) extraStayIds.push(concA.body.data.id);
    if (concB.body?.data?.id) extraStayIds.push(concB.body.data.id);

    const activeOnRoom = await query('SELECT COUNT(*)::int AS cnt FROM check_in_out WHERE room_id = $1 AND actual_check_out IS NULL', [testRoomId]);
    if (activeOnRoom.rows[0].cnt !== 1) {
      throw new Error(`Expected exactly 1 active stay on Room #${testRoomNumber}, found ${activeOnRoom.rows[0].cnt}`);
    }
    console.log('✅ Concurrent double room allocation strictly prevented via row locking.');

    // Free up room after concurrent test before Phase 2 workflow tests
    for (const sId of extraStayIds) {
      await query('DELETE FROM check_in_out WHERE id = $1', [sId]);
    }
    for (const rId of extraReservationIds) {
      await query('DELETE FROM payments WHERE reservation_id = $1', [rId]);
      await query('DELETE FROM reservations WHERE id = $1', [rId]);
    }
    extraStayIds.length = 0;
    extraReservationIds.length = 0;
    await query("UPDATE rooms SET status = 'available' WHERE id = $1", [testRoomId]);

    // =========================================================================
    // PHASE 2 TESTS: Walk-in Check-in, Authoritative Folio (Items+Services+GST),
    // Partial/Full Settlement, Invoice Payment Status Sync, Concurrent Checkout, RBAC
    // =========================================================================
    console.log('\n[20] Testing POST /api/check-in-out/walk-in (Walk-in Guest + Concurrent Unavailable Rejection)...');
    const tomorrowDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const walkInRes = await request('POST', '/api/check-in-out/walk-in', {
      guest: {
        firstName: 'Walkin',
        lastName: 'Tester',
        phone: '+91 9112233445',
        email: 'walkin.phase2.test@example.com',
        idType: 'Passport',
        idNumber: 'P9988776',
      },
      roomId: testRoomId,
      checkOutDate: tomorrowDate,
      numberOfGuests: 1,
      advanceAmount: 200,
      paymentMethod: 'cash',
      roomKeyStatus: 'issued',
      notes: 'Phase 2 walk-in test',
    }, token);
    if (walkInRes.status !== 201 || !walkInRes.body?.data?.id) {
      throw new Error('Walk-in check-in failed: ' + JSON.stringify(walkInRes.body));
    }
    const walkInStayId = walkInRes.body.data.id;
    const walkInResId = walkInRes.body.data.reservation.id;
    const walkInGuestId = walkInRes.body.data.guest.id;
    extraStayIds.push(walkInStayId);
    extraReservationIds.push(walkInResId);

    const walkInRoomCheck = await query('SELECT status FROM rooms WHERE id = $1', [testRoomId]);
    if (walkInRoomCheck.rows[0].status !== 'occupied') {
      throw new Error(`Expected walk-in room status 'occupied', got '${walkInRoomCheck.rows[0].status}'`);
    }

    // Walk-in on occupied room must fail with 400
    const blockedWalkIn = await request('POST', '/api/check-in-out/walk-in', {
      guestId: testGuestId,
      roomId: testRoomId,
      checkOutDate: tomorrowDate,
    }, token);
    if (blockedWalkIn.status !== 400) {
      throw new Error(`Expected 400 for walk-in on occupied room, got ${blockedWalkIn.status}`);
    }

    // Checkout walk-in stay and release room
    const walkInOut = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: walkInStayId,
      reservationId: walkInResId,
      roomKeyStatus: 'returned',
    }, token);
    if (walkInOut.status !== 200) {
      throw new Error('Walk-in checkout failed: ' + JSON.stringify(walkInOut.body));
    }
    console.log('✅ Walk-in check-in, occupied room rejection, and departure checkout passed.');

    // [21] Authoritative Folio Reconciliation: Room + Inventory Item + Service + GST + Partial/Full Settlement
    console.log('\n[21] Testing Folio Reconciliation (Room + Items + Services + GST + Partial & Full Settlement)...');
    const folioBooking = await request('POST', '/api/reservations', {
      guestId: testGuestId,
      roomId: testRoomId,
      checkInDate: '2027-04-01',
      checkOutDate: '2027-04-03', // 2 nights
      advanceAmount: 500,
      paymentMethod: 'upi',
    }, token);
    if (folioBooking.status !== 201) throw new Error('Failed to create folio booking: ' + JSON.stringify(folioBooking.body));
    const folioResId = folioBooking.body.data.id;
    const roomChargesVal = parseFloat(folioBooking.body.data.total_amount);
    extraReservationIds.push(folioResId);

    // Check in first
    const folioCheckIn = await request('POST', '/api/check-in-out/check-in', {
      reservationId: folioResId,
      roomKeyStatus: 'issued',
    }, token);
    if (folioCheckIn.status !== 201) throw new Error('Folio booking check-in failed: ' + JSON.stringify(folioCheckIn.body));
    const folioStayId = folioCheckIn.body.data.id;
    extraStayIds.push(folioStayId);

    // Generate invoice with 10% Room GST
    const invGen = await request('POST', '/api/invoices/generate', {
      reservationId: folioResId,
      taxPercent: 10,
      discountAmount: 0,
    }, token);
    if (invGen.status !== 201) throw new Error('Invoice generate failed: ' + JSON.stringify(invGen.body));
    const folioInvoiceId = invGen.body.data.id;

    // Pick 1 active item and 1 active service from DB (preserve original item stock!)
    const itemRowRes = await query("SELECT id, selling_price, current_stock FROM hotel_items WHERE status = 'active' AND current_stock >= 2 LIMIT 1");
    const serviceRowRes = await query("SELECT id, service_price, tax_rate FROM hotel_services WHERE status = 'active' LIMIT 1");
    let expectedItemSub = 0;
    let expectedItemTax = 0;
    let expectedServiceSub = 0;
    let expectedServiceTax = 0;
    let modifiedItemId = null;
    let modifiedItemOrigStock = null;

    if (itemRowRes.rows.length > 0) {
      const it = itemRowRes.rows[0];
      modifiedItemId = it.id;
      modifiedItemOrigStock = it.current_stock;
      const addIt = await request('POST', `/api/inventory/invoices/${folioInvoiceId}/items`, {
        itemType: 'item',
        itemId: it.id,
        quantity: 1,
        taxRate: 18,
      }, token);
      if (addIt.status !== 201) throw new Error('Add item to invoice failed: ' + JSON.stringify(addIt.body));
      expectedItemSub = Math.round(parseFloat(it.selling_price) * 100) / 100;
      expectedItemTax = Math.round(((expectedItemSub * 18) / 100) * 100) / 100;
    }

    if (serviceRowRes.rows.length > 0) {
      const sv = serviceRowRes.rows[0];
      const addSv = await request('POST', `/api/inventory/invoices/${folioInvoiceId}/items`, {
        itemType: 'service',
        serviceId: sv.id,
        quantity: 1,
      }, token);
      if (addSv.status !== 201) throw new Error('Add service to invoice failed: ' + JSON.stringify(addSv.body));
      expectedServiceSub = Math.round(parseFloat(sv.service_price) * 100) / 100;
      expectedServiceTax = Math.round(((expectedServiceSub * parseFloat(sv.tax_rate || 0)) / 100) * 100) / 100;
    }

    // Fetch authoritative folio endpoint
    const folioRes = await request('GET', `/api/check-in-out/folio/${folioResId}`, null, token);
    if (folioRes.status !== 200) throw new Error('GET folio failed: ' + JSON.stringify(folioRes.body));
    const br = folioRes.body.data.breakdown;
    const expectedRoomTax = Math.round(((roomChargesVal * 10) / 100) * 100) / 100;
    const expectedGrandTotal = Math.round((roomChargesVal + expectedRoomTax + expectedItemSub + expectedItemTax + expectedServiceSub + expectedServiceTax) * 100) / 100;
    const expectedDue = Math.round((expectedGrandTotal - 500) * 100) / 100;

    if (Math.abs(br.roomCharges - roomChargesVal) > 0.01) throw new Error(`Room charge mismatch (double count?): expected ${roomChargesVal}, got ${br.roomCharges}`);
    if (Math.abs(br.itemsSubtotal - expectedItemSub) > 0.01) throw new Error(`Items subtotal mismatch: expected ${expectedItemSub}, got ${br.itemsSubtotal}`);
    if (Math.abs(br.servicesSubtotal - expectedServiceSub) > 0.01) throw new Error(`Services subtotal mismatch: expected ${expectedServiceSub}, got ${br.servicesSubtotal}`);
    if (Math.abs(br.grandTotal - expectedGrandTotal) > 0.01) throw new Error(`Grand total mismatch: expected ${expectedGrandTotal}, got ${br.grandTotal}`);
    if (Math.abs(br.remainingBalance - expectedDue) > 0.01) throw new Error(`Remaining balance mismatch: expected ${expectedDue}, got ${br.remainingBalance}`);

    // Partial settlement at checkout (leave ₹100 unpaid)
    const partialCheckoutPay = Math.round((expectedDue - 100) * 100) / 100;
    const partialOut = await request('POST', '/api/check-in-out/check-out', {
      checkInOutId: folioStayId,
      reservationId: folioResId,
      settlePayment: partialCheckoutPay,
      paymentMethod: 'upi',
      roomKeyStatus: 'returned',
    }, token);
    if (partialOut.status !== 200) throw new Error('Partial checkout failed: ' + JSON.stringify(partialOut.body));
    if (partialOut.body?.data?.folio?.invoicePaymentStatus !== 'partial') {
      throw new Error(`Expected invoice payment_status 'partial', got '${partialOut.body?.data?.folio?.invoicePaymentStatus}'`);
    }

    // Settle remaining ₹100 via Payments API -> invoice must sync to 'paid'
    const finalPay = await request('POST', '/api/payments', {
      reservationId: folioResId,
      amount: 100,
      paymentMethod: 'cash',
    }, token);
    if (finalPay.status !== 201) throw new Error('Final ₹100 payment failed: ' + JSON.stringify(finalPay.body));
    const syncedInv = await query('SELECT payment_status FROM invoices WHERE id = $1', [folioInvoiceId]);
    if (syncedInv.rows[0].payment_status !== 'paid') {
      throw new Error(`Expected invoice synced to 'paid', got '${syncedInv.rows[0].payment_status}'`);
    }

    // Concurrent duplicate checkout protection test on already checked-out stay
    const [coRace1, coRace2] = await Promise.all([
      request('POST', '/api/check-in-out/check-out', { checkInOutId: folioStayId, reservationId: folioResId }, token),
      request('POST', '/api/check-in-out/check-out', { checkInOutId: folioStayId, reservationId: folioResId }, token),
    ]);
    if (coRace1.status !== 400 || coRace2.status !== 400) {
      throw new Error(`Expected both concurrent duplicate checkouts to return 400, got [${coRace1.status}, ${coRace2.status}]`);
    }
    console.log('✅ Folio breakdown (room+items+services+GST), partial->paid invoice sync, and duplicate checkout lock verified.');

    // [22] RBAC Permission Verification on Check-in / Check-out Endpoints
    console.log('\n[22] Testing RBAC permissions (ACCOUNTANT view-only vs CREATE/EDIT blocked)...');
    const unauthRes = await request('GET', '/api/check-in-out/active');
    if (unauthRes.status !== 401) throw new Error(`Expected 401 without JWT, got ${unauthRes.status}`);

    const tempAccEmail = `acc.cio.test.${Date.now()}@hotel.test`;
    const accCreate = await request('POST', '/api/admin/users', {
      fullName: 'Temp Accountant CIO Test',
      email: tempAccEmail,
      password: 'Password@123',
      role: 'ACCOUNTANT',
    }, token);
    if (accCreate.status !== 201) throw new Error('Temp accountant creation failed: ' + JSON.stringify(accCreate.body));
    const tempAccId = accCreate.body.data.id;
    const accLogin = await request('POST', '/api/auth/login', { email: tempAccEmail, password: 'Password@123' });
    const accToken = accLogin.body?.data?.token;
    if (!accToken) throw new Error('Temp accountant login failed.');

    const accView = await request('GET', '/api/check-in-out/active', null, accToken);
    if (accView.status !== 200) throw new Error(`Expected ACCOUNTANT GET /active 200, got ${accView.status}`);

    const accBlockedWalkIn = await request('POST', '/api/check-in-out/walk-in', { guestId: testGuestId, roomId: testRoomId, checkOutDate: tomorrowDate }, accToken);
    if (accBlockedWalkIn.status !== 403) throw new Error(`Expected ACCOUNTANT POST /walk-in 403, got ${accBlockedWalkIn.status}`);

    const accBlockedCheckOut = await request('POST', '/api/check-in-out/check-out', { checkInOutId: folioStayId }, accToken);
    if (accBlockedCheckOut.status !== 403) throw new Error(`Expected ACCOUNTANT POST /check-out 403, got ${accBlockedCheckOut.status}`);
    console.log('✅ RBAC enforced: 401 unauthenticated, 200 VIEW, 403 CREATE/EDIT for ACCOUNTANT.');

    // [23] Clean up all Phase 1 & Phase 2 test records cleanly & restore catalog stock
    console.log('\n[23] Cleaning up all test records & restoring DB state...');
    await query('DELETE FROM inventory_movements WHERE reference_no IN (SELECT invoice_number FROM invoices WHERE id = $1)', [folioInvoiceId]);
    await query('DELETE FROM invoice_items WHERE invoice_id = $1', [folioInvoiceId]);
    await query('DELETE FROM invoices WHERE id = $1', [folioInvoiceId]);
    if (modifiedItemId !== null && modifiedItemOrigStock !== null) {
      await query('UPDATE hotel_items SET current_stock = $1 WHERE id = $2', [modifiedItemOrigStock, modifiedItemId]);
    }
    for (const sId of extraStayIds) {
      await query('DELETE FROM check_in_out WHERE id = $1', [sId]);
    }
    for (const rId of extraReservationIds) {
      await query('DELETE FROM payments WHERE reservation_id = $1', [rId]);
      await query('DELETE FROM reservations WHERE id = $1', [rId]);
    }
    await query('DELETE FROM payments WHERE reservation_id = $1', [testReservationId]);
    await query('DELETE FROM check_in_out WHERE id = $1', [testStayId]);
    await query('DELETE FROM reservations WHERE id = $1', [testReservationId]);
    await query('DELETE FROM admin_activity_logs WHERE actor_id = $1 OR metadata::text LIKE $2', [tempAccId, `%${tempAccEmail}%`]);
    await query('DELETE FROM user_roles WHERE user_id = $1', [tempAccId]);
    await query('DELETE FROM users WHERE id = $1', [tempAccId]);
    if (testRoomId) {
      await query("UPDATE rooms SET status = 'available' WHERE id = $1", [testRoomId]);
    }
    if (walkInGuestId) {
      await query('DELETE FROM guests WHERE id = $1', [walkInGuestId]);
    }
    if (testGuestId) {
      await query("DELETE FROM guests WHERE email = 'arjun.checkin.test@example.com'");
    }
    console.log('✅ All test records & stock restored cleanly.');

    console.log('\n====================================================');
    console.log('🎉 ALL 27 CHECK-IN / CHECK-OUT (PHASE 1 + 2) TESTS PASSED!');
    console.log('====================================================\n');
  } catch (err) {
    console.error('\n❌ TEST RUN FAILED:', err.message);
    try { await query("DELETE FROM inventory_movements WHERE reason LIKE 'Billed to Guest Invoice%'"); } catch (_) {}
    try { await query("DELETE FROM guests WHERE email IN ('arjun.checkin.test@example.com', 'walkin.phase2.test@example.com')"); } catch (_) {}
    if (testRoomId) {
      try { await query("UPDATE rooms SET status = 'available' WHERE id = $1", [testRoomId]); } catch (_) {}
    }
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runCheckInOutTests();
