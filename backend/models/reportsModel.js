const { query } = require("../config/db");

function toNum(val, decimals = 2) {
  const n = parseFloat(val);
  return isNaN(n) ? 0 : parseFloat(n.toFixed(decimals));
}

function normalizeDateRange(startDate, endDate) {
  const now = new Date();
  const defaultEnd = now.toISOString().split("T")[0];
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
  const s = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : monthStart;
  const e = endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : defaultEnd;
  return { startDate: s <= e ? s : e, endDate: s <= e ? e : s };
}

const Reports = {
  /**
   * Comprehensive Analytics Overview (Revenue, Expenses, P&L, Occupancy, Bookings, Guests)
   */
  async getOverview({ startDate, endDate } = {}) {
    const range = normalizeDateRange(startDate, endDate);
    const { startDate: start, endDate: end } = range;

    // 1. Revenue from Payments
    const revRes = await query(
      `SELECT
         COALESCE(SUM(CASE WHEN payment_status = 'completed' THEN amount ELSE 0 END), 0) AS collected_revenue,
         COALESCE(SUM(CASE WHEN payment_status = 'refunded' THEN amount ELSE 0 END), 0) AS refunded_amount,
         COALESCE(SUM(CASE WHEN payment_status = 'pending' THEN amount ELSE 0 END), 0) AS pending_payments,
         COUNT(*) FILTER (WHERE payment_status = 'completed')::int AS completed_tx_count
       FROM payments
       WHERE payment_date::date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    // 2. Payment Method Breakdown
    const methodRes = await query(
      `SELECT
         payment_method,
         COUNT(*)::int AS tx_count,
         COALESCE(SUM(amount), 0) AS total_amount
       FROM payments
       WHERE payment_status = 'completed'
         AND payment_date::date BETWEEN $1::date AND $2::date
       GROUP BY payment_method
       ORDER BY total_amount DESC;`,
      [start, end]
    );

    // 3. Invoice Totals & Receivables in range
    const invRes = await query(
      `SELECT
         COUNT(*)::int AS total_invoices,
         COALESCE(SUM(subtotal), 0) AS total_subtotal,
         COALESCE(SUM(tax_amount), 0) AS total_tax,
         COALESCE(SUM(discount_amount), 0) AS total_discount,
         COALESCE(SUM(total_amount), 0) AS total_billed,
         COALESCE(SUM(CASE WHEN payment_status != 'paid' THEN total_amount ELSE 0 END), 0) AS unpaid_partial_billed
       FROM invoices
       WHERE invoice_date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    // 4. Expenses Breakdown
    const expRes = await query(
      `SELECT
         COALESCE(SUM(amount), 0) AS total_expenses,
         COUNT(*)::int AS expense_count
       FROM expenses
       WHERE expense_date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    const expCatRes = await query(
      `SELECT
         category,
         COUNT(*)::int AS count,
         COALESCE(SUM(amount), 0) AS total_amount
       FROM expenses
       WHERE expense_date BETWEEN $1::date AND $2::date
       GROUP BY category
       ORDER BY total_amount DESC;`,
      [start, end]
    );

    // 5. Payroll Outflow in date range (from payroll_payments)
    const payrollRes = await query(
      `SELECT
         COALESCE(SUM(amount), 0) AS payroll_paid,
         COUNT(*)::int AS payroll_payment_count
       FROM payroll_payments
       WHERE payment_status = 'completed'
         AND payment_date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    // 6. Maintenance Cost in date range
    const maintRes = await query(
      `SELECT
         COALESCE(SUM(actual_cost), 0) AS maintenance_cost,
         COUNT(*)::int AS maintenance_count
       FROM maintenance_requests
       WHERE reported_date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    // 7. Room Status & Occupancy Calculation
    const roomsRes = await query(
      `SELECT
         COUNT(*)::int AS total_rooms,
         COUNT(*) FILTER (WHERE status = 'available')::int AS available_rooms,
         COUNT(*) FILTER (WHERE status = 'occupied')::int AS occupied_rooms,
         COUNT(*) FILTER (WHERE status = 'cleaning')::int AS cleaning_rooms,
         COUNT(*) FILTER (WHERE status = 'maintenance')::int AS maintenance_rooms
       FROM rooms;`
    );

    // Room nights booked overlapping the selected range (confirmed/completed reservations)
    const occRes = await query(
      `SELECT
         COALESCE(SUM(
           GREATEST(0,
             (LEAST(check_out_date, $2::date + INTERVAL '1 day')::date - GREATEST(check_in_date, $1::date)::date)
           )
         ), 0)::int AS booked_room_nights,
         COUNT(*)::int AS overlapping_bookings
       FROM reservations
       WHERE status IN ('confirmed', 'completed')
         AND check_in_date <= $2::date
         AND check_out_date > $1::date;`,
      [start, end]
    );

    // 8. Bookings Summary created or starting in range
    const bookingsRes = await query(
      `SELECT
         COUNT(*)::int AS total_bookings,
         COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_count,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count,
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
         COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS bookings_value
       FROM reservations
       WHERE check_in_date BETWEEN $1::date AND $2::date;`,
      [start, end]
    );

    // 9. Revenue vs Expenses Monthly/Daily Trend within range
    const trendRes = await query(
      `WITH dates AS (
         SELECT generate_series($1::date, $2::date, '1 day'::interval)::date AS day
       ),
       daily_rev AS (
         SELECT payment_date::date AS day, SUM(amount) AS revenue
         FROM payments
         WHERE payment_status = 'completed'
           AND payment_date::date BETWEEN $1::date AND $2::date
         GROUP BY 1
       ),
       daily_exp AS (
         SELECT expense_date AS day, SUM(amount) AS expenses
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY 1
       )
       SELECT
         d.day::text AS date,
         COALESCE(r.revenue, 0) AS revenue,
         COALESCE(e.expenses, 0) AS expenses
       FROM dates d
       LEFT JOIN daily_rev r ON d.day = r.day
       LEFT JOIN daily_exp e ON d.day = e.day
       ORDER BY d.day ASC;`,
      [start, end]
    );

    // 10. Room Type Performance
    const roomTypePerfRes = await query(
      `SELECT
         rt.name AS room_type,
         COUNT(DISTINCT rm.id)::int AS room_count,
         COUNT(r.id)::int AS booking_count,
         COALESCE(SUM(CASE WHEN r.status != 'cancelled' THEN r.total_amount ELSE 0 END), 0) AS revenue
       FROM room_types rt
       LEFT JOIN rooms rm ON rm.room_type_id = rt.id
       LEFT JOIN reservations r ON r.room_id = rm.id
         AND r.check_in_date BETWEEN $1::date AND $2::date
       GROUP BY rt.id, rt.name
       ORDER BY revenue DESC;`,
      [start, end]
    );

    // 11. Guest Analytics
    const guestSummaryRes = await query(
      `SELECT
         (SELECT COUNT(*)::int FROM guests) AS total_registered_guests,
         (SELECT COUNT(*)::int FROM guests WHERE created_at::date BETWEEN $1::date AND $2::date) AS new_guests_in_range,
         (SELECT COUNT(*)::int FROM (
           SELECT guest_id FROM reservations WHERE status != 'cancelled' GROUP BY guest_id HAVING COUNT(*) > 1
         ) rep) AS repeat_guests_count;`
      ,
      [start, end]
    );

    const topGuestsRes = await query(
      `SELECT
         g.id,
         g.first_name || ' ' || g.last_name AS full_name,
         g.phone,
         g.email,
         g.nationality,
         COUNT(DISTINCT r.id)::int AS total_bookings,
         COALESCE(SUM(CASE WHEN p.payment_status = 'completed' THEN p.amount ELSE 0 END), 0) AS total_spent
       FROM guests g
       LEFT JOIN reservations r ON r.guest_id = g.id
       LEFT JOIN payments p ON p.reservation_id = r.id
       GROUP BY g.id
       HAVING COUNT(r.id) > 0
       ORDER BY total_spent DESC, total_bookings DESC
       LIMIT 10;`
    );

    // Compute Days in Range for Occupancy Rate
    const daysCount = Math.max(
      1,
      Math.round((new Date(end) - new Date(start)) / (1000 * 60 * 60 * 24)) + 1
    );
    const totalRooms = roomsRes.rows[0]?.total_rooms || 0;
    const totalAvailableRoomNights = totalRooms * daysCount;
    const bookedRoomNights = occRes.rows[0]?.booked_room_nights || 0;
    const occupancyRate =
      totalAvailableRoomNights > 0
        ? Math.min(100, toNum((bookedRoomNights / totalAvailableRoomNights) * 100))
        : 0;

    const collectedRevenue = toNum(revRes.rows[0]?.collected_revenue);
    const refundedAmount = toNum(revRes.rows[0]?.refunded_amount);
    const netRevenue = toNum(collectedRevenue - refundedAmount);
    const operatingExpenses = toNum(expRes.rows[0]?.total_expenses);
    const payrollOutflow = toNum(payrollRes.rows[0]?.payroll_paid);
    const totalExpenses = toNum(operatingExpenses + payrollOutflow);
    const netProfitLoss = toNum(netRevenue - totalExpenses);
    const profitMargin = netRevenue > 0 ? toNum((netProfitLoss / netRevenue) * 100) : 0;

    return {
      dateRange: { startDate: start, endDate: end, daysCount },
      financials: {
        collectedRevenue,
        refundedAmount,
        netRevenue,
        completedTransactions: revRes.rows[0]?.completed_tx_count || 0,
        pendingPayments: toNum(revRes.rows[0]?.pending_payments),
        totalBilledInvoices: invRes.rows[0]?.total_invoices || 0,
        totalBilledAmount: toNum(invRes.rows[0]?.total_billed),
        totalTaxCollected: toNum(invRes.rows[0]?.total_tax),
        totalDiscounts: toNum(invRes.rows[0]?.total_discount),
        unpaidInvoicesAmount: toNum(invRes.rows[0]?.unpaid_partial_billed),
        operatingExpenses,
        expenseCount: expRes.rows[0]?.expense_count || 0,
        payrollOutflow,
        payrollPaymentCount: payrollRes.rows[0]?.payroll_payment_count || 0,
        maintenanceCost: toNum(maintRes.rows[0]?.maintenance_cost),
        totalExpenses,
        netProfitLoss,
        profitMargin,
      },
      occupancy: {
        ...roomsRes.rows[0],
        bookedRoomNights,
        totalAvailableRoomNights,
        occupancyRate,
        liveOccupancyRate:
          totalRooms > 0 ? toNum(((roomsRes.rows[0]?.occupied_rooms || 0) / totalRooms) * 100) : 0,
      },
      bookings: {
        totalBookings: bookingsRes.rows[0]?.total_bookings || 0,
        confirmed: bookingsRes.rows[0]?.confirmed_count || 0,
        completed: bookingsRes.rows[0]?.completed_count || 0,
        pending: bookingsRes.rows[0]?.pending_count || 0,
        cancelled: bookingsRes.rows[0]?.cancelled_count || 0,
        bookingsValue: toNum(bookingsRes.rows[0]?.bookings_value),
      },
      guests: {
        ...guestSummaryRes.rows[0],
        topGuests: topGuestsRes.rows.map((g) => ({
          ...g,
          total_spent: toNum(g.total_spent),
        })),
      },
      breakdowns: {
        paymentMethods: methodRes.rows.map((m) => ({
          ...m,
          total_amount: toNum(m.total_amount),
        })),
        expenseCategories: expCatRes.rows.map((c) => ({
          ...c,
          total_amount: toNum(c.total_amount),
        })),
        roomTypePerformance: roomTypePerfRes.rows.map((rt) => ({
          ...rt,
          revenue: toNum(rt.revenue),
        })),
        dailyTrend: trendRes.rows.map((d) => ({
          date: d.date,
          revenue: toNum(d.revenue),
          expenses: toNum(d.expenses),
          net: toNum(toNum(d.revenue) - toNum(d.expenses)),
        })),
      },
    };
  },

  /**
   * Detailed Bookings List for Reports Table & Export
   */
  async getBookingReport({ startDate, endDate, status } = {}) {
    const { startDate: start, endDate: end } = normalizeDateRange(startDate, endDate);
    let sql = `
      SELECT
        r.id,
        r.check_in_date,
        r.check_out_date,
        (r.check_out_date - r.check_in_date)::int AS nights,
        r.number_of_guests,
        r.status,
        r.total_amount,
        g.first_name || ' ' || g.last_name AS guest_name,
        g.phone AS guest_phone,
        rm.room_number,
        rt.name AS room_type,
        COALESCE(i.invoice_number, 'Pending') AS invoice_number,
        COALESCE(i.payment_status, 'unbilled') AS billing_status
      FROM reservations r
      JOIN guests g ON r.guest_id = g.id
      JOIN rooms rm ON r.room_id = rm.id
      JOIN room_types rt ON rm.room_type_id = rt.id
      LEFT JOIN invoices i ON i.reservation_id = r.id
      WHERE r.check_in_date BETWEEN $1::date AND $2::date
    `;
    const params = [start, end];
    if (status && status !== "all") {
      params.push(status);
      sql += ` AND r.status = $${params.length}`;
    }
    sql += " ORDER BY r.check_in_date DESC, r.id DESC LIMIT 200;";
    const res = await query(sql, params);
    return res.rows.map((row) => ({ ...row, total_amount: toNum(row.total_amount) }));
  },
};

module.exports = Reports;
