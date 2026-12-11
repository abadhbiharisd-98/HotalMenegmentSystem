import { useState, useEffect, useRef } from 'react'
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Printer,
  Search,
  RefreshCw,
  X,
  Eye,
  AlertCircle,
  FileText,
  Sliders,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  CreditCard,
  User,
  FileSpreadsheet,
  Download,
} from 'lucide-react'
import { payrollAPI, staffAPI } from '../services/api'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

export default function Payroll() {
  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [activeTab, setActiveTab] = useState('preview') // 'preview' | 'directory' | 'profile'

  // Dashboard Stats
  const [stats, setStats] = useState({
    totalMonthlyPayroll: 0,
    totalPaidSalary: 0,
    pendingSalary: 0,
    totalActiveStaff: 0,
    processedEmployees: 0,
    countDraft: 0,
    countApproved: 0,
    countPaid: 0,
    countPartiallyPaid: 0,
  })

  // Preview Tab State
  const [previewList, setPreviewList] = useState([])
  const [previewLoading, setPreviewLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [batchApproving, setBatchApproving] = useState(false)

  // Directory Tab State
  const [directoryRecords, setDirectoryRecords] = useState([])
  const [directoryTotal, setDirectoryTotal] = useState(0)
  const [directoryLoading, setDirectoryLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Profile Tab State
  const [staffList, setStaffList] = useState([])
  const [selectedStaffId, setSelectedStaffId] = useState('')
  const [staffHistoryData, setStaffHistoryData] = useState(null)
  const [historyLoading, setHistoryLoading] = useState(false)

  // Toast / Alerts
  const [toast, setToast] = useState(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Modals
  const [isPayModalOpen, setIsPayModalOpen] = useState(false)
  const [payingRecord, setPayingRecord] = useState(null)
  const [payFormData, setPayFormData] = useState({
    amount: '',
    paymentMethod: 'bank_transfer',
    transactionReference: '',
    remarks: '',
  })
  const [paySubmitting, setPaySubmitting] = useState(false)

  const [isAdjModalOpen, setIsAdjModalOpen] = useState(false)
  const [adjRecord, setAdjRecord] = useState(null)
  const [adjFormData, setAdjFormData] = useState({
    adjustmentType: 'addition',
    amount: '',
    reason: '',
  })
  const [adjSubmitting, setAdjSubmitting] = useState(false)

  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false)
  const [slipData, setSlipData] = useState(null)
  const [slipLoading, setSlipLoading] = useState(false)

  const printAreaRef = useRef(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4500)
  }

  // Load staff list for profile tab
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const res = await staffAPI.getStaff({ limit: 100 })
        if (res.data?.data?.staff) {
          setStaffList(res.data.data.staff)
          setSelectedStaffId((prev) => prev || (res.data.data.staff[0]?.id || ''))
        }
      } catch (err) {
        console.error('Failed to load staff list:', err)
      }
    }
    fetchStaff()
  }, [])

  // Load stats
  useEffect(() => {
    let isMounted = true
    const loadStats = async () => {
      try {
        const res = await payrollAPI.getStats({ month: selectedMonth, year: selectedYear })
        if (isMounted && res.data?.data) {
          setStats(res.data.data)
        }
      } catch (err) {
        console.error('Failed to load payroll stats:', err)
      }
    }
    loadStats()
    return () => { isMounted = false }
  }, [selectedMonth, selectedYear, refreshTrigger])

  // Load preview calculation
  useEffect(() => {
    if (activeTab !== 'preview') return
    let isMounted = true

    const loadPreview = async () => {
      try {
        setPreviewLoading(true)
        const res = await payrollAPI.getPreview({
          month: selectedMonth,
          year: selectedYear,
          department: deptFilter,
        })
        if (isMounted && res.data?.data?.previews) {
          setPreviewList(res.data.data.previews)
        }
      } catch (err) {
        console.error('Failed to load payroll preview:', err)
        if (isMounted) showToast('Failed to load attendance calculation preview.', 'error')
      } finally {
        if (isMounted) setPreviewLoading(false)
      }
    }

    loadPreview()
    return () => { isMounted = false }
  }, [activeTab, selectedMonth, selectedYear, deptFilter, refreshTrigger])

  // Load directory records
  useEffect(() => {
    if (activeTab !== 'directory') return
    let isMounted = true

    const loadDirectory = async () => {
      try {
        setDirectoryLoading(true)
        const res = await payrollAPI.getDirectory({
          month: selectedMonth,
          year: selectedYear,
          department: deptFilter,
          status: statusFilter,
          search: searchQuery,
          page: currentPage,
          limit: pageSize,
        })
        if (isMounted && res.data?.data) {
          setDirectoryRecords(res.data.data.records || [])
          setDirectoryTotal(res.data.data.totalCount || 0)
        }
      } catch (err) {
        console.error('Failed to load payroll directory:', err)
      } finally {
        if (isMounted) setDirectoryLoading(false)
      }
    }

    loadDirectory()
    return () => { isMounted = false }
  }, [activeTab, selectedMonth, selectedYear, deptFilter, statusFilter, searchQuery, currentPage, refreshTrigger])

  // Load staff profile history
  useEffect(() => {
    if (activeTab !== 'profile' || !selectedStaffId) return
    let isMounted = true

    const loadHistory = async () => {
      try {
        setHistoryLoading(true)
        const res = await payrollAPI.getStaffHistory(selectedStaffId)
        if (isMounted && res.data?.data) {
          setStaffHistoryData(res.data.data)
        }
      } catch (err) {
        console.error('Failed to load staff salary history:', err)
      } finally {
        if (isMounted) setHistoryLoading(false)
      }
    }

    loadHistory()
    return () => { isMounted = false }
  }, [activeTab, selectedStaffId, refreshTrigger])

  // Generate Payroll for all active employees
  const handleGeneratePayroll = async () => {
    if (previewList.length === 0) {
      showToast('No active employees found to generate payroll.', 'error')
      return
    }

    try {
      setGenerating(true)
      const recordsToGenerate = previewList.map((p) => ({
        staffId: p.staffId,
        basicSalary: p.basicSalary,
        presentDays: p.presentDays,
        absentDays: p.absentDays,
        halfDays: p.halfDays,
        paidLeaveDays: p.paidLeaveDays,
        unpaidLeaveDays: p.unpaidLeaveDays,
        payableDays: p.payableDays,
        overtimeHours: p.overtimeHours,
        overtimePay: p.overtimePay,
        absenceDeduction: p.absenceDeduction,
      }))

      const res = await payrollAPI.generatePayroll({
        month: selectedMonth,
        year: selectedYear,
        records: recordsToGenerate,
      })

      showToast(`Successfully generated ${res.data?.data?.length || 0} payroll record(s).`)
      setRefreshTrigger((prev) => prev + 1)
      setActiveTab('directory')
    } catch (err) {
      console.error('Generate payroll error:', err)
      const msg = err.response?.data?.message || err.message || 'Failed to generate payroll.'
      showToast(msg, 'error')
    } finally {
      setGenerating(false)
    }
  }

  // Batch approve all drafts
  const handleBatchApprove = async () => {
    try {
      setBatchApproving(true)
      const res = await payrollAPI.batchApprovePayroll({
        month: selectedMonth,
        year: selectedYear,
      })
      const count = res.data?.data?.length || 0
      showToast(`Approved ${count} draft payroll record(s) for ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}.`)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Batch approve error:', err)
      showToast(err.response?.data?.message || 'Failed to approve drafts.', 'error')
    } finally {
      setBatchApproving(false)
    }
  }

  // Single Approve
  const handleSingleApprove = async (payrollId) => {
    try {
      await payrollAPI.approvePayroll(payrollId)
      showToast('Payroll record approved and ready for payment disbursement.')
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Approve error:', err)
      showToast(err.response?.data?.message || 'Failed to approve payroll.', 'error')
    }
  }

  // Open Payment Modal
  const openPaymentModal = (record) => {
    setPayingRecord(record)
    setPayFormData({
      amount: record.remaining_balance || record.net_salary || '',
      paymentMethod: 'bank_transfer',
      transactionReference: '',
      remarks: '',
    })
    setIsPayModalOpen(true)
  }

  // Submit Payment
  const handlePaymentSubmit = async (e) => {
    e.preventDefault()
    if (!payingRecord) return

    const payAmount = parseFloat(payFormData.amount)
    if (isNaN(payAmount) || payAmount <= 0) {
      showToast('Payment amount must be greater than zero.', 'error')
      return
    }

    if (payAmount > parseFloat(payingRecord.remaining_balance)) {
      showToast(`Amount exceeds remaining balance of ₹${payingRecord.remaining_balance}`, 'error')
      return
    }

    try {
      setPaySubmitting(true)
      await payrollAPI.recordPayment(payingRecord.id, {
        amount: payAmount,
        paymentMethod: payFormData.paymentMethod,
        transactionReference: payFormData.transactionReference,
        remarks: payFormData.remarks,
      })
      showToast(`Salary payment of ₹${payAmount.toLocaleString('en-IN')} recorded successfully.`)
      setIsPayModalOpen(false)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Payment error:', err)
      showToast(err.response?.data?.message || 'Failed to record payment.', 'error')
    } finally {
      setPaySubmitting(false)
    }
  }

  // Open Adjustment Modal
  const openAdjustmentModal = (record) => {
    setAdjRecord(record)
    setAdjFormData({
      adjustmentType: 'addition',
      amount: '',
      reason: '',
    })
    setIsAdjModalOpen(true)
  }

  // Submit Adjustment
  const handleAdjustmentSubmit = async (e) => {
    e.preventDefault()
    if (!adjRecord) return

    const adjAmount = parseFloat(adjFormData.amount)
    if (isNaN(adjAmount) || adjAmount <= 0) {
      showToast('Adjustment amount must be greater than zero.', 'error')
      return
    }
    if (!adjFormData.reason.trim()) {
      showToast('Reason is required for audit adjustment.', 'error')
      return
    }

    try {
      setAdjSubmitting(true)
      await payrollAPI.addAdjustment(adjRecord.id, {
        adjustmentType: adjFormData.adjustmentType,
        amount: adjAmount,
        reason: adjFormData.reason.trim(),
      })
      showToast(`Adjustment of ₹${adjAmount} successfully applied to payroll.`)
      setIsAdjModalOpen(false)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Adjustment error:', err)
      showToast(err.response?.data?.message || 'Failed to record adjustment.', 'error')
    } finally {
      setAdjSubmitting(false)
    }
  }

  // View Salary Slip
  const viewSalarySlip = async (payrollId) => {
    try {
      setSlipLoading(true)
      setIsSlipModalOpen(true)
      const res = await payrollAPI.getSalarySlip(payrollId)
      if (res.data?.data) {
        setSlipData(res.data.data)
      }
    } catch (err) {
      console.error('Failed to load salary slip:', err)
      showToast('Failed to load salary slip details.', 'error')
    } finally {
      setSlipLoading(false)
    }
  }

  // Delete Draft Payroll
  const handleDeleteDraft = async (payrollId) => {
    if (!window.confirm('Are you sure you want to delete this draft payroll record?')) return
    try {
      await payrollAPI.deletePayroll(payrollId)
      showToast('Draft payroll record removed.')
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Delete error:', err)
      showToast(err.response?.data?.message || 'Cannot delete finalized record.', 'error')
    }
  }

  // Browser Print trigger
  const handlePrintSlip = () => {
    window.print()
  }

  // Render Status Badge
  const renderStatusBadge = (status, paymentStatus) => {
    if (paymentStatus === 'paid' || status === 'paid') {
      return (
        <span style={{ ...styles.badge, backgroundColor: 'rgba(74, 222, 128, 0.15)', color: '#4ade80', borderColor: 'rgba(74, 222, 128, 0.3)' }}>
          <CheckCircle2 size={12} style={{ marginRight: '4px' }} /> Paid
        </span>
      )
    }
    if (paymentStatus === 'partially_paid' || status === 'partially_paid') {
      return (
        <span style={{ ...styles.badge, backgroundColor: 'rgba(251, 191, 36, 0.15)', color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.3)' }}>
          <Clock size={12} style={{ marginRight: '4px' }} /> Partially Paid
        </span>
      )
    }
    if (status === 'approved') {
      return (
        <span style={{ ...styles.badge, backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.3)' }}>
          <ShieldCheck size={12} style={{ marginRight: '4px' }} /> Approved (Unpaid)
        </span>
      )
    }
    return (
      <span style={{ ...styles.badge, backgroundColor: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', borderColor: 'rgba(148, 163, 184, 0.3)' }}>
        Draft
      </span>
    )
  }

  return (
    <div style={styles.container}>
      {/* Toast */}
      {toast && (
        <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#ef4444' : '#4ade80' }}>
          {toast.type === 'error' ? <AlertCircle size={18} color="#ef4444" /> : <CheckCircle2 size={18} color="#4ade80" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div style={styles.header}>
        <div>
          <div style={styles.headerSubtitle}>
            <span>HUMAN RESOURCES & COMPENSATION</span>
            <span style={{ color: '#d4af37' }}>•</span>
            <span style={{ color: '#fef08a' }}>GITA DEVI HOTEL</span>
          </div>
          <h1 style={styles.headerTitle}>Staff Payroll & Salary Management</h1>
        </div>

        {/* Month & Year Selectors */}
        <div style={styles.headerActions}>
          <div style={styles.selectorGroup}>
            <Calendar size={16} color="#d4af37" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              style={styles.select}
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={idx + 1} value={idx + 1}>{name}</option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              style={styles.select}
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <button
            onClick={() => {
              const rows = directoryRecords.length > 0 ? directoryRecords : previewList
              exportTableToExcel({
                sheetName: 'Payroll',
                columns: [
                  { header: 'Employee', accessor: (r) => r.staff_name || r.full_name },
                  { header: 'Dept', accessor: (r) => r.department || '-' },
                  { header: 'Payable Days', key: 'payable_days' },
                  { header: 'Basic', accessor: (r) => Number(r.basic_salary || 0) },
                  { header: 'Gross', accessor: (r) => Number(r.gross_salary || 0) },
                  { header: 'Deductions', accessor: (r) => Number(r.total_deductions || 0) },
                  { header: 'Net Salary', accessor: (r) => Number(r.net_salary || 0) },
                  { header: 'Status', accessor: (r) => String(r.status || 'preview').toUpperCase() },
                ],
                rows,
                filename: `GitaDevi-Payroll-${MONTH_NAMES[selectedMonth - 1]}-${selectedYear}.xlsx`,
              })
            }}
            style={styles.refreshBtn}
            title="Export Payroll Excel (.xlsx)"
          >
            <FileSpreadsheet size={16} color="#4ade80" />
          </button>

          <button
            onClick={() => {
              const rows = directoryRecords.length > 0 ? directoryRecords : previewList
              exportToPDF({
                title: `STAFF PAYROLL SHEET - ${MONTH_NAMES[selectedMonth - 1].toUpperCase()} ${selectedYear}`,
                columns: [
                  { header: 'Employee', accessor: (r) => r.staff_name || r.full_name },
                  { header: 'Dept', accessor: (r) => r.department || '-' },
                  { header: 'Payable Days', key: 'payable_days' },
                  { header: 'Gross', accessor: (r) => `₹${Number(r.gross_salary || 0).toFixed(2)}` },
                  { header: 'Deductions', accessor: (r) => `₹${Number(r.total_deductions || 0).toFixed(2)}` },
                  { header: 'Net Salary', accessor: (r) => `₹${Number(r.net_salary || 0).toFixed(2)}` },
                  { header: 'Status', accessor: (r) => String(r.status || 'preview').toUpperCase() },
                ],
                rows,
                filename: `GitaDevi-Payroll-${MONTH_NAMES[selectedMonth - 1]}-${selectedYear}.pdf`,
              })
            }}
            style={styles.refreshBtn}
            title="Export Payroll PDF"
          >
            <Download size={16} color="#fde047" />
          </button>

          <button
            onClick={() => setRefreshTrigger((prev) => prev + 1)}
            style={styles.refreshBtn}
            title="Refresh Live Data"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div style={styles.kpiGrid}>
        <div style={styles.kpiCard}>
          <div style={styles.kpiLabel}>TOTAL PAYROLL ({MONTH_NAMES[selectedMonth - 1].toUpperCase()})</div>
          <div style={{ ...styles.kpiValue, color: '#fef08a' }}>
            ₹{stats.totalMonthlyPayroll.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div style={styles.kpiMeta}>Gross compensation liability</div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiLabel}>TOTAL SALARY DISBURSED</div>
          <div style={{ ...styles.kpiValue, color: '#4ade80' }}>
            ₹{stats.totalPaidSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div style={styles.kpiMeta}>{stats.countPaid} employee(s) fully settled</div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiLabel}>PENDING SALARY LIABILITY</div>
          <div style={{ ...styles.kpiValue, color: stats.pendingSalary > 0 ? '#fbbf24' : '#94a3b8' }}>
            ₹{stats.pendingSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div style={styles.kpiMeta}>{stats.countUnpaid + stats.countPartiallyPaid} pending disbursements</div>
        </div>

        <div style={styles.kpiCard}>
          <div style={styles.kpiLabel}>PROCESSED EMPLOYEES</div>
          <div style={{ ...styles.kpiValue, color: '#38bdf8' }}>
            {stats.processedEmployees} <span style={{ fontSize: '14px', color: '#94a3b8' }}>/ {stats.totalActiveStaff}</span>
          </div>
          <div style={styles.kpiMeta}>{stats.countDraft} drafts, {stats.countApproved} approved</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={styles.tabNav}>
        <button
          style={{ ...styles.tabBtn, ...(activeTab === 'preview' ? styles.tabBtnActive : {}) }}
          onClick={() => setActiveTab('preview')}
        >
          <Sliders size={16} />
          <span>Monthly Processing & Preview</span>
        </button>

        <button
          style={{ ...styles.tabBtn, ...(activeTab === 'directory' ? styles.tabBtnActive : {}) }}
          onClick={() => setActiveTab('directory')}
        >
          <FileText size={16} />
          <span>Payroll Records & Ledger</span>
        </button>

        <button
          style={{ ...styles.tabBtn, ...(activeTab === 'profile' ? styles.tabBtnActive : {}) }}
          onClick={() => setActiveTab('profile')}
        >
          <User size={16} />
          <span>Employee Salary Profile</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: MONTHLY PROCESSING & PREVIEW */}
      {/* ========================================================================= */}
      {activeTab === 'preview' && (
        <div style={styles.contentSection}>
          <div style={styles.sectionHeader}>
            <div>
              <h2 style={styles.sectionTitle}>
                Attendance-Integrated Salary Preview — {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
              </h2>
              <p style={styles.sectionSubtitle}>
                Calculations auto-derived from staff shifts, basic salaries, daily attendance records, and verified overtime hours.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                style={styles.batchApproveBtn}
                onClick={handleBatchApprove}
                disabled={batchApproving || stats.countDraft === 0}
              >
                <ShieldCheck size={16} />
                <span>{batchApproving ? 'Approving...' : `Approve All Drafts (${stats.countDraft})`}</span>
              </button>

              <button
                style={styles.generateBtn}
                onClick={handleGeneratePayroll}
                disabled={generating || previewLoading}
              >
                <Banknote size={16} />
                <span>{generating ? 'Processing Payroll...' : 'Generate Monthly Payroll'}</span>
              </button>
            </div>
          </div>

          {/* Department Filter Strip */}
          <div style={styles.filterStrip}>
            {['all', 'Front Desk', 'Housekeeping', 'Kitchen', 'Food & Beverage', 'Maintenance', 'Security', 'Management'].map((dept) => (
              <button
                key={dept}
                style={{
                  ...styles.deptPill,
                  ...(deptFilter === dept ? styles.deptPillActive : {}),
                }}
                onClick={() => setDeptFilter(dept)}
              >
                {dept === 'all' ? 'All Departments' : dept}
              </button>
            ))}
          </div>

          {/* Preview Table */}
          <div style={styles.tableCard}>
            {previewLoading ? (
              <div style={styles.loadingCell}>
                <RefreshCw size={24} color="#d4af37" className="animate-spin" />
                <p style={{ marginTop: '12px', color: '#94a3b8' }}>Calculating attendance and salary preview...</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Employee Details</th>
                      <th style={styles.th}>Basic Salary</th>
                      <th style={styles.th}>Attendance Metrics</th>
                      <th style={styles.th}>Payable Days</th>
                      <th style={styles.th}>Absence Deduction</th>
                      <th style={styles.th}>Overtime</th>
                      <th style={styles.th}>Calculated Net</th>
                      <th style={styles.th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewList.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={styles.emptyCell}>
                          No active employees found matching the selected filter.
                        </td>
                      </tr>
                    ) : (
                      previewList.map((item) => (
                        <tr key={item.staffId} style={styles.tr}>
                          <td style={styles.td}>
                            <div style={{ fontWeight: '600', color: '#ffffff' }}>{item.fullName}</div>
                            <div style={styles.subText}>
                              {item.employeeId} • {item.department} • <span style={{ color: '#d4af37' }}>{item.designation}</span>
                            </div>
                          </td>

                          <td style={styles.td}>
                            <strong style={{ color: '#fef08a' }}>₹{item.basicSalary.toLocaleString('en-IN')}</strong>
                            <div style={styles.subText}>₹{item.perDaySalary}/day</div>
                          </td>

                          <td style={styles.td}>
                            <div style={styles.attSummaryStrip}>
                              <span style={{ color: '#4ade80' }} title="Present Days">P: {item.presentDays}</span>
                              <span style={{ color: '#ef4444' }} title="Absent Days">A: {item.absentDays}</span>
                              <span style={{ color: '#fbbf24' }} title="Half Days">HD: {item.halfDays}</span>
                              <span style={{ color: '#38bdf8' }} title="Paid Leave">L: {item.paidLeaveDays}</span>
                            </div>
                          </td>

                          <td style={styles.td}>
                            <strong style={{ color: '#ffffff' }}>{item.payableDays}</strong>
                            <span style={{ color: '#94a3b8', fontSize: '11px' }}> / {item.totalMonthDays} d</span>
                          </td>

                          <td style={styles.td}>
                            {item.absenceDeduction > 0 ? (
                              <span style={{ color: '#ef4444', fontWeight: '600' }}>
                                -₹{item.absenceDeduction.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>₹0.00</span>
                            )}
                          </td>

                          <td style={styles.td}>
                            {item.overtimeHours > 0 ? (
                              <div>
                                <span style={{ color: '#4ade80', fontWeight: '600' }}>
                                  +₹{item.overtimePay.toLocaleString('en-IN')}
                                </span>
                                <div style={styles.subText}>{item.overtimeHours} hrs</div>
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>0 hrs</span>
                            )}
                          </td>

                          <td style={styles.td}>
                            <strong style={{ color: '#4ade80', fontSize: '15px' }}>
                              ₹{item.netSalary.toLocaleString('en-IN')}
                            </strong>
                          </td>

                          <td style={styles.td}>
                            {item.isProcessed ? (
                              renderStatusBadge(item.existingPayrollStatus, item.existingPaymentStatus)
                            ) : (
                              <span style={{ ...styles.badge, backgroundColor: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.2)' }}>
                                Unprocessed
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PAYROLL RECORDS & LEDGER */}
      {/* ========================================================================= */}
      {activeTab === 'directory' && (
        <div style={styles.contentSection}>
          <div style={styles.searchFilterRow}>
            {/* Search */}
            <div style={styles.searchBox}>
              <Search size={16} color="#94a3b8" />
              <input
                type="text"
                placeholder="Search by Employee, ID, or Payslip Number..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                style={styles.searchInput}
              />
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCurrentPage(1)
              }}
              style={styles.filterSelect}
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="approved">Approved (Unpaid)</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="paid">Paid in Full</option>
            </select>

            {/* Department Filter */}
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value)
                setCurrentPage(1)
              }}
              style={styles.filterSelect}
            >
              <option value="all">All Departments</option>
              <option value="Front Desk">Front Desk</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="Kitchen">Kitchen</option>
              <option value="Food & Beverage">Food & Beverage</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Security">Security</option>
              <option value="Management">Management</option>
            </select>
          </div>

          {/* Directory Table */}
          <div style={styles.tableCard}>
            {directoryLoading ? (
              <div style={styles.loadingCell}>
                <RefreshCw size={24} color="#d4af37" className="animate-spin" />
                <p style={{ marginTop: '12px', color: '#94a3b8' }}>Loading payroll records from PostgreSQL...</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Payslip #</th>
                      <th style={styles.th}>Employee</th>
                      <th style={styles.th}>Basic Salary</th>
                      <th style={styles.th}>Deductions</th>
                      <th style={styles.th}>Net Salary</th>
                      <th style={styles.th}>Paid / Balance</th>
                      <th style={styles.th}>Status</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {directoryRecords.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={styles.emptyCell}>
                          No payroll records found for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}. Switch to 'Monthly Processing' tab to generate records.
                        </td>
                      </tr>
                    ) : (
                      directoryRecords.map((r) => (
                        <tr key={r.id} style={styles.tr}>
                          <td style={styles.td}>
                            <button
                              onClick={() => viewSalarySlip(r.id)}
                              style={styles.slipLinkBtn}
                              title="Click to view printable salary slip"
                            >
                              <FileText size={13} color="#d4af37" />
                              <span>{r.payslip_number}</span>
                            </button>
                            <div style={styles.subText}>{MONTH_NAMES[r.payroll_month - 1]} {r.payroll_year}</div>
                          </td>

                          <td style={styles.td}>
                            <div style={{ fontWeight: '600', color: '#ffffff' }}>{r.full_name}</div>
                            <div style={styles.subText}>{r.employee_id} • {r.department}</div>
                          </td>

                          <td style={styles.td}>
                            ₹{parseFloat(r.basic_salary).toLocaleString('en-IN')}
                          </td>

                          <td style={styles.td}>
                            {parseFloat(r.total_deductions) > 0 ? (
                              <span style={{ color: '#ef4444' }}>-₹{parseFloat(r.total_deductions).toLocaleString('en-IN')}</span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>₹0.00</span>
                            )}
                          </td>

                          <td style={styles.td}>
                            <strong style={{ color: '#4ade80' }}>
                              ₹{parseFloat(r.net_salary).toLocaleString('en-IN')}
                            </strong>
                          </td>

                          <td style={styles.td}>
                            <div style={{ color: '#ffffff', fontSize: '13px' }}>
                              Paid: <strong style={{ color: '#4ade80' }}>₹{parseFloat(r.total_paid).toLocaleString('en-IN')}</strong>
                            </div>
                            {parseFloat(r.remaining_balance) > 0 && (
                              <div style={{ color: '#fbbf24', fontSize: '12px' }}>
                                Due: ₹{parseFloat(r.remaining_balance).toLocaleString('en-IN')}
                              </div>
                            )}
                          </td>

                          <td style={styles.td}>
                            {renderStatusBadge(r.status, r.payment_status)}
                          </td>

                          <td style={{ ...styles.td, textAlign: 'right' }}>
                            <div style={styles.actionBtnGroup}>
                              {/* View Slip */}
                              <button
                                style={styles.actionBtn}
                                onClick={() => viewSalarySlip(r.id)}
                                title="View & Print Official Salary Slip"
                              >
                                <Eye size={14} color="#d4af37" />
                              </button>

                              {/* Approve (if draft) */}
                              {r.status === 'draft' && (
                                <button
                                  style={{ ...styles.actionBtn, backgroundColor: 'rgba(74, 222, 128, 0.1)', borderColor: 'rgba(74, 222, 128, 0.3)' }}
                                  onClick={() => handleSingleApprove(r.id)}
                                  title="Approve Payroll"
                                >
                                  <CheckCircle2 size={14} color="#4ade80" />
                                </button>
                              )}

                              {/* Record Payment (if approved & balance > 0) */}
                              {r.status !== 'draft' && parseFloat(r.remaining_balance) > 0 && (
                                <button
                                  style={{ ...styles.actionBtn, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderColor: 'rgba(56, 189, 248, 0.3)' }}
                                  onClick={() => openPaymentModal(r)}
                                  title="Disburse / Record Salary Payment"
                                >
                                  <CreditCard size={14} color="#38bdf8" />
                                </button>
                              )}

                              {/* Adjustments (if not draft) */}
                              {r.status !== 'draft' && (
                                <button
                                  style={styles.actionBtn}
                                  onClick={() => openAdjustmentModal(r)}
                                  title="Authorized Post-Finalization Adjustment"
                                >
                                  <Sliders size={14} color="#fef08a" />
                                </button>
                              )}

                              {/* Delete Draft */}
                              {r.status === 'draft' && (
                                <button
                                  style={{ ...styles.actionBtn, borderColor: 'rgba(239, 68, 68, 0.3)' }}
                                  onClick={() => handleDeleteDraft(r.id)}
                                  title="Delete Draft Payroll"
                                >
                                  <Trash2 size={14} color="#ef4444" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {directoryTotal > pageSize && (
              <div style={styles.paginationRow}>
                <span style={{ fontSize: '13px', color: '#94a3b8' }}>
                  Showing {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, directoryTotal)} of {directoryTotal} records
                </span>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    style={styles.pageBtn}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span style={styles.pageIndicator}>Page {currentPage}</span>
                  <button
                    disabled={currentPage * pageSize >= directoryTotal}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    style={styles.pageBtn}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: EMPLOYEE SALARY PROFILE */}
      {/* ========================================================================= */}
      {activeTab === 'profile' && (
        <div style={styles.contentSection}>
          <div style={styles.profileSelectRow}>
            <label style={{ color: '#d4af37', fontSize: '14px', fontWeight: '600' }}>
              Select Staff Member:
            </label>
            <select
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              style={styles.selectLarge}
            >
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.employee_id || `ID: ${s.id}`}) — {s.department}
                </option>
              ))}
            </select>
          </div>

          {historyLoading ? (
            <div style={styles.loadingCell}>
              <RefreshCw size={24} color="#d4af37" className="animate-spin" />
              <p style={{ marginTop: '12px', color: '#94a3b8' }}>Loading individual salary history...</p>
            </div>
          ) : staffHistoryData ? (
            <div>
              {/* Employee Summary Card */}
              <div style={styles.empHeroCard}>
                <div style={styles.empAvatar}>
                  {(staffHistoryData.staff.full_name || 'S').substring(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: '20px', color: '#ffffff', margin: '0 0 4px 0' }}>
                    {staffHistoryData.staff.full_name}
                  </h3>
                  <div style={{ color: '#94a3b8', fontSize: '13px' }}>
                    {staffHistoryData.staff.employee_id} • <span style={{ color: '#fef08a' }}>{staffHistoryData.staff.designation}</span> • <span style={{ color: '#38bdf8' }}>{staffHistoryData.staff.department}</span>
                  </div>
                </div>

                <div style={styles.empStatsGroup}>
                  <div style={styles.empStatPill}>
                    <span style={styles.empStatLabel}>LIFETIME NET EARNED</span>
                    <strong style={{ color: '#4ade80', fontSize: '18px' }}>
                      ₹{staffHistoryData.summary.lifetimeEarned.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div style={styles.empStatPill}>
                    <span style={styles.empStatLabel}>TOTAL DISBURSED</span>
                    <strong style={{ color: '#38bdf8', fontSize: '18px' }}>
                      ₹{staffHistoryData.summary.lifetimePaid.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div style={styles.empStatPill}>
                    <span style={styles.empStatLabel}>OUTSTANDING</span>
                    <strong style={{ color: staffHistoryData.summary.currentOutstanding > 0 ? '#fbbf24' : '#94a3b8', fontSize: '18px' }}>
                      ₹{staffHistoryData.summary.currentOutstanding.toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>
              </div>

              {/* History Table */}
              <div style={styles.tableCard}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(212, 175, 55, 0.15)', display: 'flex', justifyContent: 'space-between' }}>
                  <h3 style={{ margin: 0, color: '#fef08a', fontSize: '16px' }}>Monthly Salary Slips Ledger</h3>
                  <span style={{ fontSize: '13px', color: '#94a3b8' }}>Total {staffHistoryData.history.length} Payslips</span>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Month / Year</th>
                        <th style={styles.th}>Payslip #</th>
                        <th style={styles.th}>Basic Salary</th>
                        <th style={styles.th}>Allowances & Bonus</th>
                        <th style={styles.th}>Deductions</th>
                        <th style={styles.th}>Net Salary</th>
                        <th style={styles.th}>Status</th>
                        <th style={{ ...styles.th, textAlign: 'right' }}>Slip Folio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffHistoryData.history.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={styles.emptyCell}>No historical payroll records for this employee yet.</td>
                        </tr>
                      ) : (
                        staffHistoryData.history.map((h) => (
                          <tr key={h.id} style={styles.tr}>
                            <td style={styles.td}>
                              <strong style={{ color: '#ffffff' }}>{MONTH_NAMES[h.payroll_month - 1]} {h.payroll_year}</strong>
                            </td>
                            <td style={styles.td}>{h.payslip_number}</td>
                            <td style={styles.td}>₹{parseFloat(h.basic_salary).toLocaleString('en-IN')}</td>
                            <td style={styles.td}>₹{(parseFloat(h.allowances) + parseFloat(h.bonus) + parseFloat(h.overtime_pay)).toLocaleString('en-IN')}</td>
                            <td style={styles.td}><span style={{ color: '#ef4444' }}>-₹{parseFloat(h.total_deductions).toLocaleString('en-IN')}</span></td>
                            <td style={styles.td}><strong style={{ color: '#4ade80' }}>₹{parseFloat(h.net_salary).toLocaleString('en-IN')}</strong></td>
                            <td style={styles.td}>{renderStatusBadge(h.status, h.payment_status)}</td>
                            <td style={{ ...styles.td, textAlign: 'right' }}>
                              <button
                                style={styles.slipLinkBtn}
                                onClick={() => viewSalarySlip(h.id)}
                              >
                                <Eye size={14} color="#d4af37" />
                                <span>View Slip</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: RECORD SALARY PAYMENT */}
      {/* ========================================================================= */}
      {isPayModalOpen && payingRecord && (
        <div style={styles.modalOverlay} onClick={() => setIsPayModalOpen(false)}>
          <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={styles.modalIconBox}><Banknote size={20} color="#4ade80" /></div>
                <div>
                  <h3 style={styles.modalTitle}>Record Salary Payment</h3>
                  <div style={styles.subText}>{payingRecord.full_name} ({payingRecord.payslip_number})</div>
                </div>
              </div>
              <button style={styles.closeBtn} onClick={() => setIsPayModalOpen(false)}><X size={18} color="#94a3b8" /></button>
            </div>

            <form onSubmit={handlePaymentSubmit} style={{ padding: '20px' }}>
              <div style={styles.modalBalanceStrip}>
                <div>
                  <div style={styles.subText}>Net Payable</div>
                  <div style={{ color: '#ffffff', fontWeight: 'bold' }}>₹{parseFloat(payingRecord.net_salary).toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <div style={styles.subText}>Paid So Far</div>
                  <div style={{ color: '#4ade80', fontWeight: 'bold' }}>₹{parseFloat(payingRecord.total_paid).toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <div style={styles.subText}>Outstanding Balance</div>
                  <div style={{ color: '#fef08a', fontWeight: 'bold', fontSize: '16px' }}>₹{parseFloat(payingRecord.remaining_balance).toLocaleString('en-IN')}</div>
                </div>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Disbursement Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payFormData.amount}
                  onChange={(e) => setPayFormData({ ...payFormData, amount: e.target.value })}
                  style={styles.formInput}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Payment Method *</label>
                <select
                  value={payFormData.paymentMethod}
                  onChange={(e) => setPayFormData({ ...payFormData, paymentMethod: e.target.value })}
                  style={styles.formSelect}
                >
                  <option value="bank_transfer">Bank Transfer (NEFT / IMPS / RTGS)</option>
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="cash">Cash Treasury</option>
                  <option value="cheque">Bank Cheque</option>
                </select>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Transaction Reference / UTR / Cheque Number</label>
                <input
                  type="text"
                  placeholder="e.g. UTR-9821873192 or CHQ-00129"
                  value={payFormData.transactionReference}
                  onChange={(e) => setPayFormData({ ...payFormData, transactionReference: e.target.value })}
                  style={styles.formInput}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Remarks / Payment Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Salary credited to HDFC bank account"
                  value={payFormData.remarks}
                  onChange={(e) => setPayFormData({ ...payFormData, remarks: e.target.value })}
                  style={styles.formInput}
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" onClick={() => setIsPayModalOpen(false)} style={styles.cancelBtn}>Cancel</button>
                <button type="submit" disabled={paySubmitting} style={styles.submitBtn}>
                  {paySubmitting ? 'Recording Payment...' : 'Confirm Disbursement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ADD AUTHORIZED ADJUSTMENT */}
      {/* ========================================================================= */}
      {isAdjModalOpen && adjRecord && (
        <div style={styles.modalOverlay} onClick={() => setIsAdjModalOpen(false)}>
          <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={styles.modalIconBox}><Sliders size={20} color="#fef08a" /></div>
                <div>
                  <h3 style={styles.modalTitle}>Authorized Payroll Adjustment</h3>
                  <div style={styles.subText}>{adjRecord.full_name} ({adjRecord.payslip_number})</div>
                </div>
              </div>
              <button style={styles.closeBtn} onClick={() => setIsAdjModalOpen(false)}><X size={18} color="#94a3b8" /></button>
            </div>

            <form onSubmit={handleAdjustmentSubmit} style={{ padding: '20px' }}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Adjustment Type *</label>
                <select
                  value={adjFormData.adjustmentType}
                  onChange={(e) => setAdjFormData({ ...adjFormData, adjustmentType: e.target.value })}
                  style={styles.formSelect}
                >
                  <option value="addition">Addition (+) — Bonus / Special Incentive / Missed Hours</option>
                  <option value="deduction">Deduction (-) — Late Penalty / Advance / Asset Damage</option>
                </select>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Adjustment Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 1500.00"
                  value={adjFormData.amount}
                  onChange={(e) => setAdjFormData({ ...adjFormData, amount: e.target.value })}
                  style={styles.formInput}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Mandatory Audit Reason *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="State the justification for this post-finalization adjustment..."
                  value={adjFormData.reason}
                  onChange={(e) => setAdjFormData({ ...adjFormData, reason: e.target.value })}
                  style={styles.formTextarea}
                />
              </div>

              <div style={styles.modalActions}>
                <button type="button" onClick={() => setIsAdjModalOpen(false)} style={styles.cancelBtn}>Cancel</button>
                <button type="submit" disabled={adjSubmitting} style={styles.submitBtn}>
                  {adjSubmitting ? 'Applying Adjustment...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: OFFICIAL PRINTABLE SALARY SLIP FOLIO */}
      {/* ========================================================================= */}
      {isSlipModalOpen && (
        <div style={styles.modalOverlay} onClick={() => setIsSlipModalOpen(false)}>
          <div style={styles.slipModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.slipModalHeader}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={handlePrintSlip} style={styles.printActionBtn}>
                  <Printer size={16} />
                  <span>Print / Export PDF</span>
                </button>
              </div>
              <button style={styles.closeBtn} onClick={() => setIsSlipModalOpen(false)}>
                <X size={20} color="#94a3b8" />
              </button>
            </div>

            <div style={styles.slipModalContent} ref={printAreaRef}>
              {slipLoading || !slipData ? (
                <div style={styles.loadingCell}>
                  <RefreshCw size={24} color="#d4af37" className="animate-spin" />
                  <p style={{ marginTop: '12px', color: '#94a3b8' }}>Generating official salary slip folio...</p>
                </div>
              ) : (
                <div className="printable-salary-slip" style={styles.salarySlipPaper}>
                  {/* Hotel Header */}
                  <div style={styles.slipHotelHeader}>
                    <div style={{ textAlign: 'center' }}>
                      <h1 style={styles.slipHotelTitle}>{slipData.hotel.name}</h1>
                      <div style={styles.slipHotelTagline}>{slipData.hotel.tagline}</div>
                      <div style={styles.slipHotelContact}>{slipData.hotel.address}</div>
                      <div style={styles.slipHotelContact}>{slipData.hotel.contact} | GSTIN: {slipData.hotel.gstin}</div>
                    </div>
                  </div>

                  <div style={styles.slipDivider} />

                  {/* Title & Folio Number */}
                  <div style={styles.slipFolioTitleRow}>
                    <div>
                      <h2 style={styles.slipDocTitle}>SALARY SLIP — {slipData.monthName.toUpperCase()} {slipData.payrollYear}</h2>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Payslip No: <strong>{slipData.payslipNumber}</strong></div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Status: <strong style={{ textTransform: 'uppercase', color: slipData.paymentStatus === 'paid' ? '#16a34a' : '#d97706' }}>{slipData.paymentStatus}</strong></div>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>Authorized by: {slipData.approvedByName}</div>
                    </div>
                  </div>

                  {/* Employee & Attendance Grid */}
                  <div style={styles.slipGrid}>
                    <div style={styles.slipGridCard}>
                      <div style={styles.slipCardTitle}>EMPLOYEE INFORMATION</div>
                      <table style={styles.slipMiniTable}>
                        <tbody>
                          <tr><td>Employee ID:</td><td><strong>{slipData.employee.employeeId}</strong></td></tr>
                          <tr><td>Full Name:</td><td><strong>{slipData.employee.fullName}</strong></td></tr>
                          <tr><td>Department:</td><td>{slipData.employee.department}</td></tr>
                          <tr><td>Designation:</td><td>{slipData.employee.designation}</td></tr>
                          <tr><td>Shift:</td><td style={{ textTransform: 'capitalize' }}>{slipData.employee.shift}</td></tr>
                        </tbody>
                      </table>
                    </div>

                    <div style={styles.slipGridCard}>
                      <div style={styles.slipCardTitle}>ATTENDANCE SUMMARY</div>
                      <table style={styles.slipMiniTable}>
                        <tbody>
                          <tr><td>Total Month Days:</td><td>{slipData.attendance.totalMonthDays} days</td></tr>
                          <tr><td>Present Days:</td><td><strong style={{ color: '#16a34a' }}>{slipData.attendance.presentDays}</strong> days</td></tr>
                          <tr><td>Half Days:</td><td>{slipData.attendance.halfDays} days</td></tr>
                          <tr><td>Unpaid Absence:</td><td><strong style={{ color: '#dc2626' }}>{slipData.attendance.absentDays}</strong> days</td></tr>
                          <tr><td>Verified Overtime:</td><td><strong>{slipData.attendance.overtimeHours}</strong> hours</td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Earnings vs Deductions Table */}
                  <table style={styles.slipFinanceTable}>
                    <thead>
                      <tr>
                        <th style={styles.slipFinanceTh}>EARNINGS</th>
                        <th style={{ ...styles.slipFinanceTh, textAlign: 'right' }}>AMOUNT (₹)</th>
                        <th style={styles.slipFinanceTh}>DEDUCTIONS</th>
                        <th style={{ ...styles.slipFinanceTh, textAlign: 'right' }}>AMOUNT (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={styles.slipFinanceTd}>Basic Monthly Salary</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.earnings.basicSalary.toFixed(2)}</td>
                        <td style={styles.slipFinanceTd}>Absence / Leave Deductions</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right', color: '#dc2626' }}>{slipData.deductions.absenceDeduction.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style={styles.slipFinanceTd}>Allowances</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.earnings.allowances.toFixed(2)}</td>
                        <td style={styles.slipFinanceTd}>Tax / TDS / Statutory Deductions</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.deductions.taxDeduction.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style={styles.slipFinanceTd}>Performance Bonus</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.earnings.bonus.toFixed(2)}</td>
                        <td style={styles.slipFinanceTd}>Salary Advance Recovery</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.deductions.advanceDeduction.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style={styles.slipFinanceTd}>Overtime Pay ({slipData.attendance.overtimeHours} hrs)</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.earnings.overtimePay.toFixed(2)}</td>
                        <td style={styles.slipFinanceTd}>Other Deductions</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>{slipData.deductions.otherDeductions.toFixed(2)}</td>
                      </tr>
                      <tr style={{ backgroundColor: '#f8fafc', fontWeight: 'bold' }}>
                        <td style={styles.slipFinanceTd}>GROSS EARNINGS</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right' }}>₹{slipData.earnings.grossSalary.toFixed(2)}</td>
                        <td style={styles.slipFinanceTd}>TOTAL DEDUCTIONS</td>
                        <td style={{ ...styles.slipFinanceTd, textAlign: 'right', color: '#dc2626' }}>₹{slipData.deductions.totalDeductions.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Net Pay Box */}
                  <div style={styles.slipNetPayBox}>
                    <div>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>NET PAYABLE SALARY</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>Gross Earnings minus Total Deductions</div>
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 'bold', color: '#0f172a' }}>
                      ₹{slipData.netPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>

                  {/* Payment Details Section if paid */}
                  {slipData.paymentSummary.payments.length > 0 && (
                    <div style={{ marginTop: '16px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#475569', marginBottom: '4px' }}>DISBURSEMENT HISTORY</div>
                      {slipData.paymentSummary.payments.map((p) => (
                        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', padding: '4px 0', borderBottom: '1px dashed #e2e8f0' }}>
                          <span>{p.payment_date} • {p.payment_method.toUpperCase()} {p.transaction_reference ? `(${p.transaction_reference})` : ''}</span>
                          <strong style={{ color: '#16a34a' }}>₹{parseFloat(p.amount).toFixed(2)}</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Signatures */}
                  <div style={styles.slipSignRow}>
                    <div style={styles.slipSignBox}>
                      <div style={styles.slipSignLine} />
                      <div style={{ fontSize: '12px', fontWeight: '600' }}>Employee Signature</div>
                      <div style={{ fontSize: '10px', color: '#94a3b8' }}>Acknowledge receipt of salary</div>
                    </div>

                    <div style={styles.slipSignBox}>
                      <div style={styles.slipSignLine} />
                      <div style={{ fontSize: '12px', fontWeight: '600' }}>Authorized Signatory</div>
                      <div style={{ fontSize: '10px', color: '#94a3b8' }}>GITA DEVI HOTEL Accounts Department</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Embedded Printable CSS */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .printable-salary-slip, .printable-salary-slip * {
            visibility: visible !important;
          }
          .printable-salary-slip {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 24px !important;
            background: #ffffff !important;
            color: #000000 !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  )
}

const styles = {
  container: {
    padding: '24px',
    backgroundColor: '#060913',
    minHeight: '100vh',
    color: '#ffffff',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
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
    backgroundColor: '#10172a',
    border: '1px solid',
    borderRadius: '10px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
    color: '#ffffff',
    fontSize: '14px',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '16px',
    marginBottom: '24px',
  },
  headerSubtitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11px',
    letterSpacing: '1px',
    color: '#94a3b8',
    fontWeight: '700',
    marginBottom: '4px',
  },
  headerTitle: {
    fontSize: '28px',
    fontWeight: '800',
    color: '#ffffff',
    margin: 0,
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  selectorGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    padding: '6px 12px',
    borderRadius: '8px',
  },
  select: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '600',
    outline: 'none',
    cursor: 'pointer',
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '38px',
    height: '38px',
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    borderRadius: '8px',
    color: '#d4af37',
    cursor: 'pointer',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px',
    marginBottom: '24px',
  },
  kpiCard: {
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    borderRadius: '12px',
    padding: '20px',
  },
  kpiLabel: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: '0.8px',
    marginBottom: '8px',
  },
  kpiValue: {
    fontSize: '24px',
    fontWeight: '800',
    marginBottom: '4px',
  },
  kpiMeta: {
    fontSize: '12px',
    color: '#64748b',
  },
  tabNav: {
    display: 'flex',
    gap: '12px',
    borderBottom: '1px solid rgba(212, 175, 55, 0.15)',
    marginBottom: '24px',
    overflowX: 'auto',
  },
  tabBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 18px',
    backgroundColor: 'transparent',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: '#94a3b8',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  tabBtnActive: {
    color: '#d4af37',
    borderBottom: '2px solid #d4af37',
    backgroundColor: 'rgba(212, 175, 55, 0.05)',
  },
  contentSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
  },
  sectionTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#ffffff',
    margin: '0 0 4px 0',
  },
  sectionSubtitle: {
    fontSize: '13px',
    color: '#94a3b8',
    margin: 0,
  },
  generateBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    backgroundColor: '#d4af37',
    color: '#060913',
    border: 'none',
    borderRadius: '8px',
    fontWeight: '700',
    fontSize: '14px',
    cursor: 'pointer',
  },
  batchApproveBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
    color: '#4ade80',
    border: '1px solid rgba(74, 222, 128, 0.3)',
    borderRadius: '8px',
    fontWeight: '600',
    fontSize: '13px',
    cursor: 'pointer',
  },
  filterStrip: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  },
  deptPill: {
    padding: '6px 14px',
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.15)',
    color: '#94a3b8',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  deptPillActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderColor: '#d4af37',
    color: '#fef08a',
    fontWeight: '700',
  },
  searchFilterRow: {
    display: 'flex',
    gap: '12px',
    flexWrap: 'wrap',
  },
  searchBox: {
    flex: 1,
    minWidth: '260px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    padding: '10px 14px',
    borderRadius: '8px',
  },
  searchInput: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#ffffff',
    fontSize: '14px',
    width: '100%',
    outline: 'none',
  },
  filterSelect: {
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    color: '#ffffff',
    padding: '10px 14px',
    borderRadius: '8px',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
  },
  tableCard: {
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    borderRadius: '12px',
    overflow: 'hidden',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  th: {
    padding: '14px 18px',
    backgroundColor: '#0a1020',
    color: '#94a3b8',
    fontSize: '12px',
    fontWeight: '700',
    letterSpacing: '0.5px',
    borderBottom: '1px solid rgba(212, 175, 55, 0.15)',
  },
  tr: {
    borderBottom: '1px solid rgba(212, 175, 55, 0.08)',
    transition: 'background 0.15s',
  },
  td: {
    padding: '14px 18px',
    fontSize: '13px',
    color: '#cbd5e1',
    verticalAlign: 'middle',
  },
  subText: {
    fontSize: '11px',
    color: '#94a3b8',
    marginTop: '2px',
  },
  attSummaryStrip: {
    display: 'flex',
    gap: '8px',
    fontSize: '12px',
    fontWeight: '600',
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '4px 8px',
    borderRadius: '6px',
    fontSize: '11px',
    fontWeight: '700',
    border: '1px solid',
  },
  actionBtnGroup: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '6px',
  },
  actionBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  slipLinkBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#d4af37',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
    padding: 0,
  },
  loadingCell: {
    padding: '48px',
    textAlign: 'center',
  },
  emptyCell: {
    padding: '36px',
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: '14px',
  },
  paginationRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 20px',
    borderTop: '1px solid rgba(212, 175, 55, 0.15)',
  },
  pageBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    borderRadius: '6px',
    color: '#ffffff',
    cursor: 'pointer',
  },
  pageIndicator: {
    display: 'flex',
    alignItems: 'center',
    fontSize: '13px',
    color: '#cbd5e1',
    padding: '0 8px',
  },
  profileSelectRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: '#10172a',
    padding: '16px 20px',
    borderRadius: '12px',
    border: '1px solid rgba(212, 175, 55, 0.2)',
  },
  selectLarge: {
    flex: 1,
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    color: '#ffffff',
    padding: '10px 14px',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '600',
    outline: 'none',
  },
  empHeroCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    borderRadius: '12px',
    padding: '24px',
    flexWrap: 'wrap',
  },
  empAvatar: {
    width: '56px',
    height: '56px',
    borderRadius: '12px',
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    border: '2px solid #d4af37',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fef08a',
    fontSize: '20px',
    fontWeight: '800',
  },
  empStatsGroup: {
    display: 'flex',
    gap: '16px',
    flexWrap: 'wrap',
  },
  empStatPill: {
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.15)',
    borderRadius: '8px',
    padding: '10px 16px',
    minWidth: '140px',
  },
  empStatLabel: {
    display: 'block',
    fontSize: '10px',
    fontWeight: '700',
    color: '#94a3b8',
    marginBottom: '4px',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: '20px',
  },
  modalBox: {
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.3)',
    borderRadius: '12px',
    width: '100%',
    maxWidth: '520px',
    boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
    overflow: 'hidden',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid rgba(212, 175, 55, 0.15)',
    backgroundColor: '#0a1020',
  },
  modalIconBox: {
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    backgroundColor: 'rgba(212, 175, 55, 0.1)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#ffffff',
    margin: 0,
  },
  closeBtn: {
    backgroundColor: 'transparent',
    border: 'none',
    cursor: 'pointer',
    padding: '4px',
  },
  modalBalanceStrip: {
    display: 'flex',
    justifyContent: 'space-between',
    backgroundColor: '#0a1020',
    padding: '12px 16px',
    borderRadius: '8px',
    marginBottom: '16px',
    border: '1px solid rgba(212, 175, 55, 0.1)',
  },
  formGroup: {
    marginBottom: '16px',
  },
  label: {
    display: 'block',
    fontSize: '12px',
    fontWeight: '600',
    color: '#cbd5e1',
    marginBottom: '6px',
  },
  formInput: {
    width: '100%',
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    borderRadius: '8px',
    padding: '10px 14px',
    color: '#ffffff',
    fontSize: '14px',
    outline: 'none',
    boxSizing: 'border-box',
  },
  formSelect: {
    width: '100%',
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    borderRadius: '8px',
    padding: '10px 14px',
    color: '#ffffff',
    fontSize: '14px',
    outline: 'none',
    cursor: 'pointer',
    boxSizing: 'border-box',
  },
  formTextarea: {
    width: '100%',
    backgroundColor: '#0a1020',
    border: '1px solid rgba(212, 175, 55, 0.25)',
    borderRadius: '8px',
    padding: '10px 14px',
    color: '#ffffff',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '20px',
  },
  cancelBtn: {
    padding: '10px 16px',
    backgroundColor: 'transparent',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '8px',
    color: '#94a3b8',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '10px 20px',
    backgroundColor: '#d4af37',
    border: 'none',
    borderRadius: '8px',
    color: '#060913',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  slipModalBox: {
    backgroundColor: '#10172a',
    border: '1px solid rgba(212, 175, 55, 0.3)',
    borderRadius: '12px',
    width: '100%',
    maxWidth: '820px',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  slipModalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 20px',
    borderBottom: '1px solid rgba(212, 175, 55, 0.15)',
    backgroundColor: '#0a1020',
  },
  printActionBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    backgroundColor: '#d4af37',
    color: '#060913',
    border: 'none',
    borderRadius: '6px',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
  },
  slipModalContent: {
    padding: '24px',
    overflowY: 'auto',
    backgroundColor: '#060913',
  },
  salarySlipPaper: {
    backgroundColor: '#ffffff',
    color: '#0f172a',
    borderRadius: '8px',
    padding: '32px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
  },
  slipHotelHeader: {
    marginBottom: '16px',
  },
  slipHotelTitle: {
    fontSize: '26px',
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: '1px',
    margin: '0 0 2px 0',
  },
  slipHotelTagline: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#d97706',
    letterSpacing: '0.8px',
    marginBottom: '4px',
  },
  slipHotelContact: {
    fontSize: '11px',
    color: '#64748b',
  },
  slipDivider: {
    height: '2px',
    backgroundColor: '#d97706',
    margin: '16px 0',
  },
  slipFolioTitleRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
  },
  slipDocTitle: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#0f172a',
    margin: '0 0 4px 0',
  },
  slipGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px',
    marginBottom: '20px',
  },
  slipGridCard: {
    backgroundColor: '#f8fafc',
    borderRadius: '6px',
    padding: '12px 16px',
    border: '1px solid #e2e8f0',
  },
  slipCardTitle: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#475569',
    letterSpacing: '0.5px',
    marginBottom: '8px',
  },
  slipMiniTable: {
    width: '100%',
    fontSize: '12px',
    color: '#334155',
    lineHeight: '1.6',
  },
  slipFinanceTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '12px',
    border: '1px solid #e2e8f0',
    marginBottom: '20px',
  },
  slipFinanceTh: {
    backgroundColor: '#0f172a',
    color: '#ffffff',
    padding: '10px 14px',
    fontSize: '11px',
    fontWeight: '700',
  },
  slipFinanceTd: {
    padding: '10px 14px',
    borderBottom: '1px solid #e2e8f0',
    color: '#1e293b',
  },
  slipNetPayBox: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    border: '2px solid #d97706',
    borderRadius: '8px',
    padding: '16px 20px',
    marginBottom: '24px',
  },
  slipSignRow: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: '48px',
  },
  slipSignBox: {
    textAlign: 'center',
    width: '200px',
  },
  slipSignLine: {
    borderBottom: '1px solid #94a3b8',
    marginBottom: '8px',
  },
}
