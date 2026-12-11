import { useState, useEffect, useCallback } from 'react'
import {
  BarChart3,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  BedDouble,
  CalendarCheck,
  Users,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Filter,
  Crown,
} from 'lucide-react'
import { reportsAPI } from '../services/api'
import { exportToPDF, exportToExcel } from '../utils/exportUtils'

function fmtMoney(v) {
  return `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function getPresetDates(preset) {
  const now = new Date()
  const today = now.toISOString().split('T')[0]
  if (preset === 'today') return { startDate: today, endDate: today }
  if (preset === '7d') {
    const d = new Date(now)
    d.setDate(d.getDate() - 6)
    return { startDate: d.toISOString().split('T')[0], endDate: today }
  }
  if (preset === 'last_month') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const last = new Date(now.getFullYear(), now.getMonth(), 0)
    return { startDate: first.toISOString().split('T')[0], endDate: last.toISOString().split('T')[0] }
  }
  if (preset === 'this_year') {
    const first = new Date(now.getFullYear(), 0, 1)
    return { startDate: first.toISOString().split('T')[0], endDate: today }
  }
  // default: this_month
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  return { startDate: first.toISOString().split('T')[0], endDate: today }
}

export default function Reports() {
  const initialRange = getPresetDates('this_month')
  const [startDate, setStartDate] = useState(initialRange.startDate)
  const [endDate, setEndDate] = useState(initialRange.endDate)
  const [bookingStatusFilter, setBookingStatusFilter] = useState('all')
  const [activeTab, setActiveTab] = useState('financials')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [overview, setOverview] = useState(null)
  const [bookingRows, setBookingRows] = useState([])

  const loadReports = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [ovRes, bkRes] = await Promise.all([
        reportsAPI.getOverview({ startDate, endDate }),
        reportsAPI.getBookings({ startDate, endDate, status: bookingStatusFilter }),
      ])
      if (ovRes?.success) setOverview(ovRes.data)
      if (bkRes?.success) setBookingRows(Array.isArray(bkRes.data) ? bkRes.data : [])
    } catch (err) {
      setError(err?.message || 'Failed to load analytics data.')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, bookingStatusFilter])

  useEffect(() => {
    const id = setTimeout(() => { loadReports() }, 0)
    return () => clearTimeout(id)
  }, [loadReports])

  const applyPreset = (preset) => {
    const { startDate: s, endDate: e } = getPresetDates(preset)
    setStartDate(s)
    setEndDate(e)
  }

  const handleExportPDF = () => {
    if (!overview) return
    const f = overview.financials
    const o = overview.occupancy

    if (activeTab === 'bookings') {
      exportToPDF({
        title: 'BOOKINGS & RESERVATION REPORT',
        subtitle: `Period: ${startDate} to ${endDate}`,
        summaryItems: [
          { label: 'Total Bookings', value: String(overview.bookings.totalBookings) },
          { label: 'Confirmed / Completed', value: String(overview.bookings.confirmed + overview.bookings.completed) },
          { label: 'Cancelled', value: String(overview.bookings.cancelled) },
          { label: 'Bookings Value', value: fmtMoney(overview.bookings.bookingsValue) },
        ],
        columns: [
          { header: 'Res #', key: 'id' },
          { header: 'Guest', key: 'guest_name' },
          { header: 'Phone', key: 'guest_phone' },
          { header: 'Room', accessor: (r) => `${r.room_number} (${r.room_type})` },
          { header: 'Check-In', accessor: (r) => String(r.check_in_date).split('T')[0] },
          { header: 'Check-Out', accessor: (r) => String(r.check_out_date).split('T')[0] },
          { header: 'Nights', key: 'nights' },
          { header: 'Status', accessor: (r) => String(r.status).toUpperCase() },
          { header: 'Amount', accessor: (r) => fmtMoney(r.total_amount) },
        ],
        rows: bookingRows,
        filename: `GitaDevi-Bookings-Report-${startDate}-to-${endDate}.pdf`,
      })
      return
    }

    if (activeTab === 'guests') {
      exportToPDF({
        title: 'TOP GUESTS & DEMOGRAPHICS REPORT',
        subtitle: `Period: ${startDate} to ${endDate}`,
        summaryItems: [
          { label: 'Registered Guests', value: String(overview.guests.total_registered_guests) },
          { label: 'New in Period', value: String(overview.guests.new_guests_in_range) },
          { label: 'Repeat Guests', value: String(overview.guests.repeat_guests_count) },
          { label: 'Occupancy Rate', value: `${o.occupancyRate}%` },
        ],
        columns: [
          { header: 'Guest Name', key: 'full_name' },
          { header: 'Phone', key: 'phone' },
          { header: 'Email', accessor: (g) => g.email || '-' },
          { header: 'Nationality', accessor: (g) => g.nationality || 'Indian' },
          { header: 'Total Stays', key: 'total_bookings' },
          { header: 'Total Spent', accessor: (g) => fmtMoney(g.total_spent) },
        ],
        rows: overview.guests.topGuests || [],
        filename: `GitaDevi-Guest-Report-${startDate}-to-${endDate}.pdf`,
      })
      return
    }

    // Default Financial & P&L Daily Trend PDF
    exportToPDF({
      title: 'FINANCIAL PROFIT & LOSS AND OCCUPANCY REPORT',
      subtitle: `Period: ${startDate} to ${endDate}`,
      summaryItems: [
        { label: 'Net Revenue', value: fmtMoney(f.netRevenue) },
        { label: 'Total Expenses + Payroll', value: fmtMoney(f.totalExpenses) },
        { label: 'Net Profit / Loss', value: fmtMoney(f.netProfitLoss) },
        { label: 'Period Occupancy', value: `${o.occupancyRate}%` },
      ],
      columns: [
        { header: 'Date', key: 'date' },
        { header: 'Collected Revenue', accessor: (d) => fmtMoney(d.revenue) },
        { header: 'Operating Expenses', accessor: (d) => fmtMoney(d.expenses) },
        { header: 'Daily Net Cashflow', accessor: (d) => fmtMoney(d.net) },
      ],
      rows: overview.breakdowns.dailyTrend || [],
      filename: `GitaDevi-Financial-Report-${startDate}-to-${endDate}.pdf`,
    })
  }

  const handleExportExcel = () => {
    if (!overview) return
    const f = overview.financials
    const o = overview.occupancy

    exportToExcel({
      filename: `GitaDevi-Complete-Reports-${startDate}-to-${endDate}.xlsx`,
      sheets: [
        {
          sheetName: 'P&L Summary',
          columns: [
            { header: 'Metric', key: 'metric' },
            { header: 'Value', key: 'value' },
          ],
          rows: [
            { metric: 'Report Period', value: `${startDate} to ${endDate}` },
            { metric: 'Collected Revenue (Payments)', value: f.collectedRevenue },
            { metric: 'Refunded Amount', value: f.refundedAmount },
            { metric: 'Net Revenue', value: f.netRevenue },
            { metric: 'Total Invoiced / Billed', value: f.totalBilledAmount },
            { metric: 'Tax (GST) in Invoices', value: f.totalTaxCollected },
            { metric: 'Operating Expenses', value: f.operatingExpenses },
            { metric: 'Payroll Salary Paid', value: f.payrollOutflow },
            { metric: 'Total Outflow (Expenses + Payroll)', value: f.totalExpenses },
            { metric: 'Net Profit / Loss', value: f.netProfitLoss },
            { metric: 'Profit Margin (%)', value: f.profitMargin },
            { metric: 'Period Occupancy Rate (%)', value: o.occupancyRate },
            { metric: 'Booked Room Nights', value: o.bookedRoomNights },
            { metric: 'Total Bookings in Period', value: overview.bookings.totalBookings },
          ],
        },
        {
          sheetName: 'Daily Cashflow',
          columns: [
            { header: 'Date', key: 'date' },
            { header: 'Revenue (INR)', key: 'revenue' },
            { header: 'Expenses (INR)', key: 'expenses' },
            { header: 'Net (INR)', key: 'net' },
          ],
          rows: overview.breakdowns.dailyTrend || [],
        },
        {
          sheetName: 'Bookings Report',
          columns: [
            { header: 'Reservation ID', key: 'id' },
            { header: 'Guest Name', key: 'guest_name' },
            { header: 'Phone', key: 'guest_phone' },
            { header: 'Room', key: 'room_number' },
            { header: 'Room Type', key: 'room_type' },
            { header: 'Check-In', accessor: (r) => String(r.check_in_date).split('T')[0] },
            { header: 'Check-Out', accessor: (r) => String(r.check_out_date).split('T')[0] },
            { header: 'Nights', key: 'nights' },
            { header: 'Status', key: 'status' },
            { header: 'Invoice #', key: 'invoice_number' },
            { header: 'Total Amount', key: 'total_amount' },
          ],
          rows: bookingRows,
        },
        {
          sheetName: 'Top Guests',
          columns: [
            { header: 'Guest Name', key: 'full_name' },
            { header: 'Phone', key: 'phone' },
            { header: 'Email', key: 'email' },
            { header: 'Nationality', key: 'nationality' },
            { header: 'Total Bookings', key: 'total_bookings' },
            { header: 'Total Spent (INR)', key: 'total_spent' },
          ],
          rows: overview.guests.topGuests || [],
        },
      ],
    })
  }

  const f = overview?.financials || {}
  const o = overview?.occupancy || {}
  const b = overview?.bookings || {}
  const g = overview?.guests || {}
  const maxBar = Math.max(
    1,
    ...(overview?.breakdowns?.dailyTrend || []).map((d) => Math.max(d.revenue, d.expenses)),
  )

  return (
    <div style={styles.container}>
      {/* Luxury Header */}
      <div style={styles.header}>
        <div>
          <div style={styles.badge}>
            <Crown size={13} color="#6B0F2A" />
            <span>BUSINESS INTELLIGENCE • REAL POSTGRESQL ANALYTICS</span>
          </div>
          <h1 style={styles.title}>Reports & Analytics</h1>
          <p style={styles.subtitle}>
            Live revenue, operating expenses, payroll P&amp;L, occupancy rates, bookings, and guest performance
          </p>
        </div>

        <div style={styles.headerActions}>
          <button style={styles.btnSecondary} onClick={loadReports} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button style={styles.btnExcel} onClick={handleExportExcel} disabled={!overview}>
            <FileSpreadsheet size={15} />
            <span>Export Excel</span>
          </button>
          <button style={styles.btnGold} onClick={handleExportPDF} disabled={!overview}>
            <FileText size={15} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div style={styles.filterBar}>
        <div style={styles.filterLeft}>
          <Filter size={16} color="#6B0F2A" />
          <span style={styles.filterLabel}>Date Range:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={styles.dateInput}
          />
          <span style={{ color: '#6E5860', fontSize: '13px' }}>to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            style={styles.dateInput}
          />
        </div>
        <div style={styles.presetGroup}>
          {[
            { id: 'today', label: 'Today' },
            { id: '7d', label: 'Last 7 Days' },
            { id: 'this_month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'this_year', label: 'This Year' },
          ].map((p) => (
            <button key={p.id} style={styles.presetBtn} onClick={() => applyPreset(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}

      {/* Top KPI Grid */}
      <div style={styles.kpiGrid}>
        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>NET REVENUE</span>
            <IndianRupee size={18} color="#15803D" />
          </div>
          <div style={{ ...styles.kpiValue, color: '#15803D' }}>{fmtMoney(f.netRevenue)}</div>
          <div style={styles.kpiSub}>
            Collected {fmtMoney(f.collectedRevenue)} • Refunds {fmtMoney(f.refundedAmount)}
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>TOTAL OUTFLOW</span>
            <TrendingDown size={18} color="#B91C1C" />
          </div>
          <div style={{ ...styles.kpiValue, color: '#B91C1C' }}>{fmtMoney(f.totalExpenses)}</div>
          <div style={styles.kpiSub}>
            Expenses {fmtMoney(f.operatingExpenses)} + Payroll {fmtMoney(f.payrollOutflow)}
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>NET PROFIT / LOSS</span>
            <TrendingUp size={18} color={f.netProfitLoss >= 0 ? '#6B0F2A' : '#B91C1C'} />
          </div>
          <div
            style={{
              ...styles.kpiValue,
              color: f.netProfitLoss >= 0 ? '#6B0F2A' : '#B91C1C',
            }}
          >
            {fmtMoney(f.netProfitLoss)}
          </div>
          <div style={styles.kpiSub}>Margin: {f.profitMargin || 0}% • Tax Billed: {fmtMoney(f.totalTaxCollected)}</div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>OCCUPANCY RATE</span>
            <BedDouble size={18} color="#6B0F2A" />
          </div>
          <div style={{ ...styles.kpiValue, color: '#831434' }}>{o.occupancyRate || 0}%</div>
          <div style={styles.kpiSub}>
            {o.bookedRoomNights || 0} / {o.totalAvailableRoomNights || 0} room-nights • Live {o.liveOccupancyRate || 0}%
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>BOOKINGS</span>
            <CalendarCheck size={18} color="#1D4ED8" />
          </div>
          <div style={{ ...styles.kpiValue, color: '#1D4ED8' }}>{b.totalBookings || 0}</div>
          <div style={styles.kpiSub}>
            Confirmed {b.confirmed || 0} • Completed {b.completed || 0} • Cancelled {b.cancelled || 0}
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>GUESTS DATABASE</span>
            <Users size={18} color="#6D28D9" />
          </div>
          <div style={{ ...styles.kpiValue, color: '#6D28D9' }}>{g.total_registered_guests || 0}</div>
          <div style={styles.kpiSub}>
            New: {g.new_guests_in_range || 0} • Repeat Guests: {g.repeat_guests_count || 0}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={styles.tabBar}>
        {[
          { id: 'financials', label: 'Financials & P&L', icon: BarChart3 },
          { id: 'occupancy', label: 'Occupancy & Room Types', icon: BedDouble },
          { id: 'bookings', label: 'Bookings Report', icon: CalendarCheck },
          { id: 'guests', label: 'Guest Analytics', icon: Users },
        ].map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              style={active ? styles.tabActive : styles.tabBtn}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {loading ? (
        <div style={styles.loadingCard}>
          <RefreshCw size={26} color="#6B0F2A" />
          <p style={{ color: '#4A353D', marginTop: '10px' }}>Querying live PostgreSQL analytics...</p>
        </div>
      ) : (
        <>
          {activeTab === 'financials' && (
            <div style={styles.sectionGrid}>
              {/* Expense Categories */}
              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Expense Breakdown by Category</h3>
                {(overview?.breakdowns?.expenseCategories || []).length === 0 ? (
                  <p style={styles.emptyText}>No expenses recorded in this date range.</p>
                ) : (
                  <div style={styles.list}>
                    {overview.breakdowns.expenseCategories.map((c) => (
                      <div key={c.category} style={styles.listRow}>
                        <div>
                          <div style={styles.listLabel}>{String(c.category).replace('_', ' ').toUpperCase()}</div>
                          <div style={styles.listSub}>{c.count} entry(s)</div>
                        </div>
                        <div style={styles.listAmountRed}>{fmtMoney(c.total_amount)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payment Methods */}
              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Revenue by Payment Method</h3>
                {(overview?.breakdowns?.paymentMethods || []).length === 0 ? (
                  <p style={styles.emptyText}>No completed payments in this date range.</p>
                ) : (
                  <div style={styles.list}>
                    {overview.breakdowns.paymentMethods.map((m) => (
                      <div key={m.payment_method} style={styles.listRow}>
                        <div>
                          <div style={styles.listLabel}>{String(m.payment_method).replace('_', ' ').toUpperCase()}</div>
                          <div style={styles.listSub}>{m.tx_count} transaction(s)</div>
                        </div>
                        <div style={styles.listAmountGreen}>{fmtMoney(m.total_amount)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Daily Trend */}
              <div style={{ ...styles.card, gridColumn: '1 / -1' }}>
                <h3 style={styles.cardTitle}>Daily Revenue vs Expense Trend</h3>
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>DATE</th>
                        <th style={styles.th}>VISUAL COMPARISON</th>
                        <th style={styles.th}>REVENUE</th>
                        <th style={styles.th}>EXPENSES</th>
                        <th style={styles.th}>NET CASHFLOW</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(overview?.breakdowns?.dailyTrend || []).slice(-31).map((d) => (
                        <tr key={d.date} style={styles.tr}>
                          <td style={styles.td}>{d.date}</td>
                          <td style={{ ...styles.td, minWidth: '220px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <div
                                style={{
                                  height: '6px',
                                  borderRadius: '4px',
                                  backgroundColor: '#15803D',
                                  width: `${Math.max(2, (d.revenue / maxBar) * 100)}%`,
                                }}
                              />
                              <div
                                style={{
                                  height: '6px',
                                  borderRadius: '4px',
                                  backgroundColor: '#B91C1C',
                                  width: `${Math.max(2, (d.expenses / maxBar) * 100)}%`,
                                }}
                              />
                            </div>
                          </td>
                          <td style={{ ...styles.td, color: '#15803D' }}>{fmtMoney(d.revenue)}</td>
                          <td style={{ ...styles.td, color: '#B91C1C' }}>{fmtMoney(d.expenses)}</td>
                          <td style={{ ...styles.td, color: d.net >= 0 ? '#6B0F2A' : '#B91C1C', fontWeight: '700' }}>
                            {fmtMoney(d.net)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'occupancy' && (
            <div style={styles.sectionGrid}>
              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Current Live Room Status Distribution</h3>
                <div style={styles.list}>
                  <div style={styles.listRow}>
                    <span style={styles.listLabel}>Total Rooms</span>
                    <span style={styles.listAmountGold}>{o.total_rooms || 0}</span>
                  </div>
                  <div style={styles.listRow}>
                    <span style={styles.listLabel}>Available</span>
                    <span style={styles.listAmountGreen}>{o.available_rooms || 0}</span>
                  </div>
                  <div style={styles.listRow}>
                    <span style={styles.listLabel}>Occupied</span>
                    <span style={styles.listAmountGold}>{o.occupied_rooms || 0}</span>
                  </div>
                  <div style={styles.listRow}>
                    <span style={styles.listLabel}>Cleaning (Housekeeping)</span>
                    <span style={{ color: '#1D4ED8', fontWeight: '700' }}>{o.cleaning_rooms || 0}</span>
                  </div>
                  <div style={styles.listRow}>
                    <span style={styles.listLabel}>Maintenance</span>
                    <span style={styles.listAmountRed}>{o.maintenance_rooms || 0}</span>
                  </div>
                </div>
              </div>

              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Room Category Performance</h3>
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>ROOM TYPE</th>
                        <th style={styles.th}>ROOMS</th>
                        <th style={styles.th}>BOOKINGS</th>
                        <th style={styles.th}>BOOKED VALUE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(overview?.breakdowns?.roomTypePerformance || []).map((rt) => (
                        <tr key={rt.room_type} style={styles.tr}>
                          <td style={styles.td}>{rt.room_type}</td>
                          <td style={styles.td}>{rt.room_count}</td>
                          <td style={styles.td}>{rt.booking_count}</td>
                          <td style={{ ...styles.td, color: '#6B0F2A', fontWeight: '700' }}>
                            {fmtMoney(rt.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bookings' && (
            <div style={styles.card}>
              <div style={styles.cardHeaderRow}>
                <h3 style={styles.cardTitle}>Detailed Bookings Report ({bookingRows.length})</h3>
                <select
                  value={bookingStatusFilter}
                  onChange={(e) => setBookingStatusFilter(e.target.value)}
                  style={styles.dateInput}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>ID</th>
                      <th style={styles.th}>GUEST</th>
                      <th style={styles.th}>ROOM</th>
                      <th style={styles.th}>CHECK-IN</th>
                      <th style={styles.th}>CHECK-OUT</th>
                      <th style={styles.th}>NIGHTS</th>
                      <th style={styles.th}>STATUS</th>
                      <th style={styles.th}>INVOICE</th>
                      <th style={styles.th}>AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookingRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={styles.emptyTd}>No bookings found in this period.</td>
                      </tr>
                    ) : (
                      bookingRows.map((row) => (
                        <tr key={row.id} style={styles.tr}>
                          <td style={styles.td}>#{row.id}</td>
                          <td style={styles.td}>
                            <div style={{ fontWeight: '600', color: '#231419' }}>{row.guest_name}</div>
                            <div style={{ fontSize: '11px', color: '#6E5860' }}>{row.guest_phone}</div>
                          </td>
                          <td style={styles.td}>{row.room_number} ({row.room_type})</td>
                          <td style={styles.td}>{String(row.check_in_date).split('T')[0]}</td>
                          <td style={styles.td}>{String(row.check_out_date).split('T')[0]}</td>
                          <td style={styles.td}>{row.nights}</td>
                          <td style={styles.td}>
                            <span style={styles.statusPill}>{String(row.status).toUpperCase()}</span>
                          </td>
                          <td style={styles.td}>{row.invoice_number}</td>
                          <td style={{ ...styles.td, color: '#6B0F2A', fontWeight: '700' }}>
                            {fmtMoney(row.total_amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'guests' && (
            <div style={styles.card}>
              <h3 style={styles.cardTitle}>Top Guests by Total Revenue &amp; Stays</h3>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>GUEST NAME</th>
                      <th style={styles.th}>PHONE</th>
                      <th style={styles.th}>EMAIL</th>
                      <th style={styles.th}>NATIONALITY</th>
                      <th style={styles.th}>STAYS</th>
                      <th style={styles.th}>TOTAL PAID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(g.topGuests || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} style={styles.emptyTd}>No guest booking history yet.</td>
                      </tr>
                    ) : (
                      g.topGuests.map((guest) => (
                        <tr key={guest.id} style={styles.tr}>
                          <td style={{ ...styles.td, fontWeight: '600', color: '#6B0F2A' }}>{guest.full_name}</td>
                          <td style={styles.td}>{guest.phone}</td>
                          <td style={styles.td}>{guest.email || '-'}</td>
                          <td style={styles.td}>{guest.nationality || 'Indian'}</td>
                          <td style={styles.td}>{guest.total_bookings}</td>
                          <td style={{ ...styles.td, color: '#15803D', fontWeight: '700' }}>
                            {fmtMoney(guest.total_spent)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1440px', margin: '0 auto' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    flexWrap: 'wrap', gap: '16px', marginBottom: '20px',
  },
  badge: {
    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px',
    borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A',
  },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  headerActions: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  btnGold: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '10px',
    border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2',
    fontWeight: '800', fontSize: '13px', cursor: 'pointer',
  },
  btnExcel: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '10px',
    border: '1px solid rgba(21, 128, 61, 0.35)', backgroundColor: 'rgba(21, 128, 61, 0.10)',
    color: '#15803D', fontWeight: '700', fontSize: '13px', cursor: 'pointer',
  },
  btnSecondary: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px',
    border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF',
    color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer',
  },
  filterBar: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px',
    padding: '14px 18px', borderRadius: '14px', backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '20px',
  },
  filterLeft: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
  filterLabel: { fontSize: '13px', fontWeight: '700', color: '#4A353D' },
  dateInput: {
    padding: '8px 12px', borderRadius: '8px', border: '1px solid rgba(107, 15, 42, 0.24)',
    backgroundColor: '#FAF7F2', color: '#231419', fontSize: '13px',
  },
  presetGroup: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  presetBtn: {
    padding: '7px 12px', borderRadius: '8px', border: '1px solid rgba(107, 15, 42, 0.22)',
    backgroundColor: '#FAF7F2', color: '#6B0F2A', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
  },
  kpiGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '14px', marginBottom: '20px',
  },
  kpiCard: {
    backgroundColor: '#FFFFFF', borderRadius: '14px', padding: '16px',
    border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)',
  },
  kpiTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  kpiLabel: { fontSize: '11px', fontWeight: '800', color: '#6E5860', letterSpacing: '0.6px' },
  kpiValue: { fontSize: '22px', fontWeight: '900', marginBottom: '4px' },
  kpiSub: { fontSize: '11.5px', color: '#6E5860' },
  tabBar: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '18px' },
  tabBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
    borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.2)', backgroundColor: '#FFFFFF',
    color: '#4A353D', fontWeight: '600', fontSize: '13px', cursor: 'pointer',
  },
  tabActive: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
    borderRadius: '10px', border: '1px solid #6B0F2A',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2', fontWeight: '700', fontSize: '13px', cursor: 'pointer',
  },
  sectionGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px',
    border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)',
  },
  cardHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '10px', flexWrap: 'wrap' },
  cardTitle: { fontSize: '16px', fontWeight: '800', color: '#6B0F2A', margin: '0 0 14px' },
  list: { display: 'flex', flexDirection: 'column', gap: '10px' },
  listRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px',
    backgroundColor: '#FAF7F2', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.10)',
  },
  listLabel: { fontSize: '13px', fontWeight: '700', color: '#231419' },
  listSub: { fontSize: '11.5px', color: '#6E5860' },
  listAmountGreen: { fontSize: '14px', fontWeight: '800', color: '#15803D' },
  listAmountRed: { fontSize: '14px', fontWeight: '800', color: '#B91C1C' },
  listAmountGold: { fontSize: '14px', fontWeight: '800', color: '#6B0F2A' },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: {
    textAlign: 'left', padding: '11px 12px', fontSize: '11px', fontWeight: '800',
    color: '#6B0F2A', backgroundColor: '#FAF7F2', borderBottom: '1px solid rgba(107, 15, 42, 0.18)', whiteSpace: 'nowrap',
  },
  tr: { borderBottom: '1px solid rgba(107, 15, 42, 0.08)' },
  td: { padding: '11px 12px', fontSize: '13px', color: '#3D2830', whiteSpace: 'nowrap' },
  emptyTd: { textAlign: 'center', padding: '32px', color: '#6E5860', fontSize: '13.5px' },
  emptyText: { color: '#6E5860', fontSize: '13px' },
  statusPill: {
    padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700',
    backgroundColor: 'rgba(107, 15, 42, 0.10)', color: '#6B0F2A',
  },
  loadingCard: {
    backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '50px', textAlign: 'center',
    border: '1px solid rgba(107, 15, 42, 0.16)',
  },
  errorBox: {
    padding: '12px 16px', borderRadius: '10px', backgroundColor: 'rgba(185, 28, 28, 0.08)',
    border: '1px solid rgba(185, 28, 28, 0.3)', color: '#B91C1C', marginBottom: '16px', fontSize: '13px',
  },
}
