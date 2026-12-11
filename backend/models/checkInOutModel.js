const { query, getClient } = require("../config/db");

const VALID_KEY_STATUSES = ["issued", "returned", "lost"];
const VALID_PAYMENT_METHODS = ["cash", "credit_card", "debit_card", "upi", "bank_transfer"];

function createHttpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeMethodStrict(method) {
  if (method === undefined || method === null || method === "") return "cash";
  let norm = String(method).toLowerCase().trim();
  if (norm === "card" || norm === "credit card") norm = "credit_card";
  if (norm === "debit card") norm = "debit_card";
  if (norm === "bank transfer" || norm === "net banking" || norm === "neft") norm = "bank_transfer";
  if (!VALID_PAYMENT_METHODS.includes(norm)) {
    throw createHttpError(
      `Invalid payment method '${method}'. Allowed values: ${VALID_PAYMENT_METHODS.join(", ")}.`,
      400
    );
  }
  return norm;
}

const CheckInOut = {
  /**
   * Safe transactional check-in
   * - Validates reservation exists & status is pending or confirmed
   * - Locks both reservation and room rows (SELECT FOR UPDATE) to prevent concurrent double allocation
   * - Enforces no duplicate active check-in for the same reservation or room
   * - Strictly requires room.status === 'available' (rejects maintenance, cleaning, occupied)
   * - Inserts check_in_out record, marks room 'occupied', and confirms reservation atomically
   */
  async checkInTransaction({
    reservationId,
    roomKeyStatus = "issued",
    notes,
    handledBy,
    checkInTime,
  }) {
    const normalizedKeyStatus = roomKeyStatus ? String(roomKeyStatus).trim().toLowerCase() : "issued";
    if (!VALID_KEY_STATUSES.includes(normalizedKeyStatus)) {
      throw createHttpError(
        `Invalid roomKeyStatus '${roomKeyStatus}'. Allowed values: ${VALID_KEY_STATUSES.join(", ")}.`,
        400
      );
    }

    const actualCheckInVal = checkInTime ? new Date(checkInTime) : new Date();
    if (Number.isNaN(actualCheckInVal.getTime())) {
      throw createHttpError("Invalid check-in timestamp provided.", 400);
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");

      // 1. Lock and inspect reservation
      const resQuery = await client.query(
        `SELECT r.*, g.id AS g_id, g.first_name, g.last_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         WHERE r.id = $1
         FOR UPDATE OF r`,
        [reservationId]
      );

      if (resQuery.rows.length === 0) {
        throw createHttpError("Reservation not found.", 404);
      }

      const reservation = resQuery.rows[0];

      // 2. Lock the target room row to serialize concurrent check-ins on the same room
      const roomLockQuery = await client.query(
        "SELECT id, room_number, status FROM rooms WHERE id = $1 FOR UPDATE",
        [reservation.room_id]
      );
      if (roomLockQuery.rows.length === 0) {
        throw createHttpError("Assigned room not found.", 404);
      }
      const room = roomLockQuery.rows[0];

      // 3. Prevent check-in for cancelled or completed reservations
      if (reservation.status === "cancelled") {
        throw createHttpError("Cannot check in: Reservation has been cancelled.", 400);
      }
      if (reservation.status === "completed") {
        throw createHttpError("Cannot check in: Reservation has already been completed.", 400);
      }

      // 4. Prevent duplicate active check-in for the same reservation (returns 409 Conflict)
      const existingStayQuery = await client.query(
        "SELECT id, actual_check_in FROM check_in_out WHERE reservation_id = $1 AND actual_check_out IS NULL",
        [reservationId]
      );
      if (existingStayQuery.rows.length > 0) {
        throw createHttpError(
          `Reservation #${reservationId} is already checked in (Active Stay #${existingStayQuery.rows[0].id} since ${existingStayQuery.rows[0].actual_check_in}).`,
          409
        );
      }

      // 5. Verify room does not have an active stay by another guest
      const roomOccupancyQuery = await client.query(
        `SELECT cio.id, g.first_name, g.last_name
         FROM check_in_out cio
         JOIN guests g ON cio.guest_id = g.id
         WHERE cio.room_id = $1 AND cio.actual_check_out IS NULL`,
        [reservation.room_id]
      );
      if (roomOccupancyQuery.rows.length > 0) {
        const active = roomOccupancyQuery.rows[0];
        throw createHttpError(
          `Room #${room.room_number} currently has an active stay registered to ${active.first_name} ${active.last_name} (Stay #${active.id}). Cannot check in until prior guest departs.`,
          400
        );
      }

      // 6. Strictly enforce room availability status (must be 'available')
      if (room.status !== "available") {
        const reasonMap = {
          maintenance: `Cannot check in: Room #${room.room_number} is currently under maintenance.`,
          cleaning: `Cannot check in: Room #${room.room_number} is currently undergoing cleaning and is not ready.`,
          occupied: `Cannot check in: Room #${room.room_number} is currently marked as occupied.`,
        };
        throw createHttpError(
          reasonMap[room.status] ||
            `Cannot check in: Room #${room.room_number} status is '${room.status}' (must be 'available').`,
          400
        );
      }

      // 7. Insert check_in_out record
      const insertStayQuery = await client.query(
        `INSERT INTO check_in_out (reservation_id, guest_id, room_id, actual_check_in, room_key_status, notes, handled_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          reservationId,
          reservation.guest_id,
          reservation.room_id,
          actualCheckInVal,
          normalizedKeyStatus,
          notes || null,
          handledBy || null,
        ]
      );
      const stay = insertStayQuery.rows[0];

      // 8. Update room status to 'occupied'
      await client.query("UPDATE rooms SET status = 'occupied' WHERE id = $1", [reservation.room_id]);

      // 9. Update reservation status to 'confirmed'
      await client.query(
        "UPDATE reservations SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [reservationId]
      );

      await client.query("COMMIT");
      return stay;
    } catch (err) {
      await client.query("ROLLBACK");
      if (err.code === "23505") {
        const isResConflict = String(err.constraint || "").includes("reservation");
        throw createHttpError(
          isResConflict
            ? `Reservation #${reservationId} already has an active stay.`
            : "Selected room already has an active in-house stay.",
          isResConflict ? 409 : 400
        );
      }
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Safe transactional checkout
   * - Verifies guest has actively checked in
   * - Locks stay, reservation, and room rows cleanly
   * - Validates checkout timestamp >= actual_check_in
   * - Validates settlement amount >= 0 and <= remaining balance
   * - Updates reservation status to 'completed' and releases room safely
   */
  async checkOutTransaction({
    reservationId,
    checkInOutId,
    roomKeyStatus = "returned",
    notes,
    handledBy,
    checkOutTime,
    settlePayment,
    paymentMethod = "cash",
    transactionId,
  }) {
    const normalizedKeyStatus = roomKeyStatus ? String(roomKeyStatus).trim().toLowerCase() : "returned";
    if (!VALID_KEY_STATUSES.includes(normalizedKeyStatus)) {
      throw createHttpError(
        `Invalid roomKeyStatus '${roomKeyStatus}'. Allowed values: ${VALID_KEY_STATUSES.join(", ")}.`,
        400
      );
    }

    const actualOut = checkOutTime ? new Date(checkOutTime) : new Date();
    if (Number.isNaN(actualOut.getTime())) {
      throw createHttpError("Invalid check-out timestamp provided.", 400);
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");

      // 1. Locate and lock active stay
      let stayQuery;
      if (checkInOutId) {
        stayQuery = await client.query(
          "SELECT * FROM check_in_out WHERE id = $1 FOR UPDATE",
          [checkInOutId]
        );
      } else {
        stayQuery = await client.query(
          "SELECT * FROM check_in_out WHERE reservation_id = $1 AND actual_check_out IS NULL FOR UPDATE",
          [reservationId]
        );
      }

      if (stayQuery.rows.length === 0) {
        throw createHttpError(
          "No active check-in record found for this guest or reservation. Cannot checkout without check-in.",
          400
        );
      }

      const stay = stayQuery.rows[0];
      if (reservationId && Number(stay.reservation_id) !== Number(reservationId)) {
        throw createHttpError(
          `Stay #${stay.id} belongs to Reservation #${stay.reservation_id}, not Reservation #${reservationId}.`,
          400
        );
      }
      if (stay.actual_check_out) {
        throw createHttpError(
          `Guest has already checked out from Stay #${stay.id} on ${stay.actual_check_out}.`,
          400
        );
      }
      if (actualOut < new Date(stay.actual_check_in)) {
        throw createHttpError("Check-out time cannot be earlier than actual check-in time.", 400);
      }

      const resId = stay.reservation_id;
      const roomId = stay.room_id;

      // 2. Lock reservation and room rows
      const resQuery = await client.query("SELECT * FROM reservations WHERE id = $1 FOR UPDATE", [resId]);
      if (resQuery.rows.length === 0) {
        throw createHttpError("Associated reservation not found.", 404);
      }
      const reservation = resQuery.rows[0];

      const roomQuery = await client.query("SELECT id, status FROM rooms WHERE id = $1 FOR UPDATE", [roomId]);
      const invQuery = await client.query("SELECT * FROM invoices WHERE reservation_id = $1 FOR UPDATE", [resId]);
      const invoice = invQuery.rows[0] || null;

      // Authoritative bill total: if an invoice exists, it reflects room charges + invoice_items + GST - discount;
      // otherwise fall back to reservation.total_amount (room booking total) without inventing GST.
      const billTotal = invoice ? round2(invoice.total_amount) : round2(reservation.total_amount);

      const paidBeforeQuery = await client.query(
        `SELECT COALESCE(SUM(amount), 0) AS total_paid
         FROM payments
         WHERE reservation_id = $1 AND payment_status = 'completed'`,
        [resId]
      );
      const totalPaidBefore = round2(paidBeforeQuery.rows[0].total_paid);
      const remainingBalance = Math.max(0, round2(billTotal - totalPaidBefore));

      let settledAmount = 0;

      // 3. Validate and record optional settlement payment (partial or full)
      if (settlePayment !== undefined && settlePayment !== null && settlePayment !== "") {
        const settleAmt = Number(settlePayment);
        if (!Number.isFinite(settleAmt) || settleAmt < 0) {
          throw createHttpError("Settlement payment amount cannot be negative or invalid.", 400);
        }

        if (settleAmt > 0) {
          if (remainingBalance <= 0) {
            throw createHttpError(
              "Reservation folio is already settled (Remaining balance is ₹0.00). Cannot accept additional settlement payment.",
              400
            );
          }

          const roundedSettle = round2(settleAmt);
          if (roundedSettle > remainingBalance) {
            throw createHttpError(
              `Settlement amount of ₹${roundedSettle.toFixed(2)} exceeds remaining balance of ₹${remainingBalance.toFixed(2)}.`,
              400
            );
          }

          const normMethod = normalizeMethodStrict(paymentMethod);
          await client.query(
            `INSERT INTO payments (reservation_id, amount, payment_method, payment_status, transaction_id, recorded_by)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              resId,
              roundedSettle,
              normMethod,
              "completed",
              transactionId || `OUT-${Date.now()}`,
              handledBy || null,
            ]
          );
          settledAmount = roundedSettle;
        }
      }

      const totalPaidAfter = round2(totalPaidBefore + settledAmount);

      // Synchronize invoice payment_status whenever an invoice exists for this reservation
      let updatedInvoice = null;
      if (invoice) {
        let syncedPaymentStatus = "unpaid";
        if (totalPaidAfter >= billTotal && billTotal > 0) {
          syncedPaymentStatus = "paid";
        } else if (totalPaidAfter > 0) {
          syncedPaymentStatus = "partial";
        }
        if (invoice.payment_status !== syncedPaymentStatus) {
          const syncInvRes = await client.query(
            "UPDATE invoices SET payment_status = $1 WHERE id = $2 RETURNING *",
            [syncedPaymentStatus, invoice.id]
          );
          updatedInvoice = syncInvRes.rows[0];
        } else {
          updatedInvoice = invoice;
        }
      }

      // 4. Record actual check-out
      const updatedStayRes = await client.query(
        `UPDATE check_in_out
         SET actual_check_out = $1,
             room_key_status = COALESCE($2, 'returned'),
             notes = CASE WHEN $3::text IS NOT NULL THEN COALESCE(notes || ' | Checkout: ' || $3, 'Checkout: ' || $3) ELSE notes END,
             handled_by = COALESCE($4, handled_by)
         WHERE id = $5
         RETURNING *`,
        [actualOut, normalizedKeyStatus, notes || null, handledBy || null, stay.id]
      );
      const updatedStay = updatedStayRes.rows[0];

      // 5. Complete reservation
      await client.query(
        "UPDATE reservations SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [resId]
      );

      // 6. Safe room availability update (only mark available if no other active stay and not in maintenance)
      const otherStaysQuery = await client.query(
        "SELECT id FROM check_in_out WHERE room_id = $1 AND actual_check_out IS NULL AND id != $2",
        [roomId, stay.id]
      );

      if (otherStaysQuery.rows.length === 0) {
        if (roomQuery.rows.length > 0 && roomQuery.rows[0].status !== "maintenance") {
          await client.query("UPDATE rooms SET status = 'available' WHERE id = $1", [roomId]);
        }
      }

      await client.query("COMMIT");
      return {
        ...updatedStay,
        folio: {
          billTotal,
          totalPaid: totalPaidAfter,
          remainingBalance: Math.max(0, round2(billTotal - totalPaidAfter)),
          settledNow: settledAmount,
          invoiceId: updatedInvoice ? updatedInvoice.id : null,
          invoicePaymentStatus: updatedInvoice ? updatedInvoice.payment_status : null,
        },
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Safe transactional Walk-in Check-in
   * - Uses existing guestId OR creates a new guest record atomically
   * - Locks room row (SELECT FOR UPDATE) and verifies status === 'available'
   * - Checks reservation date overlap & active stay protection
   * - Creates confirmed reservation, optional advance payment, check_in_out row, and marks room occupied
   */
  async walkInCheckInTransaction({
    guestId,
    guest,
    roomId,
    checkOutDate,
    numberOfGuests = 1,
    roomKeyStatus = "issued",
    notes,
    specialRequests,
    advanceAmount = 0,
    paymentMethod = "cash",
    handledBy,
    checkInTime,
  }) {
    const normalizedKeyStatus = roomKeyStatus ? String(roomKeyStatus).trim().toLowerCase() : "issued";
    if (!VALID_KEY_STATUSES.includes(normalizedKeyStatus)) {
      throw createHttpError(
        `Invalid roomKeyStatus '${roomKeyStatus}'. Allowed values: ${VALID_KEY_STATUSES.join(", ")}.`,
        400
      );
    }

    const actualCheckInVal = checkInTime ? new Date(checkInTime) : new Date();
    if (Number.isNaN(actualCheckInVal.getTime())) {
      throw createHttpError("Invalid check-in timestamp provided.", 400);
    }

    const checkInDateStr = actualCheckInVal.toISOString().slice(0, 10);
    const outDate = new Date(checkOutDate);
    if (!checkOutDate || Number.isNaN(outDate.getTime())) {
      throw createHttpError("Valid checkOutDate is required for walk-in check-in.", 400);
    }
    const checkOutDateStr = outDate.toISOString().slice(0, 10);
    if (checkOutDateStr <= checkInDateStr) {
      throw createHttpError("Check-out date must be strictly after today's check-in date.", 400);
    }

    const advNum = advanceAmount !== undefined && advanceAmount !== null && advanceAmount !== "" ? Number(advanceAmount) : 0;
    if (!Number.isFinite(advNum) || advNum < 0) {
      throw createHttpError("Advance payment amount cannot be negative or invalid.", 400);
    }
    const normMethod = advNum > 0 ? normalizeMethodStrict(paymentMethod) : "cash";

    const guestCount = parseInt(numberOfGuests, 10) || 1;
    if (guestCount <= 0) {
      throw createHttpError("numberOfGuests must be at least 1.", 400);
    }

    const client = await getClient();
    try {
      await client.query("BEGIN");

      // 1. Lock target room row & enforce availability
      const roomLockQuery = await client.query(
        `SELECT r.id, r.room_number, r.status, r.price_per_night, rt.capacity
         FROM rooms r
         JOIN room_types rt ON r.room_type_id = rt.id
         WHERE r.id = $1
         FOR UPDATE OF r`,
        [roomId]
      );
      if (roomLockQuery.rows.length === 0) {
        throw createHttpError("Selected room does not exist.", 404);
      }
      const room = roomLockQuery.rows[0];

      if (room.status !== "available") {
        const reasonMap = {
          maintenance: `Cannot check in: Room #${room.room_number} is currently under maintenance.`,
          cleaning: `Cannot check in: Room #${room.room_number} is currently undergoing cleaning and is not ready.`,
          occupied: `Cannot check in: Room #${room.room_number} is currently marked as occupied.`,
        };
        throw createHttpError(
          reasonMap[room.status] || `Cannot check in: Room #${room.room_number} is '${room.status}' (must be 'available').`,
          400
        );
      }

      // 2. Verify no active stay on room
      const roomOccupancyQuery = await client.query(
        "SELECT id FROM check_in_out WHERE room_id = $1 AND actual_check_out IS NULL",
        [roomId]
      );
      if (roomOccupancyQuery.rows.length > 0) {
        throw createHttpError(`Room #${room.room_number} already has an active stay.`, 400);
      }

      // 3. Verify no overlapping pending/confirmed reservation on room
      const conflictQuery = await client.query(
        `SELECT id, check_in_date, check_out_date, status
         FROM reservations
         WHERE room_id = $1
           AND status IN ('pending', 'confirmed')
           AND check_in_date < $3
           AND check_out_date > $2
         LIMIT 1`,
        [roomId, checkInDateStr, checkOutDateStr]
      );
      if (conflictQuery.rows.length > 0) {
        const c = conflictQuery.rows[0];
        throw createHttpError(
          `Room #${room.room_number} already has a ${c.status} reservation (#${c.id}) overlapping these dates.`,
          409
        );
      }

      // 4. Resolve or create Guest
      let resolvedGuestId = guestId ? parseInt(guestId, 10) : null;
      let guestRecord = null;
      if (resolvedGuestId) {
        const gRes = await client.query("SELECT * FROM guests WHERE id = $1", [resolvedGuestId]);
        if (gRes.rows.length === 0) {
          throw createHttpError("Selected guest profile does not exist.", 404);
        }
        guestRecord = gRes.rows[0];
      } else {
        const firstName = guest?.firstName?.trim();
        const lastName = guest?.lastName?.trim();
        const phone = guest?.phone?.trim();
        const idNumber = guest?.idNumber?.trim();
        if (!firstName || !lastName || !phone || !idNumber) {
          throw createHttpError(
            "Walk-in guest registration requires firstName, lastName, phone, and idNumber.",
            400
          );
        }
        const gCreate = await client.query(
          `INSERT INTO guests (first_name, last_name, email, phone, id_type, id_number, address, nationality)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            firstName,
            lastName,
            guest?.email?.trim() || null,
            phone,
            guest?.idType?.trim() || "Aadhar Card",
            idNumber,
            guest?.address?.trim() || null,
            guest?.nationality?.trim() || "Indian",
          ]
        );
        guestRecord = gCreate.rows[0];
        resolvedGuestId = guestRecord.id;
      }

      // 5. Calculate room charges & validate advance payment
      const nights = Math.max(
        1,
        Math.ceil((new Date(checkOutDateStr) - new Date(checkInDateStr)) / (1000 * 60 * 60 * 24))
      );
      const totalAmount = round2(nights * parseFloat(room.price_per_night));
      if (round2(advNum) > totalAmount) {
        throw createHttpError(
          `Advance payment of ₹${round2(advNum).toFixed(2)} cannot exceed total room charge of ₹${totalAmount.toFixed(2)}.`,
          400
        );
      }

      // 6. Insert confirmed reservation
      const resInsert = await client.query(
        `INSERT INTO reservations (guest_id, room_id, check_in_date, check_out_date, number_of_guests, status, total_amount, special_requests, created_by)
         VALUES ($1, $2, $3, $4, $5, 'confirmed', $6, $7, $8)
         RETURNING *`,
        [
          resolvedGuestId,
          roomId,
          checkInDateStr,
          checkOutDateStr,
          guestCount,
          totalAmount,
          specialRequests || "Walk-in guest check-in",
          handledBy || null,
        ]
      );
      const reservation = resInsert.rows[0];

      // 7. Optional advance payment
      if (advNum > 0) {
        await client.query(
          `INSERT INTO payments (reservation_id, amount, payment_method, payment_status, transaction_id, recorded_by)
           VALUES ($1, $2, $3, 'completed', $4, $5)`,
          [reservation.id, round2(advNum), normMethod, `WALKIN-${Date.now()}`, handledBy || null]
        );
      }

      // 8. Insert active stay record & mark room occupied
      const stayInsert = await client.query(
        `INSERT INTO check_in_out (reservation_id, guest_id, room_id, actual_check_in, room_key_status, notes, handled_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          reservation.id,
          resolvedGuestId,
          roomId,
          actualCheckInVal,
          normalizedKeyStatus,
          notes || "Walk-in direct check-in",
          handledBy || null,
        ]
      );
      await client.query("UPDATE rooms SET status = 'occupied' WHERE id = $1", [roomId]);

      await client.query("COMMIT");
      return {
        ...stayInsert.rows[0],
        reservation,
        guest: guestRecord,
        room_number: room.room_number,
      };
    } catch (err) {
      await client.query("ROLLBACK");
      if (err.code === "23505") {
        throw createHttpError("Selected room already has an active stay.", 400);
      }
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Get all currently checked-in guests (active stays)
   */
  async getActiveStays({ search, roomId } = {}) {
    let sql = `
      SELECT 
        cio.id,
        cio.reservation_id,
        cio.guest_id,
        cio.room_id,
        cio.actual_check_in,
        cio.actual_check_out,
        cio.room_key_status,
        cio.notes,
        cio.handled_by,
        cio.created_at,
        g.first_name,
        g.last_name,
        g.phone,
        g.email,
        g.id_type,
        g.id_number,
        g.address,
        g.nationality,
        r.room_number,
        r.floor,
        r.price_per_night,
        r.status AS room_status,
        rt.name AS room_type,
        rt.capacity,
        res.check_in_date,
        res.check_out_date,
        res.number_of_guests,
        res.total_amount AS room_charges,
        COALESCE(inv.total_amount, res.total_amount) AS total_amount,
        inv.id AS invoice_id,
        inv.invoice_number,
        inv.payment_status AS invoice_payment_status,
        COALESCE(inv.tax_amount, 0.00) AS tax_amount,
        COALESCE(inv.discount_amount, 0.00) AS discount_amount,
        COALESCE(ii_agg.items_subtotal, 0.00) AS items_subtotal,
        COALESCE(ii_agg.items_tax, 0.00) AS items_tax,
        COALESCE(ii_agg.items_total, 0.00) AS items_total,
        COALESCE(ii_agg.services_subtotal, 0.00) AS services_subtotal,
        COALESCE(ii_agg.services_tax, 0.00) AS services_tax,
        COALESCE(ii_agg.services_total, 0.00) AS services_total,
        res.status AS reservation_status,
        res.special_requests,
        COALESCE((
          SELECT SUM(p.amount) 
          FROM payments p 
          WHERE p.reservation_id = res.id AND p.payment_status = 'completed'
        ), 0) AS total_paid
      FROM check_in_out cio
      JOIN reservations res ON cio.reservation_id = res.id
      JOIN guests g ON cio.guest_id = g.id
      JOIN rooms r ON cio.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      LEFT JOIN invoices inv ON inv.reservation_id = res.id
      LEFT JOIN (
        SELECT
          invoice_id,
          COALESCE(SUM(CASE WHEN item_type = 'item' THEN subtotal ELSE 0 END), 0) AS items_subtotal,
          COALESCE(SUM(CASE WHEN item_type = 'item' THEN tax_amount ELSE 0 END), 0) AS items_tax,
          COALESCE(SUM(CASE WHEN item_type = 'item' THEN total_amount ELSE 0 END), 0) AS items_total,
          COALESCE(SUM(CASE WHEN item_type = 'service' THEN subtotal ELSE 0 END), 0) AS services_subtotal,
          COALESCE(SUM(CASE WHEN item_type = 'service' THEN tax_amount ELSE 0 END), 0) AS services_tax,
          COALESCE(SUM(CASE WHEN item_type = 'service' THEN total_amount ELSE 0 END), 0) AS services_total
        FROM invoice_items
        GROUP BY invoice_id
      ) ii_agg ON ii_agg.invoice_id = inv.id
      WHERE cio.actual_check_out IS NULL
    `;
    const params = [];

    if (roomId) {
      params.push(roomId);
      sql += ` AND cio.room_id = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      const pIdx = params.length;
      sql += ` AND (
        g.first_name ILIKE $${pIdx} OR
        g.last_name ILIKE $${pIdx} OR
        g.phone ILIKE $${pIdx} OR
        r.room_number ILIKE $${pIdx} OR
        CAST(cio.reservation_id AS TEXT) = $${pIdx}
      )`;
    }

    sql += " ORDER BY cio.actual_check_in DESC";
    const res = await query(sql, params);
    return res.rows;
  },

  /**
   * Get eligible confirmed/pending reservations ready for check-in
   */
  async getEligibleReservations({ search } = {}) {
    let sql = `
      SELECT 
        res.id,
        res.guest_id,
        res.room_id,
        res.check_in_date,
        res.check_out_date,
        res.number_of_guests,
        res.total_amount,
        res.status,
        res.special_requests,
        res.created_at,
        g.first_name,
        g.last_name,
        g.phone,
        g.email,
        g.id_type,
        g.id_number,
        g.address,
        g.nationality,
        r.room_number,
        r.floor,
        r.price_per_night,
        r.status AS room_status,
        rt.name AS room_type,
        rt.capacity,
        COALESCE((
          SELECT SUM(p.amount)
          FROM payments p
          WHERE p.reservation_id = res.id AND p.payment_status = 'completed'
        ), 0) AS total_paid
      FROM reservations res
      JOIN guests g ON res.guest_id = g.id
      JOIN rooms r ON res.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      WHERE res.status IN ('confirmed', 'pending')
        AND NOT EXISTS (
          SELECT 1 FROM check_in_out cio
          WHERE cio.reservation_id = res.id AND cio.actual_check_out IS NULL
        )
    `;
    const params = [];

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      const pIdx = params.length;
      sql += ` AND (
        g.first_name ILIKE $${pIdx} OR
        g.last_name ILIKE $${pIdx} OR
        g.phone ILIKE $${pIdx} OR
        r.room_number ILIKE $${pIdx} OR
        CAST(res.id AS TEXT) = $${pIdx}
      )`;
    }

    sql += " ORDER BY res.check_in_date ASC, res.id ASC";
    const res = await query(sql, params);
    return res.rows;
  },

  /**
   * Get check-in and checkout history (both active and completed stays)
   */
  async getHistory({ search, status, startDate, endDate, limit = 150 } = {}) {
    let sql = `
      SELECT 
        cio.id,
        cio.reservation_id,
        cio.guest_id,
        cio.room_id,
        cio.actual_check_in,
        cio.actual_check_out,
        cio.room_key_status,
        cio.notes,
        cio.handled_by,
        cio.created_at,
        CASE 
          WHEN cio.actual_check_out IS NULL THEN 'active'
          ELSE 'completed'
        END AS stay_status,
        g.first_name,
        g.last_name,
        g.phone,
        g.email,
        g.id_type,
        g.id_number,
        r.room_number,
        r.floor,
        rt.name AS room_type,
        res.check_in_date,
        res.check_out_date,
        res.total_amount AS room_charges,
        COALESCE(inv.total_amount, res.total_amount) AS total_amount,
        inv.id AS invoice_id,
        inv.invoice_number,
        inv.payment_status AS invoice_payment_status,
        COALESCE(inv.tax_amount, 0.00) AS tax_amount,
        COALESCE(inv.discount_amount, 0.00) AS discount_amount,
        COALESCE((
          SELECT SUM(p.amount)
          FROM payments p
          WHERE p.reservation_id = res.id AND p.payment_status = 'completed'
        ), 0) AS total_paid
      FROM check_in_out cio
      JOIN reservations res ON cio.reservation_id = res.id
      JOIN guests g ON cio.guest_id = g.id
      JOIN rooms r ON cio.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      LEFT JOIN invoices inv ON inv.reservation_id = res.id
      WHERE 1=1
    `;
    const params = [];

    if (status === "active") {
      sql += " AND cio.actual_check_out IS NULL";
    } else if (status === "completed") {
      sql += " AND cio.actual_check_out IS NOT NULL";
    }

    if (startDate) {
      params.push(startDate);
      sql += ` AND DATE(cio.actual_check_in) >= $${params.length}`;
    }

    if (endDate) {
      params.push(endDate);
      sql += ` AND DATE(cio.actual_check_in) <= $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      const pIdx = params.length;
      sql += ` AND (
        g.first_name ILIKE $${pIdx} OR
        g.last_name ILIKE $${pIdx} OR
        g.phone ILIKE $${pIdx} OR
        r.room_number ILIKE $${pIdx} OR
        CAST(cio.reservation_id AS TEXT) = $${pIdx}
      )`;
    }

    sql += ` ORDER BY cio.actual_check_in DESC LIMIT ${parseInt(limit, 10) || 150}`;
    const res = await query(sql, params);
    return res.rows;
  },

  /**
   * Get summary metrics for check-in/out hub
   */
  async getSummaryMetrics() {
    const sql = `
      SELECT
        (SELECT COUNT(*) FROM check_in_out WHERE actual_check_out IS NULL) AS active_stays,
        (SELECT COUNT(*) FROM check_in_out WHERE DATE(actual_check_in) = CURRENT_DATE) AS today_check_ins,
        (SELECT COUNT(*) FROM check_in_out WHERE DATE(actual_check_out) = CURRENT_DATE) AS today_check_outs,
        (SELECT COUNT(*) 
         FROM reservations r 
         WHERE r.status IN ('confirmed', 'pending')
           AND NOT EXISTS (
             SELECT 1 FROM check_in_out cio WHERE cio.reservation_id = r.id AND cio.actual_check_out IS NULL
           )
        ) AS pending_arrivals
    `;
    const res = await query(sql);
    const row = res.rows[0];
    return {
      activeStays: parseInt(row.active_stays || 0, 10),
      todayCheckIns: parseInt(row.today_check_ins || 0, 10),
      todayCheckOuts: parseInt(row.today_check_outs || 0, 10),
      pendingArrivals: parseInt(row.pending_arrivals || 0, 10),
    };
  },

  /**
   * Authoritative itemized billing folio for a reservation (check-in / checkout)
   * Prevents double counting room charges vs invoice_items
   */
  async getReservationFolio(reservationId) {
    const resSql = `
      SELECT
        res.id AS reservation_id,
        res.guest_id,
        res.room_id,
        res.check_in_date,
        res.check_out_date,
        res.number_of_guests,
        res.total_amount AS reservation_total,
        res.status AS reservation_status,
        g.first_name,
        g.last_name,
        g.phone,
        g.email,
        g.id_type,
        g.id_number,
        r.room_number,
        r.floor,
        r.price_per_night,
        r.status AS room_status,
        rt.name AS room_type,
        inv.id AS invoice_id,
        inv.invoice_number,
        inv.subtotal AS invoice_subtotal,
        inv.tax_amount AS invoice_tax_amount,
        inv.discount_amount AS invoice_discount_amount,
        inv.total_amount AS invoice_total_amount,
        inv.payment_status AS invoice_payment_status
      FROM reservations res
      JOIN guests g ON res.guest_id = g.id
      JOIN rooms r ON res.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      LEFT JOIN invoices inv ON inv.reservation_id = res.id
      WHERE res.id = $1
    `;
    const resResult = await query(resSql, [reservationId]);
    if (resResult.rows.length === 0) return null;
    const row = resResult.rows[0];

    let lineItems = [];
    if (row.invoice_id) {
      const itemsRes = await query(
        `SELECT ii.*, i.sku, i.unit
         FROM invoice_items ii
         LEFT JOIN hotel_items i ON ii.item_id = i.id
         WHERE ii.invoice_id = $1
         ORDER BY ii.created_at ASC`,
        [row.invoice_id]
      );
      lineItems = itemsRes.rows;
    }

    const payRes = await query(
      `SELECT id, amount, payment_method, payment_status, transaction_id, payment_date
       FROM payments
       WHERE reservation_id = $1
       ORDER BY payment_date ASC`,
      [reservationId]
    );
    const payments = payRes.rows;
    const totalPaid = round2(
      payments
        .filter((p) => p.payment_status === "completed")
        .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0)
    );

    const itemRows = lineItems.filter((li) => li.item_type === "item");
    const serviceRows = lineItems.filter((li) => li.item_type === "service");
    const explicitRoomRows = lineItems.filter((li) => li.item_type === "room_charge");

    const itemsSubtotal = round2(itemRows.reduce((s, x) => s + parseFloat(x.subtotal || 0), 0));
    const itemsTax = round2(itemRows.reduce((s, x) => s + parseFloat(x.tax_amount || 0), 0));
    const itemsTotal = round2(itemRows.reduce((s, x) => s + parseFloat(x.total_amount || 0), 0));

    const servicesSubtotal = round2(serviceRows.reduce((s, x) => s + parseFloat(x.subtotal || 0), 0));
    const servicesTax = round2(serviceRows.reduce((s, x) => s + parseFloat(x.tax_amount || 0), 0));
    const servicesTotal = round2(serviceRows.reduce((s, x) => s + parseFloat(x.total_amount || 0), 0));

    const explicitRoomSubtotal = round2(explicitRoomRows.reduce((s, x) => s + parseFloat(x.subtotal || 0), 0));
    const explicitRoomTax = round2(explicitRoomRows.reduce((s, x) => s + parseFloat(x.tax_amount || 0), 0));

    let roomSubtotal = round2(row.reservation_total);
    let roomTax = 0;
    let discountAmount = 0;
    let subtotal = roomSubtotal;
    let taxAmount = 0;
    let grandTotal = roomSubtotal;

    if (row.invoice_id) {
      subtotal = round2(row.invoice_subtotal);
      taxAmount = round2(row.invoice_tax_amount);
      discountAmount = round2(row.invoice_discount_amount);
      grandTotal = round2(row.invoice_total_amount);

      roomSubtotal =
        explicitRoomSubtotal > 0
          ? explicitRoomSubtotal
          : Math.max(0, round2(subtotal - itemsSubtotal - servicesSubtotal));
      roomTax =
        explicitRoomTax > 0
          ? explicitRoomTax
          : Math.max(0, round2(taxAmount - itemsTax - servicesTax));
    }

    const remainingBalance = Math.max(0, round2(grandTotal - totalPaid));

    return {
      reservationId: row.reservation_id,
      guestName: `${row.first_name} ${row.last_name}`,
      phone: row.phone,
      roomNumber: row.room_number,
      roomType: row.room_type,
      checkInDate: row.check_in_date,
      checkOutDate: row.check_out_date,
      invoiceId: row.invoice_id || null,
      invoiceNumber: row.invoice_number || null,
      invoicePaymentStatus: row.invoice_payment_status || null,
      breakdown: {
        roomCharges: roomSubtotal,
        roomTax,
        itemsSubtotal,
        itemsTax,
        itemsTotal,
        itemsCount: itemRows.length,
        servicesSubtotal,
        servicesTax,
        servicesTotal,
        servicesCount: serviceRows.length,
        subtotal,
        taxAmount,
        discountAmount,
        grandTotal,
        totalPaid,
        remainingBalance,
      },
      lineItems,
      payments,
    };
  },

  /**
   * Find stay record by reservation ID
   */
  async getByReservationId(reservationId) {
    const sql = `
      SELECT 
        cio.*,
        g.first_name, g.last_name, g.phone, g.email, g.id_type, g.id_number,
        r.room_number, r.floor, rt.name AS room_type,
        res.check_in_date, res.check_out_date, res.total_amount
      FROM check_in_out cio
      JOIN reservations res ON cio.reservation_id = res.id
      JOIN guests g ON cio.guest_id = g.id
      JOIN rooms r ON cio.room_id = r.id
      JOIN room_types rt ON r.room_type_id = rt.id
      WHERE cio.reservation_id = $1
      ORDER BY cio.id DESC
      LIMIT 1
    `;
    const res = await query(sql, [reservationId]);
    return res.rows[0];
  },
};

module.exports = CheckInOut;
