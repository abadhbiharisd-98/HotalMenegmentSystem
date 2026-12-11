import { useState, useEffect, useMemo, useRef } from 'react'
import {
  CreditCard,
  IndianRupee,
  Search,
  RefreshCw,
  Plus,
  RotateCcw,
  Receipt,
  Printer,
  X,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Banknote,
  QrCode,
  Building2,
  Check,
  CalendarCheck,
  ShieldCheck,
  TrendingUp,
  FileSpreadsheet,
  Download,
} from 'lucide-react'
import { paymentAPI } from '../services/api'
import SummaryCard from '../components/dashboard/SummaryCard'
import HotelLogo from '../components/common/HotelLogo'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

export default function Payments() {
  // Data states
  const [payments, setPayments] = useState([])
  const [stats, setStats] = useState({
    totalReceived: 0,
    todayCollections: 0,
    monthlyCollections: 0,
    totalRefunds: 0,
    pendingBalances: 0,
    countCompleted: 0,
    countRefunded: 0,
    methodTotals: {
      cash: 0,
      upi: 0,
      credit_card: 0,
      debit_card: 0,
      bank_transfer: 0,
    },
  })
  const [pendingReservations, setPendingReservations] = useState([])

  // Loading & refresh
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('')
  const [methodFilter, setMethodFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('latest')

  // Modals
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false)
  const [receiptData, setReceiptData] = useState(null)
  const [refundTargetPayment, setRefundTargetPayment] = useState(null)
  const [refundReason, setRefundReason] = useState('')
  const [refundSubmitting, setRefundSubmitting] = useState(false)

  // Record Payment Form
  const [formData, setFormData] = useState({
    reservationId: '',
    amount: '',
    paymentMethod: 'cash',
    transactionId: '',
    notes: '',
  })
  const [formErrors, setFormErrors] = useState({})
  const [recordSubmitting, setRecordSubmitting] = useState(false)

  // Toast feedback
  const [toast, setToast] = useState(null)

  const printAreaRef = useRef(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4500)
  }

  // Load all payments data concurrently from backend
  useEffect(() => {
    let isMounted = true

    async function loadData() {
      try {
        const [paymentsRes, statsRes, pendingRes] = await Promise.all([
          paymentAPI.getAllPayments(),
          paymentAPI.getPaymentStats(),
          paymentAPI.getPendingReservations(),
        ])

        if (isMounted) {
          setPayments(paymentsRes?.data || [])
          if (statsRes?.data) setStats(statsRes.data)
          setPendingReservations(pendingRes?.data || [])
        }
      } catch (err) {
        if (isMounted) {
          showToast(err.message || 'Failed to sync payments from PostgreSQL.', 'error')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [refreshTrigger])

  const handleRefresh = () => {
    setRefreshing(true)
    setRefreshTrigger((prev) => prev + 1)
  }

  // Filtered and Sorted Payments
  const filteredPayments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()

    return payments
      .filter((p) => {
        const guestName = `${p.first_name || ''} ${p.last_name || ''}`.toLowerCase()
        const matchesSearch =
          !q ||
          guestName.includes(q) ||
          (p.phone || '').toLowerCase().includes(q) ||
          (p.room_number || '').toLowerCase().includes(q) ||
          String(p.id) === q ||
          String(p.reservation_id) === q ||
          (p.transaction_id || '').toLowerCase().includes(q)

        const matchesMethod = methodFilter === 'all' || p.payment_method === methodFilter
        const matchesStatus = statusFilter === 'all' || p.payment_status === statusFilter

        return matchesSearch && matchesMethod && matchesStatus
      })
      .sort((a, b) => {
        const timeA = new Date(a.payment_date || 0).getTime()
        const timeB = new Date(b.payment_date || 0).getTime()
        return sortBy === 'oldest' ? timeA - timeB : timeB - timeA
      })
  }, [payments, searchTerm, methodFilter, statusFilter, sortBy])

  // Selected reservation details in Record Payment Modal
  const selectedReservation = useMemo(() => {
    if (!formData.reservationId) return null
    return pendingReservations.find((r) => String(r.reservation_id) === String(formData.reservationId))
  }, [formData.reservationId, pendingReservations])

  // Open Record Modal
  const openRecordModal = () => {
    setFormData({
      reservationId: pendingReservations.length > 0 ? String(pendingReservations[0].reservation_id) : '',
      amount: '',
      paymentMethod: 'cash',
      transactionId: '',
      notes: '',
    })
    setFormErrors({})
    setIsRecordModalOpen(true)
  }

  // Auto-fill full balance shortcut
  const handlePayFullBalance = () => {
    if (selectedReservation) {
      setFormData((prev) => ({
        ...prev,
        amount: String(selectedReservation.outstanding_balance),
      }))
    }
  }

  // Submit New Payment
  const handleRecordPayment = async (e) => {
    e.preventDefault()

    const errors = {}
    if (!formData.reservationId) {
      errors.reservationId = 'Please select a reservation.'
    }
    const numAmount = parseFloat(formData.amount)
    if (isNaN(numAmount) || numAmount <= 0) {
      errors.amount = 'Please enter a valid amount greater than ₹0.'
    } else if (selectedReservation && numAmount > parseFloat(selectedReservation.outstanding_balance)) {
      errors.amount = `Amount cannot exceed the remaining balance of ₹${parseFloat(selectedReservation.outstanding_balance).toLocaleString('en-IN')}.`
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors)
      return
    }

    setRecordSubmitting(true)
    try {
      const payload = {
        reservationId: parseInt(formData.reservationId, 10),
        amount: numAmount,
        paymentMethod: formData.paymentMethod,
        transactionId: formData.transactionId.trim() || undefined,
        notes: formData.notes.trim() || undefined,
      }

      await paymentAPI.createPayment(payload)
      showToast(
        `Payment of ₹${numAmount.toLocaleString('en-IN')} recorded successfully!`,
        'success'
      )
      setIsRecordModalOpen(false)
      handleRefresh()
    } catch (err) {
      showToast(err.message || 'Failed to record payment.', 'error')
    } finally {
      setRecordSubmitting(false)
    }
  }

  // Open Refund Modal
  const openRefundModal = (payment) => {
    setRefundTargetPayment(payment)
    setRefundReason('')
  }

  // Process Refund
  const handleProcessRefund = async (e) => {
    e.preventDefault()
    if (!refundTargetPayment) return

    setRefundSubmitting(true)
    try {
      await paymentAPI.processRefund(refundTargetPayment.id, {
        reason: refundReason.trim() || 'Guest refund request',
      })
      showToast(
        `Payment #${refundTargetPayment.id} of ₹${parseFloat(refundTargetPayment.amount).toLocaleString('en-IN')} refunded successfully.`,
        'success'
      )
      setRefundTargetPayment(null)
      handleRefresh()
    } catch (err) {
      showToast(err.message || 'Refund processing failed.', 'error')
    } finally {
      setRefundSubmitting(false)
    }
  }

  // View Receipt
  const handleViewReceipt = async (paymentId) => {
    try {
      const res = await paymentAPI.getPaymentById(paymentId)
      if (res?.data) {
        setReceiptData(res.data)
      }
    } catch (err) {
      showToast(err.message || 'Failed to load receipt details.', 'error')
    }
  }

  // Print Receipt Trigger
  const handlePrint = () => {
    window.print()
  }

  // Helper for Method Icon & Label
  const renderMethodBadge = (method) => {
    switch (method) {
      case 'cash':
        return (
          <span style={styles.methodBadgeCash}>
            <Banknote size={12} color="#15803D" />
            <span>Cash</span>
          </span>
        )
      case 'upi':
        return (
          <span style={styles.methodBadgeUpi}>
            <QrCode size={12} color="#1D4ED8" />
            <span>UPI</span>
          </span>
        )
      case 'credit_card':
        return (
          <span style={styles.methodBadgeCard}>
            <CreditCard size={12} color="#6B0F2A" />
            <span>Credit Card</span>
          </span>
        )
      case 'debit_card':
        return (
          <span style={styles.methodBadgeCard}>
            <CreditCard size={12} color="#B45309" />
            <span>Debit Card</span>
          </span>
        )
      case 'bank_transfer':
        return (
          <span style={styles.methodBadgeBank}>
            <Building2 size={12} color="#6D28D9" />
            <span>Bank Transfer</span>
          </span>
        )
      default:
        return <span>{method}</span>
    }
  }

  return (
    <div style={styles.container}>
      {/* Print-specific style rules */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-receipt-card, #printable-receipt-card * {
            visibility: visible;
          }
          #printable-receipt-card {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background-color: #ffffff !important;
            color: #000000 !important;
            border: none !important;
            box-shadow: none !important;
            padding: 30px !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            ...styles.toast,
            backgroundColor: toast.type === 'success' ? '#15803D' : '#B91C1C',
            borderColor: toast.type === 'success' ? '#166534' : '#991B1B',
          }}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={18} color="#FFFFFF" />
          ) : (
            <AlertCircle size={18} color="#FFFFFF" />
          )}
          <span style={styles.toastText}>{toast.message}</span>
          <button style={styles.toastClose} onClick={() => setToast(null)}>
            <X size={16} color="#ffffff" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div style={styles.headerCard}>
        <div style={styles.headerLeft}>
          <div style={styles.headerBadge}>
            <Wallet size={14} color="#F3E5D0" />
            <span>FINANCIAL TREASURY & COLLECTIONS</span>
          </div>
          <h1 style={styles.headerTitle}>Payments & Revenue Ledger</h1>
          <p style={styles.headerSubtitle}>
            Track real-time room collections, advance deposits, multi-channel payment settlements, official printable guest receipts, and controlled refund audits.
          </p>
        </div>

        <div style={styles.headerRight}>
          <button
            style={styles.refreshBtn}
            onClick={() =>
              exportTableToExcel({
                sheetName: 'Payments',
                columns: [
                  { header: 'ID', key: 'id' },
                  { header: 'Guest', accessor: (p) => p.guest_name || `Res #${p.reservation_id}` },
                  { header: 'Room', accessor: (p) => p.room_number || '-' },
                  { header: 'Method', accessor: (p) => String(p.payment_method || '').toUpperCase() },
                  { header: 'Status', accessor: (p) => String(p.payment_status || '').toUpperCase() },
                  { header: 'Amount', accessor: (p) => Number(p.amount || 0) },
                  { header: 'Transaction ID', accessor: (p) => p.transaction_id || '-' },
                  { header: 'Date', accessor: (p) => (p.payment_date ? String(p.payment_date).split('T')[0] : '-') },
                ],
                rows: filteredPayments,
                filename: 'GitaDevi-Payments.xlsx',
              })
            }
          >
            <FileSpreadsheet size={16} color="#D1FAE5" />
            <span style={{ color: '#D1FAE5' }}>Excel</span>
          </button>
          <button
            style={styles.refreshBtn}
            onClick={() =>
              exportToPDF({
                title: 'PAYMENTS & REVENUE LEDGER',
                columns: [
                  { header: 'ID', key: 'id' },
                  { header: 'Guest', accessor: (p) => p.guest_name || `Res #${p.reservation_id}` },
                  { header: 'Room', accessor: (p) => p.room_number || '-' },
                  { header: 'Method', accessor: (p) => String(p.payment_method || '').toUpperCase() },
                  { header: 'Status', accessor: (p) => String(p.payment_status || '').toUpperCase() },
                  { header: 'Amount', accessor: (p) => `₹${Number(p.amount || 0).toFixed(2)}` },
                  { header: 'Txn Ref', accessor: (p) => p.transaction_id || '-' },
                  { header: 'Date', accessor: (p) => (p.payment_date ? String(p.payment_date).split('T')[0] : '-') },
                ],
                rows: filteredPayments,
                filename: 'GitaDevi-Payments.pdf',
              })
            }
          >
            <Download size={16} color="#FAF7F2" />
            <span>PDF</span>
          </button>
          <button style={styles.recordBtn} onClick={openRecordModal}>
            <Plus size={18} color="#6B0F2A" />
            <span>Record Payment</span>
          </button>
          <button
            style={styles.refreshBtn}
            onClick={handleRefresh}
            disabled={refreshing}
            title="Sync live payments ledger from PostgreSQL"
          >
            <RefreshCw
              size={16}
              color="#FAF7F2"
              style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }}
            />
            <span>{refreshing ? 'Syncing...' : 'Sync Live DB'}</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Cards */}
      <div style={styles.summaryGrid}>
        <SummaryCard
          title="Total Payments Received"
          value={`₹${stats.totalReceived.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          subtitle={`${stats.countCompleted} completed transactions`}
          icon={IndianRupee}
        />
        <SummaryCard
          title="Today's Collections"
          value={`₹${stats.todayCollections.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          subtitle="Collections recorded today"
          icon={TrendingUp}
        />
        <SummaryCard
          title="Monthly Collections"
          value={`₹${stats.monthlyCollections.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          subtitle="Current calendar month"
          icon={CalendarCheck}
        />
        <SummaryCard
          title="Pending Balances"
          value={`₹${stats.pendingBalances.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          subtitle="Outstanding active stay dues"
          icon={Wallet}
        />
      </div>

      {/* Secondary Channels Breakdown Strip */}
      <div style={styles.channelStrip}>
        <div style={styles.channelItem}>
          <Banknote size={15} color="#15803D" />
          <span style={styles.channelLabel}>Cash:</span>
          <span style={styles.channelValue}>
            ₹{(stats.methodTotals?.cash || 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div style={styles.channelDivider} />

        <div style={styles.channelItem}>
          <QrCode size={15} color="#1D4ED8" />
          <span style={styles.channelLabel}>UPI / QR:</span>
          <span style={styles.channelValue}>
            ₹{(stats.methodTotals?.upi || 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div style={styles.channelDivider} />

        <div style={styles.channelItem}>
          <CreditCard size={15} color="#6B0F2A" />
          <span style={styles.channelLabel}>Credit Card:</span>
          <span style={styles.channelValue}>
            ₹{(stats.methodTotals?.credit_card || 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div style={styles.channelDivider} />

        <div style={styles.channelItem}>
          <CreditCard size={15} color="#B45309" />
          <span style={styles.channelLabel}>Debit Card:</span>
          <span style={styles.channelValue}>
            ₹{(stats.methodTotals?.debit_card || 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div style={styles.channelDivider} />

        <div style={styles.channelItem}>
          <Building2 size={15} color="#6D28D9" />
          <span style={styles.channelLabel}>Bank Transfer:</span>
          <span style={styles.channelValue}>
            ₹{(stats.methodTotals?.bank_transfer || 0).toLocaleString('en-IN')}
          </span>
        </div>
        <div style={styles.channelDivider} />

        <div style={styles.channelItem}>
          <RotateCcw size={15} color="#B91C1C" />
          <span style={styles.channelLabel}>Refunds:</span>
          <span style={{ ...styles.channelValue, color: '#B91C1C' }}>
            ₹{stats.totalRefunds.toLocaleString('en-IN')} ({stats.countRefunded})
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={styles.filterBarCard}>
        <div style={styles.searchWrapper}>
          <Search size={16} color="#6E5860" style={styles.searchIcon} />
          <input
            type="text"
            placeholder="Search by Payment ID, Guest, Phone, Room #, Ref #..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={styles.searchInput}
          />
          {searchTerm && (
            <button style={styles.clearSearchBtn} onClick={() => setSearchTerm('')}>
              <X size={14} color="#6E5860" />
            </button>
          )}
        </div>

        <div style={styles.filtersGroup}>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            style={styles.filterSelect}
          >
            <option value="all">All Payment Channels</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI / QR</option>
            <option value="credit_card">Credit Card</option>
            <option value="debit_card">Debit Card</option>
            <option value="bank_transfer">Bank Transfer</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={styles.filterSelect}
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="refunded">Refunded</option>
            <option value="pending">Pending</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={styles.filterSelect}
          >
            <option value="latest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
          </select>
        </div>
      </div>

      {/* Main Payment Directory Table */}
      <div style={styles.tableCard}>
        <div style={styles.tableHeaderSection}>
          <div style={styles.tableHeading}>
            <Receipt size={18} color="#6B0F2A" />
            <h2 style={styles.tableTitleText}>Transaction History Ledger</h2>
          </div>
          <span style={styles.tableSubtitleText}>
            Showing {filteredPayments.length} transactions
          </span>
        </div>

        {loading ? (
          <div style={styles.loadingBox}>
            <RefreshCw size={24} color="#6B0F2A" style={{ animation: 'spin 1s linear infinite' }} />
            <span style={styles.loadingText}>Synchronizing payments from PostgreSQL...</span>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div style={styles.emptyBox}>
            <Wallet size={48} color="#6B0F2A" style={{ opacity: 0.4 }} />
            <h3 style={styles.emptyTitle}>No Payment Transactions Found</h3>
            <p style={styles.emptyDesc}>
              {searchTerm || methodFilter !== 'all' || statusFilter !== 'all'
                ? 'No transactions matched your active search or filters.'
                : 'No payments have been recorded yet. Click "Record Payment" to post a guest payment.'}
            </p>
          </div>
        ) : (
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.thRow}>
                  <th style={styles.th}>Payment ID</th>
                  <th style={styles.th}>Guest & Room</th>
                  <th style={styles.th}>Date & Time</th>
                  <th style={styles.th}>Channel / Method</th>
                  <th style={styles.th}>Reference / Txn ID</th>
                  <th style={styles.th}>Amount</th>
                  <th style={styles.th}>Status</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((p) => {
                  const payDate = new Date(p.payment_date)
                  const isRefunded = p.payment_status === 'refunded'
                  const isCompleted = p.payment_status === 'completed'
                  const amt = parseFloat(p.amount || 0)

                  return (
                    <tr key={p.id} style={styles.tr}>
                      {/* Payment ID */}
                      <td style={styles.td}>
                        <div style={styles.payIdPill}>
                          <span>#{p.id}</span>
                        </div>
                      </td>

                      {/* Guest & Room */}
                      <td style={styles.td}>
                        <div style={styles.guestCol}>
                          <span style={styles.guestName}>
                            {p.first_name} {p.last_name}
                          </span>
                          <span style={styles.roomSub}>
                            Room #{p.room_number} • Res #{p.reservation_id}
                          </span>
                        </div>
                      </td>

                      {/* Date & Time */}
                      <td style={styles.td}>
                        <div style={styles.dateCol}>
                          <span style={styles.dateVal}>
                            {payDate.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                          <span style={styles.timeVal}>
                            {payDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </td>

                      {/* Payment Method */}
                      <td style={styles.td}>{renderMethodBadge(p.payment_method)}</td>

                      {/* Reference / Txn ID */}
                      <td style={styles.td}>
                        <span style={styles.txIdText} title={p.transaction_id || 'Direct front desk'}>
                          {p.transaction_id || 'Direct front desk'}
                        </span>
                      </td>

                      {/* Amount */}
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.amountText,
                            color: isRefunded ? '#B91C1C' : '#6B0F2A',
                            textDecoration: isRefunded ? 'line-through' : 'none',
                          }}
                        >
                          ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </td>

                      {/* Status */}
                      <td style={styles.td}>
                        {isCompleted ? (
                          <span style={styles.completedBadge}>
                            <CheckCircle2 size={12} color="#15803D" />
                            <span>Completed</span>
                          </span>
                        ) : isRefunded ? (
                          <span style={styles.refundedBadge}>
                            <RotateCcw size={12} color="#B91C1C" />
                            <span>Refunded</span>
                          </span>
                        ) : (
                          <span style={styles.pendingBadge}>
                            <span>{p.payment_status}</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ ...styles.td, textAlign: 'right' }}>
                        <div style={styles.actionBtnsGroup}>
                          <button
                            style={styles.receiptActionBtn}
                            onClick={() => handleViewReceipt(p.id)}
                            title="Generate Official Receipt"
                          >
                            <Receipt size={14} color="#6B0F2A" />
                            <span>Receipt</span>
                          </button>

                          {isCompleted && (
                            <button
                              style={styles.refundActionBtn}
                              onClick={() => openRefundModal(p)}
                              title="Process Controlled Refund"
                            >
                              <RotateCcw size={14} color="#B91C1C" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MODAL 1: RECORD NEW PAYMENT */}
      {/* ==================================================================== */}
      {isRecordModalOpen && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={styles.modalIconWrap}>
                  <IndianRupee size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Record Guest Payment</h3>
                  <span style={styles.modalSubheading}>
                    Post settlement into live PostgreSQL payments ledger
                  </span>
                </div>
              </div>
              <button
                style={styles.modalCloseBtn}
                onClick={() => setIsRecordModalOpen(false)}
                disabled={recordSubmitting}
              >
                <X size={18} color="#6E5860" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment}>
              <div style={styles.modalBody}>
                {/* Reservation Selector */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Select Guest Reservation / Folio *</label>
                  {pendingReservations.length === 0 ? (
                    <div style={styles.noPendingBox}>
                      <AlertCircle size={16} color="#B45309" />
                      <span>No reservations with outstanding balance found in database.</span>
                    </div>
                  ) : (
                    <select
                      value={formData.reservationId}
                      onChange={(e) =>
                        setFormData({ ...formData, reservationId: e.target.value })
                      }
                      style={styles.select}
                    >
                      <option value="">-- Select Active / Pending Reservation --</option>
                      {pendingReservations.map((res) => (
                        <option key={res.reservation_id} value={res.reservation_id}>
                          Res #{res.reservation_id} - {res.first_name} {res.last_name} (Room #{res.room_number}) • Due: ₹{parseFloat(res.outstanding_balance).toLocaleString('en-IN')}
                        </option>
                      ))}
                    </select>
                  )}
                  {formErrors.reservationId && (
                    <span style={styles.errorText}>{formErrors.reservationId}</span>
                  )}
                </div>

                {/* Selected Reservation Folio Summary */}
                {selectedReservation && (
                  <div style={styles.folioSummaryCard}>
                    <div style={styles.folioSummaryRow}>
                      <div>
                        <span style={styles.folioSumLabel}>Guest</span>
                        <span style={styles.folioSumVal}>
                          {selectedReservation.first_name} {selectedReservation.last_name} ({selectedReservation.phone})
                        </span>
                      </div>
                      <div>
                        <span style={styles.folioSumLabel}>Room</span>
                        <span style={styles.folioSumVal}>
                          #{selectedReservation.room_number} ({selectedReservation.room_type})
                        </span>
                      </div>
                    </div>
                    <div style={{ ...styles.folioSummaryRow, marginTop: '10px' }}>
                      <div>
                        <span style={styles.folioSumLabel}>Total Bill</span>
                        <span style={styles.folioSumVal}>
                          ₹{parseFloat(selectedReservation.booking_total).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span style={styles.folioSumLabel}>Paid so far</span>
                        <span style={{ ...styles.folioSumVal, color: '#15803D' }}>
                          ₹{parseFloat(selectedReservation.total_paid).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span style={styles.folioSumLabel}>Outstanding Due</span>
                        <span style={{ ...styles.folioSumVal, color: '#B91C1C' }}>
                          ₹{parseFloat(selectedReservation.outstanding_balance).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Amount Field with Quick Pay Full Balance */}
                <div style={styles.formGroup}>
                  <div style={styles.labelWithAction}>
                    <label style={styles.label}>Payment Amount (₹) *</label>
                    {selectedReservation && (
                      <button
                        type="button"
                        style={styles.quickFillBtn}
                        onClick={handlePayFullBalance}
                      >
                        Pay Full Balance (₹{parseFloat(selectedReservation.outstanding_balance).toLocaleString('en-IN')})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="Enter amount to collect..."
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    style={styles.input}
                  />
                  {formErrors.amount && <span style={styles.errorText}>{formErrors.amount}</span>}
                </div>

                {/* Payment Method Selector */}
                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Payment Channel / Method *</label>
                    <select
                      value={formData.paymentMethod}
                      onChange={(e) =>
                        setFormData({ ...formData, paymentMethod: e.target.value })
                      }
                      style={styles.select}
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI / QR Payment</option>
                      <option value="credit_card">Credit Card</option>
                      <option value="debit_card">Debit Card</option>
                      <option value="bank_transfer">Bank Transfer (NEFT/RTGS)</option>
                    </select>
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Transaction / UTR / Auth Ref</label>
                    <input
                      type="text"
                      placeholder="e.g. UPI-12345678 / AUTH-99"
                      value={formData.transactionId}
                      onChange={(e) =>
                        setFormData({ ...formData, transactionId: e.target.value })
                      }
                      style={styles.input}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Payment Notes / Remarks</label>
                  <textarea
                    rows={2}
                    placeholder="Front desk deposit, settlement remark..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    style={styles.textarea}
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.cancelBtn}
                  onClick={() => setIsRecordModalOpen(false)}
                  disabled={recordSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={styles.submitBtn}
                  disabled={recordSubmitting}
                >
                  <Check size={16} color="#FAF7F2" />
                  <span>
                    {recordSubmitting ? 'Recording Payment...' : 'Confirm & Save Payment'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: PRINTABLE OFFICIAL PAYMENT RECEIPT */}
      {/* ==================================================================== */}
      {receiptData && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalBox, maxWidth: '680px' }}>
            <div style={styles.modalHeader} className="no-print">
              <div style={styles.modalTitleGroup}>
                <div style={styles.modalIconWrap}>
                  <Receipt size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Guest Payment Receipt</h3>
                  <span style={styles.modalSubheading}>
                    Receipt #{receiptData.id} • Official Tax Invoice/Voucher
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button style={styles.printBtn} onClick={handlePrint}>
                  <Printer size={16} color="#FAF7F2" />
                  <span>Print Receipt / PDF</span>
                </button>
                <button
                  style={styles.modalCloseBtn}
                  onClick={() => setReceiptData(null)}
                >
                  <X size={18} color="#6E5860" />
                </button>
              </div>
            </div>

            {/* Printable Receipt Card Body */}
            <div
              id="printable-receipt-card"
              ref={printAreaRef}
              style={styles.receiptContainer}
            >
              {/* Hotel Header */}
              <div style={styles.receiptHeader}>
                <div style={styles.receiptBrandRow}>
                  <HotelLogo size={42} showText={true} variant="onLight" />
                  <div style={styles.receiptMetaRight}>
                    <div style={styles.receiptNumberBadge}>RECEIPT #{receiptData.id}</div>
                    <span style={styles.receiptDate}>
                      Date: {new Date(receiptData.payment_date).toLocaleString()}
                    </span>
                  </div>
                </div>
                <div style={styles.hotelAddressBlock}>
                  <span>GITA DEVI HOTEL — Luxury Palace, Suites & Conventions</span>
                  <span>Station Road, Civil Lines • Contact: +91 98765 43210</span>
                </div>
              </div>

              <div style={styles.receiptDivider} />

              {/* Guest & Reservation Details */}
              <div style={styles.receiptGrid}>
                <div>
                  <span style={styles.rcptSecHeading}>BILLED TO:</span>
                  <span style={styles.rcptValBold}>
                    {receiptData.first_name} {receiptData.last_name}
                  </span>
                  <span style={styles.rcptSubText}>Phone: {receiptData.phone}</span>
                  {receiptData.email && (
                    <span style={styles.rcptSubText}>Email: {receiptData.email}</span>
                  )}
                  {receiptData.id_number && (
                    <span style={styles.rcptSubText}>
                      ID: {receiptData.id_type} - {receiptData.id_number}
                    </span>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={styles.rcptSecHeading}>BOOKING DETAILS:</span>
                  <span style={styles.rcptValBold}>
                    Room #{receiptData.room_number} ({receiptData.room_type})
                  </span>
                  <span style={styles.rcptSubText}>Reservation #{receiptData.reservation_id}</span>
                  <span style={styles.rcptSubText}>
                    Stay:{' '}
                    {new Date(receiptData.check_in_date).toLocaleDateString()} —{' '}
                    {new Date(receiptData.check_out_date).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div style={styles.receiptDivider} />

              {/* Payment Breakdown Table */}
              <div style={styles.rcptTableBox}>
                <table style={styles.rcptTable}>
                  <thead>
                    <tr style={styles.rcptThRow}>
                      <th style={styles.rcptTh}>Particulars / Description</th>
                      <th style={styles.rcptTh}>Payment Channel</th>
                      <th style={styles.rcptTh}>Reference ID</th>
                      <th style={{ ...styles.rcptTh, textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={styles.rcptTd}>Room Accommodation Payment</td>
                      <td style={styles.rcptTd}>
                        {receiptData.payment_method?.toUpperCase()}
                      </td>
                      <td style={styles.rcptTd}>
                        {receiptData.transaction_id || 'Front-Desk Counter'}
                      </td>
                      <td style={{ ...styles.rcptTd, textAlign: 'right', fontWeight: '700' }}>
                        ₹{parseFloat(receiptData.amount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Summary Balances */}
              <div style={styles.rcptSummaryBox}>
                <div style={styles.rcptSummaryRow}>
                  <span>Total Booking Charges:</span>
                  <span>
                    ₹{parseFloat(receiptData.booking_total || 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div style={styles.rcptSummaryRow}>
                  <span>Cumulative Paid To Date:</span>
                  <span style={{ color: '#15803D', fontWeight: '700' }}>
                    ₹{parseFloat(receiptData.total_paid_so_far || receiptData.amount).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div style={styles.rcptSummaryRow}>
                  <span>Remaining Folio Balance:</span>
                  <span style={{ fontWeight: '700' }}>
                    ₹{Math.max(
                      0,
                      parseFloat(receiptData.booking_total || 0) -
                        parseFloat(receiptData.total_paid_so_far || receiptData.amount)
                    ).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Verification Stamp & Signature */}
              <div style={styles.rcptFooterRow}>
                <div style={styles.rcptSealBadge}>
                  <ShieldCheck size={20} color="#6B0F2A" />
                  <div>
                    <span style={styles.sealTitle}>PAYMENT RECEIVED & VERIFIED</span>
                    <span style={styles.sealSub}>
                      Status: {receiptData.payment_status?.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div style={styles.signatureBlock}>
                  <div style={styles.sigLine} />
                  <span style={styles.sigText}>Authorized Front-Desk Cashier</span>
                  <span style={styles.sigSub}>
                    Recorded by: {receiptData.recorded_by_name || 'System Admin'}
                  </span>
                </div>
              </div>

              <div style={styles.rcptNotice}>
                Thank you for choosing GITA DEVI HOTEL. This is an official computer-generated receipt.
              </div>
            </div>

            <div style={styles.modalFooter} className="no-print">
              <button
                type="button"
                style={styles.cancelBtn}
                onClick={() => setReceiptData(null)}
              >
                Close Receipt
              </button>
              <button type="button" style={styles.printBtn} onClick={handlePrint}>
                <Printer size={16} color="#FAF7F2" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: CONTROLLED REFUND CONFIRMATION */}
      {/* ==================================================================== */}
      {refundTargetPayment && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={{ ...styles.modalIconWrap, backgroundColor: '#B91C1C' }}>
                  <RotateCcw size={20} color="#FFFFFF" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Process Payment Refund</h3>
                  <span style={styles.modalSubheading}>
                    Authorized reversal of Payment #{refundTargetPayment.id}
                  </span>
                </div>
              </div>
              <button
                style={styles.modalCloseBtn}
                onClick={() => setRefundTargetPayment(null)}
                disabled={refundSubmitting}
              >
                <X size={18} color="#6E5860" />
              </button>
            </div>

            <form onSubmit={handleProcessRefund}>
              <div style={styles.modalBody}>
                <div style={styles.refundWarningBox}>
                  <AlertCircle size={20} color="#B91C1C" style={{ flexShrink: 0 }} />
                  <div>
                    <span style={styles.refundWarnTitle}>Confirm Refund Reversal</span>
                    <p style={styles.refundWarnDesc}>
                      You are about to refund Payment #{refundTargetPayment.id} for{' '}
                      <strong>
                        ₹{parseFloat(refundTargetPayment.amount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </strong>{' '}
                      received from {refundTargetPayment.first_name} {refundTargetPayment.last_name} (Room #{refundTargetPayment.room_number}).
                      This action will update the payment status to <em>'refunded'</em> and restore the reservation's outstanding balance.
                    </p>
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Refund Reason / Authority *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Booking cancellation, accidental duplicate charge..."
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    style={styles.input}
                  />
                </div>
              </div>

              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.cancelBtn}
                  onClick={() => setRefundTargetPayment(null)}
                  disabled={refundSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ ...styles.submitBtn, background: 'none', backgroundColor: '#B91C1C' }}
                  disabled={refundSubmitting}
                >
                  <RotateCcw size={16} color="#FFFFFF" />
                  <span>{refundSubmitting ? 'Processing Refund...' : 'Authorize Refund'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// GITA DEVI HOTEL Royal Burgundy & Off-White Styling
const styles = {
  container: {
    padding: '24px',
    backgroundColor: '#FAF7F2',
    minHeight: '100vh',
    color: '#231419',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  toast: {
    position: 'fixed',
    top: '24px',
    right: '24px',
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px 20px',
    borderRadius: '8px',
    border: '1px solid',
    boxShadow: '0 10px 25px rgba(74, 9, 27, 0.25)',
  },
  toastText: {
    fontSize: '14px',
    fontWeight: '500',
    color: '#ffffff',
  },
  toastClose: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '2px',
    display: 'flex',
  },
  headerCard: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '28px 32px',
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 55%, #4A091B 100%)',
    borderRadius: '16px',
    border: '1px solid rgba(243, 229, 208, 0.3)',
    marginBottom: '24px',
    flexWrap: 'wrap',
    gap: '20px',
    boxShadow: '0 16px 32px rgba(74, 9, 27, 0.28)',
  },
  headerLeft: {
    flex: '1',
    minWidth: '280px',
  },
  headerBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 14px',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: '20px',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    fontSize: '12px',
    fontWeight: '700',
    color: '#F3E5D0',
    letterSpacing: '0.05em',
    marginBottom: '12px',
  },
  headerTitle: {
    fontSize: '28px',
    fontWeight: '800',
    color: '#FAF7F2',
    margin: '0 0 8px 0',
    letterSpacing: '-0.02em',
  },
  headerSubtitle: {
    fontSize: '14px',
    color: '#F3E5D0',
    margin: 0,
    lineHeight: '1.5',
    maxWidth: '720px',
  },
  headerRight: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  recordBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 22px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    border: 'none',
    borderRadius: '10px',
    color: '#6B0F2A',
    fontSize: '14px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 6px 14px rgba(42, 4, 15, 0.25)',
    transition: 'all 0.2s ease',
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 18px',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    borderRadius: '10px',
    color: '#FAF7F2',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '20px',
    marginBottom: '20px',
  },
  channelStrip: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    backgroundColor: '#FFFFFF',
    padding: '14px 24px',
    borderRadius: '12px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)',
    marginBottom: '24px',
  },
  channelItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
  },
  channelLabel: {
    color: '#6E5860',
    fontWeight: '600',
  },
  channelValue: {
    color: '#231419',
    fontWeight: '800',
  },
  channelDivider: {
    width: '1px',
    height: '18px',
    backgroundColor: 'rgba(107, 15, 42, 0.16)',
  },
  filterBarCard: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    backgroundColor: '#FFFFFF',
    padding: '16px 20px',
    borderRadius: '14px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)',
    marginBottom: '24px',
  },
  searchWrapper: {
    position: 'relative',
    flex: '1',
    minWidth: '280px',
  },
  searchIcon: {
    position: 'absolute',
    left: '12px',
    top: '50%',
    transform: 'translateY(-50%)',
    pointerEvents: 'none',
  },
  searchInput: {
    width: '100%',
    padding: '10px 36px 10px 38px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
  },
  clearSearchBtn: {
    position: 'absolute',
    right: '10px',
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
    display: 'flex',
  },
  filtersGroup: {
    display: 'flex',
    gap: '12px',
    flexWrap: 'wrap',
  },
  filterSelect: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    fontWeight: '600',
    outline: 'none',
    cursor: 'pointer',
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '16px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    overflow: 'hidden',
    boxShadow: '0 6px 24px rgba(74, 9, 27, 0.06)',
  },
  tableHeaderSection: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    backgroundColor: '#FAF7F2',
  },
  tableHeading: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  tableTitleText: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#231419',
    margin: 0,
  },
  tableSubtitleText: {
    fontSize: '13px',
    color: '#6E5860',
  },
  loadingBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '60px 20px',
    gap: '14px',
  },
  loadingText: {
    fontSize: '14px',
    color: '#4A353D',
  },
  emptyBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '80px 20px',
    gap: '12px',
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: '8px 0 4px 0',
  },
  emptyDesc: {
    fontSize: '14px',
    color: '#6E5860',
    maxWidth: '480px',
    margin: 0,
    lineHeight: '1.5',
  },
  tableWrapper: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  thRow: {
    backgroundColor: '#FAF7F2',
  },
  th: {
    padding: '14px 20px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    borderBottom: '1px solid rgba(107, 15, 42, 0.18)',
  },
  tr: {
    borderBottom: '1px solid rgba(107, 15, 42, 0.08)',
    transition: 'background-color 0.15s ease',
  },
  td: {
    padding: '16px 20px',
    fontSize: '13px',
    color: '#3D2830',
    verticalAlign: 'middle',
  },
  payIdPill: {
    display: 'inline-block',
    padding: '4px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '4px',
    color: '#6B0F2A',
    fontWeight: '700',
    fontSize: '12px',
  },
  guestCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  guestName: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#231419',
  },
  roomSub: {
    fontSize: '12px',
    color: '#6E5860',
  },
  dateCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  dateVal: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#231419',
  },
  timeVal: {
    fontSize: '11px',
    color: '#6E5860',
  },
  methodBadgeCash: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 8px',
    backgroundColor: 'rgba(21, 128, 61, 0.1)',
    color: '#15803D',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '600',
  },
  methodBadgeUpi: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 8px',
    backgroundColor: 'rgba(29, 78, 216, 0.1)',
    color: '#1D4ED8',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '600',
  },
  methodBadgeCard: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    color: '#6B0F2A',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '600',
  },
  methodBadgeBank: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 8px',
    backgroundColor: 'rgba(109, 40, 217, 0.1)',
    color: '#6D28D9',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '600',
  },
  txIdText: {
    fontSize: '12px',
    color: '#6E5860',
    maxWidth: '180px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    display: 'block',
  },
  amountText: {
    fontSize: '14px',
    fontWeight: '800',
  },
  completedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 8px',
    backgroundColor: 'rgba(21, 128, 61, 0.1)',
    borderRadius: '4px',
    color: '#15803D',
    fontSize: '12px',
    fontWeight: '600',
  },
  refundedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 8px',
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
    borderRadius: '4px',
    color: '#B91C1C',
    fontSize: '12px',
    fontWeight: '600',
  },
  pendingBadge: {
    display: 'inline-block',
    padding: '4px 8px',
    backgroundColor: 'rgba(180, 83, 9, 0.1)',
    borderRadius: '4px',
    color: '#B45309',
    fontSize: '12px',
    fontWeight: '600',
  },
  actionBtnsGroup: {
    display: 'flex',
    gap: '8px',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  receiptActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    borderRadius: '6px',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  refundActionBtn: {
    padding: '6px',
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
    border: '1px solid rgba(185, 28, 28, 0.25)',
    borderRadius: '6px',
    color: '#B91C1C',
    cursor: 'pointer',
    display: 'flex',
  },
  // Modal Styles
  modalBackdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.55)',
    backdropFilter: 'blur(6px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '20px',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: '16px',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    width: '100%',
    maxWidth: '600px',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 25px 50px rgba(74, 9, 27, 0.22)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    backgroundColor: '#FAF7F2',
  },
  modalTitleGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  modalIconWrap: {
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    backgroundColor: '#6B0F2A',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeading: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: '0 0 2px 0',
  },
  modalSubheading: {
    fontSize: '12px',
    color: '#6E5860',
  },
  modalCloseBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '4px',
    display: 'flex',
  },
  modalBody: {
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  label: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#3D2830',
  },
  labelWithAction: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickFillBtn: {
    background: 'none',
    border: 'none',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: 0,
  },
  input: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
  },
  select: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
  },
  textarea: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
    resize: 'vertical',
  },
  formRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '16px',
  },
  errorText: {
    fontSize: '12px',
    color: '#B91C1C',
  },
  noPendingBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px',
    backgroundColor: 'rgba(180, 83, 9, 0.08)',
    border: '1px solid rgba(180, 83, 9, 0.25)',
    borderRadius: '8px',
    color: '#B45309',
    fontSize: '13px',
  },
  folioSummaryCard: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '10px',
    padding: '14px',
  },
  folioSummaryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '14px',
    flexWrap: 'wrap',
  },
  folioSumLabel: {
    fontSize: '11px',
    color: '#6E5860',
    display: 'block',
    marginBottom: '2px',
  },
  folioSumVal: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#231419',
  },
  modalFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    padding: '18px 24px',
    borderTop: '1px solid rgba(107, 15, 42, 0.14)',
    backgroundColor: '#FAF7F2',
  },
  cancelBtn: {
    padding: '10px 18px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#3D2830',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  submitBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 22px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    border: 'none',
    borderRadius: '8px',
    color: '#FAF7F2',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  printBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    border: 'none',
    borderRadius: '6px',
    color: '#FAF7F2',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  // Printable Receipt Styles
  receiptContainer: {
    backgroundColor: '#ffffff',
    color: '#0f172a',
    padding: '32px',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  receiptHeader: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  receiptBrandRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptMetaRight: {
    textAlign: 'right',
  },
  receiptNumberBadge: {
    fontSize: '16px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.05em',
  },
  receiptDate: {
    fontSize: '12px',
    color: '#64748b',
    display: 'block',
    marginTop: '2px',
  },
  hotelAddressBlock: {
    display: 'flex',
    flexDirection: 'column',
    fontSize: '12px',
    color: '#475569',
    marginTop: '4px',
  },
  receiptDivider: {
    height: '1px',
    backgroundColor: '#e2e8f0',
    margin: '20px 0',
  },
  receiptGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '20px',
  },
  rcptSecHeading: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: '0.05em',
    display: 'block',
    marginBottom: '6px',
  },
  rcptValBold: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#0f172a',
    display: 'block',
  },
  rcptSubText: {
    fontSize: '12px',
    color: '#475569',
    display: 'block',
    marginTop: '2px',
  },
  rcptTableBox: {
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    overflow: 'hidden',
    marginTop: '8px',
  },
  rcptTable: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  rcptThRow: {
    backgroundColor: '#f8fafc',
  },
  rcptTh: {
    padding: '10px 14px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    borderBottom: '1px solid #e2e8f0',
  },
  rcptTd: {
    padding: '12px 14px',
    fontSize: '13px',
    color: '#1e293b',
    borderBottom: '1px solid #f1f5f9',
  },
  rcptSummaryBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    alignItems: 'flex-end',
    marginTop: '16px',
  },
  rcptSummaryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    width: '260px',
    fontSize: '13px',
    color: '#334155',
  },
  rcptFooterRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: '32px',
    paddingTop: '20px',
    borderTop: '1px dashed #cbd5e1',
  },
  rcptSealBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '8px 14px',
    border: '2px solid #6B0F2A',
    borderRadius: '8px',
    backgroundColor: '#FAF7F2',
  },
  sealTitle: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#6B0F2A',
    display: 'block',
    letterSpacing: '0.04em',
  },
  sealSub: {
    fontSize: '10px',
    color: '#831434',
    display: 'block',
  },
  signatureBlock: {
    textAlign: 'center',
    width: '200px',
  },
  sigLine: {
    height: '1px',
    backgroundColor: '#0f172a',
    marginBottom: '6px',
  },
  sigText: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#0f172a',
    display: 'block',
  },
  sigSub: {
    fontSize: '10px',
    color: '#64748b',
    display: 'block',
  },
  rcptNotice: {
    textAlign: 'center',
    fontSize: '11px',
    color: '#94a3b8',
    marginTop: '28px',
  },
  // Refund Warning Card
  refundWarningBox: {
    display: 'flex',
    gap: '14px',
    padding: '16px',
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
    border: '1px solid rgba(185, 28, 28, 0.25)',
    borderRadius: '10px',
  },
  refundWarnTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#B91C1C',
    display: 'block',
    marginBottom: '4px',
  },
  refundWarnDesc: {
    fontSize: '13px',
    color: '#3D2830',
    lineHeight: '1.5',
    margin: 0,
  },
}
