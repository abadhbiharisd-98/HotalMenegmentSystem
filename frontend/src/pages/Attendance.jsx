import { useState, useEffect, useRef } from 'react'
import {
  CalendarDays,
  UserCheck,
  UserX,
  Clock,
  Printer,
  Search,
  RefreshCw,
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  Edit2,
  Trash2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Building,
  FileSpreadsheet,
  Check,
  Percent,
} from 'lucide-react'
import { attendanceAPI } from '../services/api'
import SummaryCard from '../components/dashboard/SummaryCard'
import HotelLogo from '../components/common/HotelLogo'

const STATUS_CONFIG = {
  present: { label: 'Present', color: '#15803D', bg: 'rgba(21, 128, 61, 0.1)', border: 'rgba(21, 128, 61, 0.28)' },
  absent: { label: 'Absent', color: '#B91C1C', bg: 'rgba(185, 28, 28, 0.1)', border: 'rgba(185, 28, 28, 0.28)' },
  half_day: { label: 'Half Day', color: '#B45309', bg: 'rgba(180, 83, 9, 0.1)', border: 'rgba(180, 83, 9, 0.28)' },
  on_leave: { label: 'On Leave', color: '#1D4ED8', bg: 'rgba(29, 78, 216, 0.1)', border: 'rgba(29, 78, 216, 0.28)' },
}

const DEPARTMENT_CONFIG = {
  'Front Desk': { color: '#1D4ED8', bg: 'rgba(29, 78, 216, 0.08)', border: 'rgba(29, 78, 216, 0.25)' },
  'Housekeeping': { color: '#6D28D9', bg: 'rgba(109, 40, 217, 0.08)', border: 'rgba(109, 40, 217, 0.25)' },
  'Food & Beverage': { color: '#15803D', bg: 'rgba(21, 128, 61, 0.08)', border: 'rgba(21, 128, 61, 0.25)' },
  'Kitchen': { color: '#C2410C', bg: 'rgba(194, 65, 12, 0.08)', border: 'rgba(194, 65, 12, 0.25)' },
  'Maintenance': { color: '#B45309', bg: 'rgba(180, 83, 9, 0.08)', border: 'rgba(180, 83, 9, 0.25)' },
  'Security': { color: '#BE123C', bg: 'rgba(190, 18, 60, 0.08)', border: 'rgba(190, 18, 60, 0.25)' },
  'Management': { color: '#6B0F2A', bg: 'rgba(107, 15, 42, 0.1)', border: 'rgba(107, 15, 42, 0.28)' },
  'Accounts': { color: '#4338CA', bg: 'rgba(67, 56, 202, 0.08)', border: 'rgba(67, 56, 202, 0.25)' },
  'Other': { color: '#6E5860', bg: 'rgba(110, 88, 96, 0.08)', border: 'rgba(110, 88, 96, 0.25)' },
}

export default function Attendance() {
  // Active Tab: 'daily' (Roster) | 'directory' (History) | 'reports' (Analytics)
  const [activeTab, setActiveTab] = useState('daily')

  // Selected date for Daily Roster & Dashboard
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])

  // Data states
  const [dailyRoster, setDailyRoster] = useState([])
  const [directoryRecords, setDirectoryRecords] = useState([])
  const [totalDirectoryCount, setTotalDirectoryCount] = useState(0)

  const [stats, setStats] = useState({
    targetDate: new Date().toISOString().split('T')[0],
    totalActiveStaff: 0,
    presentCount: 0,
    absentCount: 0,
    halfDayCount: 0,
    onLeaveCount: 0,
    lateCount: 0,
    unmarkedCount: 0,
    attendanceRate: 0,
    totalHoursWorked: 0,
    departmentBreakdown: [],
  })

  // Loading & refresh
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [sortBy, setSortBy] = useState('date_desc')

  // Pagination for Directory
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(10)

  // Reports state
  const [reportType, setReportType] = useState('daily')
  const [reportMonth, setReportMonth] = useState(new Date().getMonth() + 1)
  const [reportYear, setReportYear] = useState(new Date().getFullYear())
  const [reportsData, setReportsData] = useState(null)
  const [reportLoading, setReportLoading] = useState(false)

  // Modals
  const [isMarkModalOpen, setIsMarkModalOpen] = useState(false)
  const [modalTargetStaff, setModalTargetStaff] = useState(null)
  const [editingAttendanceId, setEditingAttendanceId] = useState(null)

  const [isEmployeeProfileModalOpen, setIsEmployeeProfileModalOpen] = useState(false)
  const [employeeProfileData, setEmployeeProfileData] = useState(null)
  const [employeeProfileLoading, setEmployeeProfileLoading] = useState(false)

  const [deletingRecord, setDeletingRecord] = useState(null)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  // Modal Form State
  const [formData, setFormData] = useState({
    staffId: '',
    attendanceDate: new Date().toISOString().split('T')[0],
    status: 'present',
    checkInTime: '09:00',
    checkOutTime: '18:00',
    remarks: '',
  })
  const [formErrors, setFormErrors] = useState({})
  const [formSubmitting, setFormSubmitting] = useState(false)

  // Toast feedback
  const [toast, setToast] = useState(null)
  const printAreaRef = useRef(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4500)
  }

  // Load stats and daily roster / directory data
  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setLoading(true)

        if (activeTab === 'daily') {
          const [statsRes, rosterRes] = await Promise.all([
            attendanceAPI.getStats({ date: selectedDate }),
            attendanceAPI.getDailySheet({
              date: selectedDate,
              department: deptFilter,
              search: searchTerm,
            }),
          ])

          if (isMounted) {
            if (statsRes.data?.data) setStats(statsRes.data.data)
            if (rosterRes.data?.data) setDailyRoster(rosterRes.data.data)
          }
        } else if (activeTab === 'directory') {
          const dirRes = await attendanceAPI.getDirectory({
            search: searchTerm,
            department: deptFilter,
            status: statusFilter,
            startDate: startDateFilter,
            endDate: endDateFilter,
            sort: sortBy,
            page: currentPage,
            limit: pageSize,
          })

          if (isMounted) {
            const data = dirRes.data?.data
            if (data?.records) {
              setDirectoryRecords(data.records)
              setTotalDirectoryCount(data.totalCount || 0)
            }
          }
        }
      } catch (err) {
        console.error('Failed to load attendance data:', err)
        if (isMounted) {
          showToast('Failed to load live attendance records from PostgreSQL.', 'error')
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
  }, [
    activeTab,
    selectedDate,
    refreshTrigger,
    searchTerm,
    deptFilter,
    statusFilter,
    startDateFilter,
    endDateFilter,
    sortBy,
    currentPage,
    pageSize,
  ])

  // Load reports
  useEffect(() => {
    if (activeTab !== 'reports') return

    let isMounted = true
    const loadReportData = async () => {
      try {
        setReportLoading(true)
        const res = await attendanceAPI.getReports({
          type: reportType,
          date: selectedDate,
          month: reportMonth,
          year: reportYear,
          department: deptFilter,
        })
        if (isMounted && res.data?.data) {
          setReportsData(res.data.data)
        }
      } catch (err) {
        console.error('Failed to load attendance report:', err)
      } finally {
        if (isMounted) setReportLoading(false)
      }
    }

    loadReportData()
    return () => {
      isMounted = false
    }
  }, [activeTab, reportType, selectedDate, reportMonth, reportYear, deptFilter, refreshTrigger])

  const handleRefresh = () => {
    setRefreshing(true)
    setRefreshTrigger((prev) => prev + 1)
  }

  // Quick One-Click Attendance Action from Daily Roster
  const handleQuickMark = async (staffItem, quickStatus) => {
    try {
      let defaultIn = ''
      let defaultOut = ''
      if (quickStatus === 'present') {
        defaultIn = '09:00'
        defaultOut = '18:00'
      } else if (quickStatus === 'half_day') {
        defaultIn = '09:00'
        defaultOut = '13:30'
      }

      const payload = {
        staffId: staffItem.staff_id,
        attendanceDate: selectedDate,
        status: quickStatus,
        checkInTime: defaultIn || null,
        checkOutTime: defaultOut || null,
        remarks: `Quick marked as ${quickStatus.toUpperCase()}`,
      }

      if (staffItem.attendance_id) {
        // Update existing record
        await attendanceAPI.updateAttendance(staffItem.attendance_id, payload)
        showToast(`Attendance for ${staffItem.full_name} updated to ${quickStatus.toUpperCase()}.`)
      } else {
        // Create new record
        await attendanceAPI.createAttendance(payload)
        showToast(`Attendance for ${staffItem.full_name} marked as ${quickStatus.toUpperCase()}.`)
      }

      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Quick mark error:', err)
      const msg = err.response?.data?.message || err.message || 'Operation failed.'
      showToast(msg, 'error')
    }
  }

  // Open detailed Mark / Edit Modal
  const openDetailedMarkModal = (staffItem) => {
    setModalTargetStaff(staffItem)
    setEditingAttendanceId(staffItem.attendance_id || null)

    setFormData({
      staffId: staffItem.staff_id,
      attendanceDate: selectedDate,
      status: staffItem.attendance_status || 'present',
      checkInTime: staffItem.check_in_time || '09:00',
      checkOutTime: staffItem.check_out_time || '18:00',
      remarks: staffItem.remarks || '',
    })
    setFormErrors({})
    setIsMarkModalOpen(true)
  }

  // Open Edit Modal from Directory Table
  const openDirectoryEditModal = (rec) => {
    setModalTargetStaff({
      staff_id: rec.staff_id,
      full_name: rec.full_name,
      employee_id: rec.employee_id,
      department: rec.department,
      designation: rec.designation,
      shift: rec.shift,
    })
    setEditingAttendanceId(rec.id)

    setFormData({
      staffId: rec.staff_id,
      attendanceDate: rec.attendance_date
        ? new Date(rec.attendance_date).toISOString().split('T')[0]
        : selectedDate,
      status: rec.status,
      checkInTime: rec.check_in_time || '',
      checkOutTime: rec.check_out_time || '',
      remarks: rec.remarks || '',
    })
    setFormErrors({})
    setIsMarkModalOpen(true)
  }

  // Submit Detailed Modal Form
  const handleModalFormSubmit = async (e) => {
    e.preventDefault()

    const errors = {}
    if (!formData.status) errors.status = 'Attendance status is required.'

    if (formData.checkInTime && formData.checkOutTime) {
      if (formData.checkOutTime <= formData.checkInTime) {
        errors.checkOutTime = 'Check-out time must be strictly after check-in time.'
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors)
      return
    }

    try {
      setFormSubmitting(true)
      const payload = {
        staffId: formData.staffId,
        attendanceDate: formData.attendanceDate,
        status: formData.status,
        checkInTime: formData.checkInTime || null,
        checkOutTime: formData.checkOutTime || null,
        remarks: formData.remarks ? formData.remarks.trim() : null,
      }

      if (editingAttendanceId) {
        await attendanceAPI.updateAttendance(editingAttendanceId, payload)
        showToast('Attendance record updated with audit information.')
      } else {
        await attendanceAPI.createAttendance(payload)
        showToast('Attendance recorded successfully in PostgreSQL.')
      }

      setIsMarkModalOpen(false)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Attendance submit error:', err)
      const msg = err.response?.data?.message || err.message || 'Operation failed.'
      showToast(msg, 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  // View Individual Employee Monthly History
  const viewEmployeeHistory = async (staffId) => {
    try {
      setEmployeeProfileLoading(true)
      setIsEmployeeProfileModalOpen(true)
      const res = await attendanceAPI.getStaffHistory(staffId, {
        month: reportMonth,
        year: reportYear,
      })
      setEmployeeProfileData(res.data?.data)
    } catch (err) {
      console.error('Failed to load employee history:', err)
      showToast('Failed to load employee monthly attendance log.', 'error')
    } finally {
      setEmployeeProfileLoading(false)
    }
  }

  // Delete Attendance
  const confirmDeleteAttendance = async () => {
    if (!deletingRecord) return
    try {
      await attendanceAPI.deleteAttendance(deletingRecord.id)
      showToast('Attendance record deleted successfully.')
      setDeletingRecord(null)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Delete attendance error:', err)
      const msg = err.response?.data?.message || err.message || 'Failed to delete record.'
      showToast(msg, 'error')
    }
  }

  const triggerBrowserPrint = () => {
    window.print()
  }

  const totalPages = Math.ceil(totalDirectoryCount / pageSize) || 1

  return (
    <div style={styles.container}>
      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            ...styles.toast,
            backgroundColor: toast.type === 'error' ? '#B91C1C' : '#15803D',
            borderColor: toast.type === 'error' ? '#991B1B' : '#166534',
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={20} color="#fff" /> : <CheckCircle2 size={20} color="#fff" />}
          <span style={styles.toastText}>{toast.message}</span>
        </div>
      )}

      {/* Header Banner */}
      <div style={styles.header}>
        <div>
          <div style={styles.badgeRow}>
            <span style={styles.liveBadge}>
              <span style={styles.livePulse} />
              POSTGRESQL REAL-TIME ATTENDANCE LEDGER
            </span>
            <span style={styles.royalPill}>PUNCTUALITY & SHIFTS</span>
          </div>
          <h1 style={styles.title}>Staff Attendance & Shift Tracking</h1>
          <p style={styles.subtitle}>
            Monitor daily employee reporting, automated shift punctuality calculations, departmental presence, and individual attendance history.
          </p>
        </div>

        <div style={styles.actionButtons}>
          <button
            style={styles.refreshBtn}
            onClick={handleRefresh}
            disabled={refreshing || loading}
            title="Refresh database records"
          >
            <RefreshCw size={18} color="#FAF7F2" className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Live Sync'}</span>
          </button>

          <button
            style={styles.printReportBtn}
            onClick={() => setIsPrintModalOpen(true)}
            title="Print Attendance Sheet or Report"
          >
            <Printer size={18} color="#6B0F2A" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Top 6 KPI Summary Cards */}
      <div style={styles.kpiGrid}>
        <SummaryCard
          title="TOTAL ACTIVE STAFF"
          value={stats.totalActiveStaff}
          subtitle="On active property roll"
          icon={CalendarDays}
          badge="Headcount"
          badgeColor="#6B0F2A"
          badgeBg="rgba(107, 15, 42, 0.1)"
          iconColor="#6B0F2A"
          loading={loading}
          delay={0}
        />
        <SummaryCard
          title="PRESENT TODAY"
          value={stats.presentCount}
          subtitle={`${stats.halfDayCount} half-day marked`}
          icon={UserCheck}
          badge="On Duty"
          badgeColor="#15803D"
          badgeBg="rgba(21, 128, 61, 0.1)"
          iconColor="#15803D"
          gradient="linear-gradient(135deg, #16A34A 0%, #15803D 100%)"
          loading={loading}
          delay={100}
        />
        <SummaryCard
          title="ABSENT TODAY"
          value={stats.absentCount}
          subtitle={`${stats.unmarkedCount} pending marking`}
          icon={UserX}
          badge="Absenteeism"
          badgeColor="#B91C1C"
          badgeBg="rgba(185, 28, 28, 0.1)"
          iconColor="#B91C1C"
          gradient="linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)"
          loading={loading}
          delay={200}
        />
        <SummaryCard
          title="LATE ARRIVALS"
          value={stats.lateCount}
          subtitle="Beyond 15-min shift grace"
          icon={Clock}
          badge="Punctuality Alert"
          badgeColor="#C2410C"
          badgeBg="rgba(194, 65, 12, 0.1)"
          iconColor="#C2410C"
          gradient="linear-gradient(135deg, #EA580C 0%, #C2410C 100%)"
          loading={loading}
          delay={300}
        />
        <SummaryCard
          title="ON APPROVED LEAVE"
          value={stats.onLeaveCount}
          subtitle="Authorized absences"
          icon={Calendar}
          badge="Leave Registry"
          badgeColor="#1D4ED8"
          badgeBg="rgba(29, 78, 216, 0.1)"
          iconColor="#1D4ED8"
          gradient="linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)"
          loading={loading}
          delay={400}
        />
        <SummaryCard
          title="ATTENDANCE RATE"
          value={`${stats.attendanceRate}%`}
          subtitle={`${stats.totalHoursWorked} hrs logged`}
          icon={Percent}
          badge="Turnout"
          badgeColor="#B45309"
          badgeBg="rgba(180, 83, 9, 0.1)"
          iconColor="#B45309"
          gradient="linear-gradient(135deg, #D97706 0%, #B45309 100%)"
          loading={loading}
          delay={500}
        />
      </div>

      {/* Department Breakdown Mini Strip */}
      {stats.departmentBreakdown && stats.departmentBreakdown.length > 0 && (
        <div style={styles.deptStripCard}>
          <div style={styles.deptStripHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building size={16} color="#6B0F2A" />
              <span style={styles.deptStripTitle}>DEPARTMENT TURNOUT ON {selectedDate}:</span>
            </div>
            <span style={styles.deptStripSub}>Calculated from recorded daily attendance</span>
          </div>

          <div style={styles.deptPillsRow}>
            {stats.departmentBreakdown.map((dept) => {
              const conf = DEPARTMENT_CONFIG[dept.department] || DEPARTMENT_CONFIG['Other']
              return (
                <div
                  key={dept.department}
                  style={{
                    ...styles.deptPill,
                    backgroundColor: conf.bg,
                    borderColor: conf.border,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <strong style={{ color: conf.color, fontSize: '12px' }}>{dept.department}</strong>
                    <span style={{ color: '#231419', fontWeight: '800', fontSize: '12px' }}>
                      {dept.attendanceRate}%
                    </span>
                  </div>
                  <div style={styles.deptPillStats}>
                    <span style={{ color: '#15803D' }}>✓ {dept.present}</span>
                    <span style={{ color: '#B91C1C' }}>✗ {dept.absent}</span>
                    <span style={{ color: '#C2410C' }}>🕒 {dept.late}</span>
                    <span style={{ color: '#6E5860' }}>Total: {dept.totalStaff}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* View Mode Navigation Tabs */}
      <div style={styles.tabNavRow}>
        <button
          style={{
            ...styles.tabNavBtn,
            ...(activeTab === 'daily' ? styles.tabNavBtnActive : {}),
          }}
          onClick={() => setActiveTab('daily')}
        >
          <CalendarDays size={17} />
          <span>Daily Attendance Roster</span>
        </button>

        <button
          style={{
            ...styles.tabNavBtn,
            ...(activeTab === 'directory' ? styles.tabNavBtnActive : {}),
          }}
          onClick={() => setActiveTab('directory')}
        >
          <UserCheck size={17} />
          <span>Attendance Directory & Audit Log</span>
        </button>

        <button
          style={{
            ...styles.tabNavBtn,
            ...(activeTab === 'reports' ? styles.tabNavBtnActive : {}),
          }}
          onClick={() => setActiveTab('reports')}
        >
          <FileSpreadsheet size={17} />
          <span>Attendance Reports & Analytics</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DAILY ATTENDANCE ROSTER */}
      {/* ========================================================================= */}
      {activeTab === 'daily' && (
        <div style={styles.tableCard}>
          {/* Daily Date & Filter Bar */}
          <div style={styles.rosterFilterBar}>
            {/* Date Navigator */}
            <div style={styles.dateNavGroup}>
              <span style={styles.dateNavLabel}>Roster Date:</span>
              <button
                style={styles.dateStepBtn}
                onClick={() => {
                  const d = new Date(selectedDate)
                  d.setDate(d.getDate() - 1)
                  setSelectedDate(d.toISOString().split('T')[0])
                }}
                title="Previous Day"
              >
                <ChevronLeft size={16} />
              </button>

              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                style={styles.rosterDateInput}
              />

              <button
                style={styles.dateStepBtn}
                onClick={() => {
                  const d = new Date(selectedDate)
                  d.setDate(d.getDate() + 1)
                  setSelectedDate(d.toISOString().split('T')[0])
                }}
                title="Next Day"
              >
                <ChevronRight size={16} />
              </button>

              <button
                style={styles.todayBtn}
                onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
              >
                Today
              </button>
            </div>

            {/* Department Filter */}
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              style={styles.filterSelect}
            >
              <option value="all">All Departments</option>
              <option value="Front Desk">Front Desk</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="Food & Beverage">Food & Beverage</option>
              <option value="Kitchen">Kitchen</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Security">Security</option>
              <option value="Management">Management</option>
              <option value="Accounts">Accounts</option>
            </select>

            {/* Search */}
            <div style={styles.searchBox}>
              <Search size={16} color="#6E5860" />
              <input
                type="text"
                placeholder="Search staff in roster..."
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
          </div>

          {/* Roster Table */}
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={styles.th}>EMPLOYEE</th>
                  <th style={styles.th}>DEPARTMENT & SHIFT</th>
                  <th style={styles.th}>CURRENT STATUS</th>
                  <th style={styles.th}>LOGGED TIMES</th>
                  <th style={styles.th}>PUNCTUALITY</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>QUICK MARK (1-CLICK)</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={styles.loadingCell}>
                      <div style={styles.loadingWrapper}>
                        <RefreshCw size={24} color="#6B0F2A" className="animate-spin" />
                        <span>Fetching daily attendance roster from PostgreSQL...</span>
                      </div>
                    </td>
                  </tr>
                ) : dailyRoster.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={styles.emptyCell}>
                      <div style={styles.emptyWrapper}>
                        <CalendarDays size={44} color="rgba(107, 15, 42, 0.4)" />
                        <h3 style={styles.emptyTitle}>No Active Staff in Roster</h3>
                        <p style={styles.emptyDesc}>
                          No active staff records found matching the selected filter.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  dailyRoster.map((item) => {
                    const statusConf = item.attendance_status
                      ? STATUS_CONFIG[item.attendance_status]
                      : null
                    const deptConf = DEPARTMENT_CONFIG[item.department] || DEPARTMENT_CONFIG['Other']

                    return (
                      <tr key={item.staff_id} style={styles.tableRow}>
                        {/* Employee Column */}
                        <td style={styles.td}>
                          <div style={styles.staffCol}>
                            <div style={styles.avatarSmall}>
                              {(item.full_name || 'S').substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div style={styles.staffNameText}>{item.full_name}</div>
                              <span style={styles.empIdBadge}>{item.employee_id || `ID #${item.staff_id}`}</span>
                            </div>
                          </div>
                        </td>

                        {/* Department & Shift */}
                        <td style={styles.td}>
                          <span
                            style={{
                              ...styles.deptBadge,
                              backgroundColor: deptConf.bg,
                              borderColor: deptConf.border,
                              color: deptConf.color,
                            }}
                          >
                            {item.department}
                          </span>
                          <div style={styles.shiftText}>
                            Shift: <strong style={{ textTransform: 'capitalize' }}>{item.shift || 'Morning'}</strong>
                          </div>
                        </td>

                        {/* Current Status */}
                        <td style={styles.td}>
                          {statusConf ? (
                            <span
                              style={{
                                ...styles.statusBadge,
                                backgroundColor: statusConf.bg,
                                borderColor: statusConf.border,
                                color: statusConf.color,
                              }}
                            >
                              <span
                                style={{
                                  ...styles.statusDot,
                                  backgroundColor: statusConf.color,
                                }}
                              />
                              {statusConf.label}
                            </span>
                          ) : (
                            <span style={styles.unmarkedBadge}>Not Marked</span>
                          )}
                        </td>

                        {/* Times */}
                        <td style={styles.td}>
                          {item.check_in_time ? (
                            <div style={styles.timeInfo}>
                              <span>
                                In: <strong style={{ color: '#231419' }}>{item.check_in_time}</strong>
                              </span>
                              {item.check_out_time ? (
                                <span>
                                  Out: <strong style={{ color: '#231419' }}>{item.check_out_time}</strong>
                                </span>
                              ) : (
                                <span style={{ color: '#B45309', fontWeight: '600' }}>(Working)</span>
                              )}
                              {item.total_hours > 0 && (
                                <span style={styles.hoursTag}>{item.total_hours} hrs</span>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: '#6E5860', fontSize: '12px' }}>—</span>
                          )}
                        </td>

                        {/* Punctuality */}
                        <td style={styles.td}>
                          {item.is_late ? (
                            <span style={styles.lateAlertBadge}>
                              <Clock size={12} /> Late ({item.late_minutes}m)
                            </span>
                          ) : item.attendance_status === 'present' ? (
                            <span style={styles.onTimeBadge}>On Time</span>
                          ) : (
                            <span style={{ color: '#6E5860', fontSize: '12px' }}>—</span>
                          )}
                        </td>

                        {/* Quick Mark Buttons (1-click) */}
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div style={styles.quickMarkGroup}>
                            <button
                              style={{
                                ...styles.quickBtn,
                                backgroundColor:
                                  item.attendance_status === 'present'
                                    ? 'rgba(21, 128, 61, 0.14)'
                                    : '#FAF7F2',
                                borderColor:
                                  item.attendance_status === 'present' ? '#15803D' : 'rgba(107, 15, 42, 0.18)',
                                color: item.attendance_status === 'present' ? '#15803D' : '#3D2830',
                              }}
                              onClick={() => handleQuickMark(item, 'present')}
                              title="Mark Present (09:00 - 18:00)"
                            >
                              <Check size={14} color="#15803D" />
                              <span>Present</span>
                            </button>

                            <button
                              style={{
                                ...styles.quickBtn,
                                backgroundColor:
                                  item.attendance_status === 'absent'
                                    ? 'rgba(185, 28, 28, 0.12)'
                                    : '#FAF7F2',
                                borderColor:
                                  item.attendance_status === 'absent' ? '#B91C1C' : 'rgba(107, 15, 42, 0.18)',
                                color: item.attendance_status === 'absent' ? '#B91C1C' : '#3D2830',
                              }}
                              onClick={() => handleQuickMark(item, 'absent')}
                              title="Mark Absent"
                            >
                              <XCircle size={14} color="#B91C1C" />
                              <span>Absent</span>
                            </button>

                            <button
                              style={{
                                ...styles.quickBtn,
                                backgroundColor:
                                  item.attendance_status === 'half_day'
                                    ? 'rgba(180, 83, 9, 0.14)'
                                    : '#FAF7F2',
                                borderColor:
                                  item.attendance_status === 'half_day' ? '#B45309' : 'rgba(107, 15, 42, 0.18)',
                                color: item.attendance_status === 'half_day' ? '#B45309' : '#3D2830',
                              }}
                              onClick={() => handleQuickMark(item, 'half_day')}
                              title="Mark Half Day (09:00 - 13:30)"
                            >
                              <Clock size={14} color="#B45309" />
                              <span>Half</span>
                            </button>

                            <button
                              style={{
                                ...styles.quickBtn,
                                backgroundColor:
                                  item.attendance_status === 'on_leave'
                                    ? 'rgba(29, 78, 216, 0.12)'
                                    : '#FAF7F2',
                                borderColor:
                                  item.attendance_status === 'on_leave' ? '#1D4ED8' : 'rgba(107, 15, 42, 0.18)',
                                color: item.attendance_status === 'on_leave' ? '#1D4ED8' : '#3D2830',
                              }}
                              onClick={() => handleQuickMark(item, 'on_leave')}
                              title="Mark On Leave"
                            >
                              <Calendar size={14} color="#1D4ED8" />
                              <span>Leave</span>
                            </button>
                          </div>
                        </td>

                        {/* Actions */}
                        <td style={{ ...styles.td, textAlign: 'right' }}>
                          <div style={styles.actionBtnGroup}>
                            <button
                              style={styles.actionBtn}
                              onClick={() => openDetailedMarkModal(item)}
                              title="Detailed Timing & Remarks"
                            >
                              <Edit2 size={15} color="#6B0F2A" />
                            </button>

                            <button
                              style={styles.actionBtn}
                              onClick={() => viewEmployeeHistory(item.staff_id)}
                              title="View Monthly Attendance Profile"
                            >
                              <Eye size={15} color="#1D4ED8" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ATTENDANCE DIRECTORY & AUDIT LOG */}
      {/* ========================================================================= */}
      {activeTab === 'directory' && (
        <div style={styles.tableCard}>
          <div style={styles.filterBar}>
            {/* Search */}
            <div style={styles.searchBox}>
              <Search size={16} color="#6E5860" />
              <input
                type="text"
                placeholder="Search by employee name, ID, remarks..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                style={styles.searchInput}
              />
              {searchTerm && (
                <button style={styles.clearSearchBtn} onClick={() => setSearchTerm('')}>
                  <X size={14} color="#6E5860" />
                </button>
              )}
            </div>

            {/* Department */}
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
              <option value="Food & Beverage">Food & Beverage</option>
              <option value="Kitchen">Kitchen</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Security">Security</option>
              <option value="Management">Management</option>
              <option value="Accounts">Accounts</option>
            </select>

            {/* Status */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCurrentPage(1)
              }}
              style={styles.filterSelect}
            >
              <option value="all">All Statuses</option>
              <option value="present">Present Only</option>
              <option value="absent">Absent Only</option>
              <option value="half_day">Half Day Only</option>
              <option value="on_leave">On Leave Only</option>
            </select>

            {/* Date Range */}
            <div style={styles.dateFilterGroup}>
              <span style={styles.dateLabel}>From:</span>
              <input
                type="date"
                value={startDateFilter}
                onChange={(e) => {
                  setStartDateFilter(e.target.value)
                  setCurrentPage(1)
                }}
                style={styles.dateInput}
              />
              <span style={styles.dateLabel}>To:</span>
              <input
                type="date"
                value={endDateFilter}
                onChange={(e) => {
                  setEndDateFilter(e.target.value)
                  setCurrentPage(1)
                }}
                style={styles.dateInput}
              />
            </div>

            {/* Sort Order */}
            <button
              style={styles.sortToggleBtn}
              onClick={() => setSortBy((prev) => (prev === 'date_desc' ? 'date_asc' : 'date_desc'))}
              title="Toggle sort order"
            >
              <ArrowUpDown size={15} color="#6B0F2A" />
              <span>{sortBy === 'date_desc' ? 'Newest Date' : 'Oldest Date'}</span>
            </button>
          </div>

          {/* Directory Table */}
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={styles.th}>DATE</th>
                  <th style={styles.th}>EMPLOYEE</th>
                  <th style={styles.th}>DEPARTMENT</th>
                  <th style={styles.th}>STATUS</th>
                  <th style={styles.th}>CHECK-IN / OUT</th>
                  <th style={styles.th}>HOURS</th>
                  <th style={styles.th}>REMARKS</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} style={styles.loadingCell}>
                      <div style={styles.loadingWrapper}>
                        <RefreshCw size={24} color="#6B0F2A" className="animate-spin" />
                        <span>Fetching attendance directory from PostgreSQL...</span>
                      </div>
                    </td>
                  </tr>
                ) : directoryRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={styles.emptyCell}>
                      <div style={styles.emptyWrapper}>
                        <CalendarDays size={44} color="rgba(107, 15, 42, 0.4)" />
                        <h3 style={styles.emptyTitle}>No Attendance Records Found</h3>
                        <p style={styles.emptyDesc}>No attendance logs matched your filter criteria.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  directoryRecords.map((rec) => {
                    const statusConf = STATUS_CONFIG[rec.status] || STATUS_CONFIG['present']
                    const deptConf = DEPARTMENT_CONFIG[rec.department] || DEPARTMENT_CONFIG['Other']

                    return (
                      <tr key={rec.id} style={styles.tableRow}>
                        <td style={styles.td}>
                          <span style={styles.dateGoldText}>
                            {rec.attendance_date
                              ? new Date(rec.attendance_date).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '—'}
                          </span>
                        </td>

                        <td style={styles.td}>
                          <div style={styles.staffCol}>
                            <div style={styles.avatarSmall}>
                              {(rec.full_name || 'S').substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div style={styles.staffNameText}>{rec.full_name}</div>
                              <span style={styles.empIdBadge}>{rec.employee_id}</span>
                            </div>
                          </div>
                        </td>

                        <td style={styles.td}>
                          <span
                            style={{
                              ...styles.deptBadge,
                              backgroundColor: deptConf.bg,
                              borderColor: deptConf.border,
                              color: deptConf.color,
                            }}
                          >
                            {rec.department}
                          </span>
                        </td>

                        <td style={styles.td}>
                          <span
                            style={{
                              ...styles.statusBadge,
                              backgroundColor: statusConf.bg,
                              borderColor: statusConf.border,
                              color: statusConf.color,
                            }}
                          >
                            {statusConf.label}
                          </span>
                        </td>

                        <td style={styles.td}>
                          <div style={styles.timeInfo}>
                            <span>
                              {rec.check_in_time || '—'} → {rec.check_out_time || '—'}
                            </span>
                            {rec.is_late && (
                              <span style={styles.lateAlertBadge}>Late ({rec.late_minutes}m)</span>
                            )}
                          </div>
                        </td>

                        <td style={styles.td}>
                          <strong style={{ color: '#231419' }}>{rec.total_hours || 0} hrs</strong>
                        </td>

                        <td style={styles.td}>
                          <span style={styles.remarksText}>{rec.remarks || '—'}</span>
                        </td>

                        <td style={{ ...styles.td, textAlign: 'right' }}>
                          <div style={styles.actionBtnGroup}>
                            <button
                              style={styles.actionBtn}
                              onClick={() => viewEmployeeHistory(rec.staff_id)}
                              title="View Monthly Attendance Profile"
                            >
                              <Eye size={15} color="#1D4ED8" />
                            </button>

                            <button
                              style={styles.actionBtn}
                              onClick={() => openDirectoryEditModal(rec)}
                              title="Edit Attendance Entry"
                            >
                              <Edit2 size={15} color="#B45309" />
                            </button>

                            <button
                              style={{ ...styles.actionBtn, borderColor: 'rgba(185, 28, 28, 0.28)' }}
                              onClick={() => setDeletingRecord(rec)}
                              title="Delete Record"
                            >
                              <Trash2 size={15} color="#B91C1C" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalDirectoryCount > pageSize && (
            <div style={styles.paginationFooter}>
              <span style={styles.pageInfoText}>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, totalDirectoryCount)} of {totalDirectoryCount} records
              </span>

              <div style={styles.paginationControls}>
                <button
                  style={styles.pageNavBtn}
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                  <span>Prev</span>
                </button>

                <span style={styles.pageNumberBadge}>
                  Page {currentPage} of {totalPages}
                </span>

                <button
                  style={styles.pageNavBtn}
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ATTENDANCE REPORTS & ANALYTICS */}
      {/* ========================================================================= */}
      {activeTab === 'reports' && (
        <div style={styles.reportsContainer}>
          <div style={styles.reportsHeaderCard}>
            <div style={styles.reportControls}>
              <div style={styles.periodBtnGroup}>
                <span style={styles.periodLabel}>Report Format:</span>
                <button
                  style={{
                    ...styles.periodBtn,
                    ...(reportType === 'daily' ? styles.periodBtnActive : {}),
                  }}
                  onClick={() => setReportType('daily')}
                >
                  Daily Attendance
                </button>
                <button
                  style={{
                    ...styles.periodBtn,
                    ...(reportType === 'monthly' ? styles.periodBtnActive : {}),
                  }}
                  onClick={() => setReportType('monthly')}
                >
                  Monthly Department Summary
                </button>
              </div>

              {reportType === 'monthly' && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    value={reportMonth}
                    onChange={(e) => setReportMonth(parseInt(e.target.value, 10))}
                    style={styles.filterSelect}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                      <option key={m} value={m}>
                        {new Date(2026, m - 1, 1).toLocaleString('default', { month: 'long' })}
                      </option>
                    ))}
                  </select>

                  <select
                    value={reportYear}
                    onChange={(e) => setReportYear(parseInt(e.target.value, 10))}
                    style={styles.filterSelect}
                  >
                    {[2025, 2026, 2027].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button style={styles.printReportBtn} onClick={() => setIsPrintModalOpen(true)}>
                <Printer size={16} />
                <span>Print Official Report</span>
              </button>
            </div>
          </div>

          {/* Monthly Report Table */}
          {reportType === 'monthly' && reportsData && (
            <div style={styles.tableCard}>
              <div style={styles.reportTableTitleRow}>
                <FileSpreadsheet size={18} color="#6B0F2A" />
                <h3 style={styles.reportTableTitle}>
                  Monthly Employee Attendance Summary (
                  {new Date(reportsData.year, reportsData.month - 1, 1).toLocaleString('default', {
                    month: 'long',
                    year: 'numeric',
                  })}
                  )
                </h3>
              </div>

              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.tableHeadRow}>
                      <th style={styles.th}>EMPLOYEE</th>
                      <th style={styles.th}>DEPARTMENT</th>
                      <th style={styles.th}>PRESENT</th>
                      <th style={styles.th}>ABSENT</th>
                      <th style={styles.th}>HALF DAY</th>
                      <th style={styles.th}>LEAVE</th>
                      <th style={styles.th}>LATE ARRIVALS</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>TOTAL HOURS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportLoading ? (
                      <tr>
                        <td colSpan={8} style={styles.loadingCell}>
                          <RefreshCw size={22} color="#6B0F2A" className="animate-spin" />
                        </td>
                      </tr>
                    ) : reportsData.records.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={styles.emptyCell}>
                          No staff records logged for this month.
                        </td>
                      </tr>
                    ) : (
                      reportsData.records.map((r) => (
                        <tr key={r.staff_id} style={styles.tableRow}>
                          <td style={styles.td}>
                            <strong>{r.full_name}</strong>
                            <div style={{ fontSize: '11px', color: '#6E5860' }}>{r.employee_id}</div>
                          </td>
                          <td style={styles.td}>{r.department}</td>
                          <td style={styles.td}>
                            <span style={{ color: '#15803D', fontWeight: '800' }}>{r.present_days} d</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#B91C1C', fontWeight: '800' }}>{r.absent_days} d</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#B45309', fontWeight: '800' }}>{r.half_days} d</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#1D4ED8', fontWeight: '800' }}>{r.leave_days} d</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#C2410C', fontWeight: '800' }}>{r.late_days} d</span>
                          </td>
                          <td style={{ ...styles.td, textAlign: 'right' }}>
                            <strong style={{ color: '#6B0F2A' }}>{r.total_hours} hrs</strong>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: MARK / EDIT ATTENDANCE DETAILS */}
      {/* ========================================================================= */}
      {isMarkModalOpen && modalTargetStaff && (
        <div style={styles.modalOverlay} onClick={() => setIsMarkModalOpen(false)}>
          <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={styles.modalIconBox}>
                  <Clock size={22} color="#6B0F2A" />
                </div>
                <div>
                  <h2 style={styles.modalTitle}>
                    {editingAttendanceId ? 'Edit Attendance Record' : 'Record Employee Attendance'}
                  </h2>
                  <p style={styles.modalSubtitle}>
                    {modalTargetStaff.full_name} ({modalTargetStaff.employee_id || `ID #${modalTargetStaff.staff_id}`}) •{' '}
                    {modalTargetStaff.department}
                  </p>
                </div>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setIsMarkModalOpen(false)}>
                <X size={20} color="#6E5860" />
              </button>
            </div>

            <form onSubmit={handleModalFormSubmit} style={styles.modalForm}>
              {/* Row 1: Date & Status */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Attendance Date</label>
                  <input
                    type="date"
                    value={formData.attendanceDate}
                    onChange={(e) => setFormData({ ...formData, attendanceDate: e.target.value })}
                    style={styles.formInput}
                  />
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>
                    Status <span style={styles.reqStar}>*</span>
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="half_day">Half Day</option>
                    <option value="on_leave">On Approved Leave</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Check-in Time & Check-out Time */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Check-In Time</label>
                  <input
                    type="time"
                    value={formData.checkInTime}
                    onChange={(e) => setFormData({ ...formData, checkInTime: e.target.value })}
                    style={styles.formInput}
                  />
                  <span style={styles.hintSubText}>Morning shift starts 09:00 AM (15m grace)</span>
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Check-Out Time</label>
                  <input
                    type="time"
                    value={formData.checkOutTime}
                    onChange={(e) => setFormData({ ...formData, checkOutTime: e.target.value })}
                    style={styles.formInput}
                  />
                  {formErrors.checkOutTime && (
                    <span style={styles.errorText}>{formErrors.checkOutTime}</span>
                  )}
                </div>
              </div>

              {/* Row 3: Remarks */}
              <div style={styles.formGroupFull}>
                <label style={styles.formLabel}>Duty Remarks & Exceptions</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Approved half-day for family emergency, late due to transit delay..."
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  style={styles.formTextarea}
                />
              </div>

              {/* Modal Actions */}
              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.modalCancelBtn}
                  onClick={() => setIsMarkModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.modalSubmitBtn} disabled={formSubmitting}>
                  {formSubmitting ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      <span>Saving to PostgreSQL...</span>
                    </>
                  ) : (
                    <span>{editingAttendanceId ? 'Save Changes' : 'Record Attendance'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: EMPLOYEE MONTHLY ATTENDANCE PROFILE */}
      {/* ========================================================================= */}
      {isEmployeeProfileModalOpen && (
        <div style={styles.modalOverlay} onClick={() => setIsEmployeeProfileModalOpen(false)}>
          <div style={styles.profileModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={styles.modalIconBox}>
                  <CalendarDays size={22} color="#6B0F2A" />
                </div>
                <div>
                  <h2 style={styles.modalTitle}>Employee Monthly Attendance Profile</h2>
                  <p style={styles.modalSubtitle}>GITA DEVI HOTEL — Individual Attendance Ledger</p>
                </div>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setIsEmployeeProfileModalOpen(false)}>
                <X size={20} color="#6E5860" />
              </button>
            </div>

            <div style={styles.profileContent}>
              {employeeProfileLoading || !employeeProfileData ? (
                <div style={styles.loadingCell}>
                  <RefreshCw size={24} color="#6B0F2A" className="animate-spin" />
                  <p style={{ marginTop: '10px', color: '#6E5860' }}>Loading monthly attendance profile...</p>
                </div>
              ) : (
                <div>
                  {/* Hero Card */}
                  <div style={styles.profileHero}>
                    <div style={styles.profileHeroAvatar}>
                      {(employeeProfileData.staff?.full_name || 'S').substring(0, 2).toUpperCase()}
                    </div>
                    <div style={styles.profileHeroInfo}>
                      <div style={styles.profileHeroName}>{employeeProfileData.staff?.full_name}</div>
                      <div style={styles.profileHeroRole}>
                        <span>{employeeProfileData.staff?.employee_id}</span>
                        <span>•</span>
                        <span style={{ color: '#6B0F2A', fontWeight: '700' }}>{employeeProfileData.staff?.designation}</span>
                        <span>•</span>
                        <span style={{ color: '#1D4ED8', fontWeight: '600' }}>{employeeProfileData.staff?.department}</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Metric Strip */}
                  <div style={styles.profileStatsRow}>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>PRESENT</span>
                      <strong style={{ color: '#15803D', fontSize: '18px' }}>
                        {employeeProfileData.presentDays} days
                      </strong>
                    </div>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>ABSENT</span>
                      <strong style={{ color: '#B91C1C', fontSize: '18px' }}>
                        {employeeProfileData.absentDays} days
                      </strong>
                    </div>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>HALF DAY</span>
                      <strong style={{ color: '#B45309', fontSize: '18px' }}>
                        {employeeProfileData.halfDays} days
                      </strong>
                    </div>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>LEAVE</span>
                      <strong style={{ color: '#1D4ED8', fontSize: '18px' }}>
                        {employeeProfileData.leaveDays} days
                      </strong>
                    </div>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>LATE DAYS</span>
                      <strong style={{ color: '#C2410C', fontSize: '18px' }}>
                        {employeeProfileData.lateDays} days
                      </strong>
                    </div>
                    <div style={styles.statMetricPill}>
                      <span style={styles.statMetricLabel}>TOTAL HOURS</span>
                      <strong style={{ color: '#6B0F2A', fontSize: '18px' }}>
                        {employeeProfileData.totalWorkingHours} hrs
                      </strong>
                    </div>
                  </div>

                  {/* Monthly Daily Log Table */}
                  <h4 style={styles.sectionTitle}>
                    DAILY LOG FOR {new Date(employeeProfileData.year, employeeProfileData.month - 1, 1).toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </h4>

                  <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                    <table style={styles.table}>
                      <thead>
                        <tr style={styles.tableHeadRow}>
                          <th style={styles.th}>DATE</th>
                          <th style={styles.th}>STATUS</th>
                          <th style={styles.th}>IN / OUT TIMES</th>
                          <th style={styles.th}>LATE</th>
                          <th style={styles.th}>HOURS</th>
                          <th style={styles.th}>REMARKS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {employeeProfileData.records.length === 0 ? (
                          <tr>
                            <td colSpan={6} style={styles.emptyCell}>
                              No daily logs found for this employee in the selected month.
                            </td>
                          </tr>
                        ) : (
                          employeeProfileData.records.map((r) => {
                            const conf = STATUS_CONFIG[r.status] || STATUS_CONFIG['present']
                            return (
                              <tr key={r.id} style={styles.tableRow}>
                                <td style={styles.td}>
                                  {new Date(r.attendance_date).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                  })}
                                </td>
                                <td style={styles.td}>
                                  <span
                                    style={{
                                      ...styles.statusBadge,
                                      backgroundColor: conf.bg,
                                      color: conf.color,
                                    }}
                                  >
                                    {conf.label}
                                  </span>
                                </td>
                                <td style={styles.td}>
                                  {r.check_in_time || '—'} → {r.check_out_time || '—'}
                                </td>
                                <td style={styles.td}>
                                  {r.is_late ? (
                                    <span style={{ color: '#C2410C', fontWeight: '700' }}>
                                      Yes ({r.late_minutes}m)
                                    </span>
                                  ) : (
                                    <span style={{ color: '#6E5860' }}>No</span>
                                  )}
                                </td>
                                <td style={styles.td}>
                                  <strong>{r.total_hours} hrs</strong>
                                </td>
                                <td style={styles.td}>
                                  <span style={styles.remarksText}>{r.remarks || '—'}</span>
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
                    <button
                      style={styles.modalCancelBtn}
                      onClick={() => setIsEmployeeProfileModalOpen(false)}
                    >
                      Close Profile
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: DELETE CONFIRMATION */}
      {/* ========================================================================= */}
      {deletingRecord && (
        <div style={styles.modalOverlay} onClick={() => setDeletingRecord(null)}>
          <div style={styles.confirmModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.confirmIconBox}>
              <AlertCircle size={32} color="#B91C1C" />
            </div>
            <h2 style={styles.confirmTitle}>Confirm Attendance Deletion</h2>
            <p style={styles.confirmText}>
              Are you sure you want to delete the attendance log for{' '}
              <strong style={{ color: '#6B0F2A' }}>{deletingRecord.full_name}</strong> on{' '}
              <strong style={{ color: '#6B0F2A' }}>
                {new Date(deletingRecord.attendance_date).toLocaleDateString('en-IN')}
              </strong>?
            </p>
            <p style={styles.confirmWarning}>
              ⚠️ This will remove the audit entry from the PostgreSQL database ledger.
            </p>

            <div style={styles.confirmActions}>
              <button style={styles.modalCancelBtn} onClick={() => setDeletingRecord(null)}>
                Cancel
              </button>
              <button style={styles.confirmDeleteBtn} onClick={confirmDeleteAttendance}>
                Yes, Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: PRINTABLE OFFICIAL ATTENDANCE REGISTER */}
      {/* ========================================================================= */}
      {isPrintModalOpen && (
        <div style={styles.modalOverlay} onClick={() => setIsPrintModalOpen(false)}>
          <div style={styles.printModalBox} onClick={(e) => e.stopPropagation()} ref={printAreaRef}>
            <div style={styles.printActionBar} className="no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Printer size={18} color="#FAF7F2" />
                <span style={styles.printActionTitle}>Official Hotel Attendance Register</span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button style={styles.printTriggerBtn} onClick={triggerBrowserPrint}>
                  <Printer size={16} />
                  <span>Print / Save as PDF</span>
                </button>
                <button style={styles.modalCloseBtn} onClick={() => setIsPrintModalOpen(false)}>
                  <X size={20} color="#F3E5D0" />
                </button>
              </div>
            </div>

            <div style={styles.printablePaper} className="printable-content">
              {/* Hotel Luxury Brand Header */}
              <div style={styles.paperHeader}>
                <div style={styles.paperBrandLeft}>
                  <HotelLogo size={44} showText={false} />
                  <div>
                    <h1 style={styles.paperHotelTitle}>GITA DEVI HOTEL</h1>
                    <p style={styles.paperHotelSubtitle}>Luxury Palace & Hospitality Management</p>
                    <p style={styles.paperAddress}>Station Road, Main Civil Lines, Bihar, India</p>
                  </div>
                </div>

                <div style={styles.paperDocRight}>
                  <div style={styles.paperDocBadge}>STAFF ATTENDANCE REGISTER</div>
                  <div style={styles.paperMetaRow}>
                    <span>Date Issued:</span>
                    <strong>{new Date().toLocaleDateString('en-IN')}</strong>
                  </div>
                  <div style={styles.paperMetaRow}>
                    <span>Roster Date:</span>
                    <strong>{selectedDate}</strong>
                  </div>
                </div>
              </div>

              <div style={styles.paperDivider} />

              {/* Summary Strip on Paper */}
              <div style={styles.paperSummaryStrip}>
                <div style={styles.paperSummaryCol}>
                  <span>Total Staff:</span>
                  <strong>{stats.totalActiveStaff}</strong>
                </div>
                <div style={styles.paperSummaryCol}>
                  <span>Present Today:</span>
                  <strong style={{ color: '#15803d' }}>{stats.presentCount}</strong>
                </div>
                <div style={styles.paperSummaryCol}>
                  <span>Absent:</span>
                  <strong style={{ color: '#b91c1c' }}>{stats.absentCount}</strong>
                </div>
                <div style={styles.paperSummaryCol}>
                  <span>Late Arrivals:</span>
                  <strong>{stats.lateCount}</strong>
                </div>
                <div style={styles.paperSummaryCol}>
                  <span>Turnout Rate:</span>
                  <strong>{stats.attendanceRate}%</strong>
                </div>
              </div>

              {/* Attendance Table on Paper */}
              <table style={styles.paperTable}>
                <thead>
                  <tr>
                    <th style={styles.paperTh}>Emp ID</th>
                    <th style={styles.paperTh}>Full Name</th>
                    <th style={styles.paperTh}>Department</th>
                    <th style={styles.paperTh}>Shift</th>
                    <th style={styles.paperTh}>Status</th>
                    <th style={styles.paperTh}>In Time</th>
                    <th style={styles.paperTh}>Out Time</th>
                    <th style={styles.paperTh}>Late</th>
                    <th style={styles.paperTh}>Total Hrs</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyRoster.map((item) => (
                    <tr key={item.staff_id}>
                      <td style={styles.paperTd}>{item.employee_id}</td>
                      <td style={styles.paperTd}>
                        <strong>{item.full_name}</strong>
                      </td>
                      <td style={styles.paperTd}>{item.department}</td>
                      <td style={styles.paperTd}>{item.shift || 'Morning'}</td>
                      <td style={styles.paperTd}>
                        {(item.attendance_status || 'Unmarked').toUpperCase()}
                      </td>
                      <td style={styles.paperTd}>{item.check_in_time || '—'}</td>
                      <td style={styles.paperTd}>{item.check_out_time || '—'}</td>
                      <td style={styles.paperTd}>{item.is_late ? `Yes (${item.late_minutes}m)` : 'No'}</td>
                      <td style={styles.paperTd}>{item.total_hours || 0} hrs</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Signatures */}
              <div style={styles.paperSignaturesRow}>
                <div style={styles.signatureCol}>
                  <div style={styles.sigLine} />
                  <span style={styles.sigLabel}>Timekeeper / Attendance Officer</span>
                </div>
                <div style={styles.signatureCol}>
                  <div style={styles.sigLine} />
                  <span style={styles.sigLabel}>HR / Personnel Manager</span>
                </div>
                <div style={styles.signatureCol}>
                  <div style={styles.sigLine} />
                  <span style={styles.sigLabel}>General Manager Approval</span>
                </div>
              </div>

              <div style={styles.paperFooter}>
                <span>
                  Official Personnel Attendance Record • GITA DEVI HOTEL ERP • Property of Management.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// =========================================================================
// ROYAL BURGUNDY & OFF-WHITE STYLES
// =========================================================================
const styles = {
  container: {
    padding: '24px 32px',
    backgroundColor: '#FAF7F2',
    minHeight: '100vh',
    color: '#231419',
    fontFamily: "'Inter', sans-serif",
  },
  toast: {
    position: 'fixed',
    top: '24px',
    right: '24px',
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px 22px',
    borderRadius: '10px',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '600',
    boxShadow: '0 10px 25px rgba(74, 9, 27, 0.25)',
    border: '1px solid',
  },
  toastText: {
    letterSpacing: '0.3px',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '26px 30px',
    borderRadius: '18px',
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 55%, #4A091B 100%)',
    border: '1px solid rgba(243, 229, 208, 0.3)',
    boxShadow: '0 16px 32px rgba(74, 9, 27, 0.28)',
    marginBottom: '26px',
    flexWrap: 'wrap',
    gap: '20px',
  },
  badgeRow: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center',
    marginBottom: '8px',
  },
  liveBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    borderRadius: '100px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#FAF7F2',
    letterSpacing: '0.5px',
  },
  livePulse: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: '#34D399',
  },
  royalPill: {
    display: 'inline-block',
    padding: '4px 10px',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    borderRadius: '100px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#F3E5D0',
    letterSpacing: '0.5px',
  },
  title: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#FAF7F2',
    margin: '0 0 6px 0',
    letterSpacing: '-0.3px',
  },
  subtitle: {
    fontSize: '14px',
    color: '#F3E5D0',
    margin: 0,
    maxWidth: '680px',
    lineHeight: '1.5',
  },
  actionButtons: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    borderRadius: '10px',
    color: '#FAF7F2',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  printReportBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    border: 'none',
    borderRadius: '10px',
    color: '#6B0F2A',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 4px 14px rgba(42, 4, 15, 0.25)',
    transition: 'all 0.2s',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '16px',
    marginBottom: '20px',
  },
  deptStripCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '14px',
    padding: '14px 20px',
    marginBottom: '20px',
    boxShadow: '0 4px 16px rgba(74, 9, 27, 0.05)',
  },
  deptStripHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
    flexWrap: 'wrap',
    gap: '6px',
  },
  deptStripTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
  },
  deptStripSub: {
    fontSize: '11px',
    color: '#6E5860',
  },
  deptPillsRow: {
    display: 'flex',
    gap: '10px',
    overflowX: 'auto',
    paddingBottom: '4px',
  },
  deptPill: {
    borderRadius: '8px',
    border: '1px solid',
    padding: '8px 12px',
    minWidth: '150px',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  deptPillStats: {
    display: 'flex',
    gap: '8px',
    fontSize: '11px',
    fontWeight: '700',
  },
  tabNavRow: {
    display: 'flex',
    gap: '10px',
    marginBottom: '16px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.16)',
    paddingBottom: '8px',
  },
  tabNavBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    backgroundColor: 'transparent',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: '#6E5860',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  tabNavBtnActive: {
    color: '#6B0F2A',
    borderBottomColor: '#6B0F2A',
    fontWeight: '800',
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '14px',
    overflow: 'hidden',
    boxShadow: '0 6px 24px rgba(74, 9, 27, 0.06)',
  },
  rosterFilterBar: {
    padding: '16px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    flexWrap: 'wrap',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    backgroundColor: '#FAF7F2',
  },
  dateNavGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    padding: '4px 8px',
  },
  dateNavLabel: {
    fontSize: '11px',
    color: '#6E5860',
    fontWeight: '700',
    marginRight: '2px',
  },
  dateStepBtn: {
    padding: '4px',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#6B0F2A',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
  },
  rosterDateInput: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
    outline: 'none',
  },
  todayBtn: {
    padding: '3px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    borderRadius: '4px',
    color: '#6B0F2A',
    fontSize: '11px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  filterBar: {
    padding: '16px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    backgroundColor: '#FAF7F2',
  },
  searchBox: {
    flex: '1 1 240px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    padding: '8px 12px',
  },
  searchInput: {
    width: '100%',
    backgroundColor: 'transparent',
    border: 'none',
    outline: 'none',
    color: '#231419',
    fontSize: '13px',
  },
  clearSearchBtn: {
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
    display: 'flex',
  },
  filterSelect: {
    padding: '8px 12px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    fontWeight: '600',
    outline: 'none',
    cursor: 'pointer',
  },
  dateFilterGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '8px',
    padding: '6px 10px',
  },
  dateLabel: {
    fontSize: '11px',
    color: '#6E5860',
    fontWeight: '600',
  },
  dateInput: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#231419',
    fontSize: '12px',
    outline: 'none',
  },
  sortToggleBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 12px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  tableWrapper: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
    fontSize: '13px',
  },
  tableHeadRow: {
    backgroundColor: '#FAF7F2',
    borderBottom: '1px solid rgba(107, 15, 42, 0.18)',
  },
  th: {
    padding: '14px 16px',
    fontSize: '11px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
  },
  tableRow: {
    borderBottom: '1px solid rgba(107, 15, 42, 0.08)',
    transition: 'background-color 0.15s',
  },
  td: {
    padding: '12px 16px',
    color: '#3D2830',
  },
  staffCol: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  avatarSmall: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    border: '1px solid #6B0F2A',
    color: '#6B0F2A',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '11px',
    fontWeight: '800',
    flexShrink: 0,
  },
  staffNameText: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#231419',
  },
  empIdBadge: {
    padding: '2px 6px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '4px',
    color: '#6B0F2A',
    fontSize: '11px',
    fontWeight: '700',
  },
  deptBadge: {
    display: 'inline-block',
    padding: '3px 8px',
    borderRadius: '6px',
    border: '1px solid',
    fontSize: '11px',
    fontWeight: '700',
  },
  shiftText: {
    fontSize: '11px',
    color: '#6E5860',
    marginTop: '2px',
  },
  statusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    borderRadius: '6px',
    border: '1px solid',
    fontSize: '11px',
    fontWeight: '700',
  },
  statusDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
  },
  unmarkedBadge: {
    display: 'inline-block',
    padding: '4px 8px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '6px',
    color: '#6E5860',
    fontSize: '11px',
  },
  timeInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    fontSize: '11px',
  },
  hoursTag: {
    color: '#6B0F2A',
    fontWeight: '700',
  },
  lateAlertBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '3px 8px',
    backgroundColor: 'rgba(194, 65, 12, 0.1)',
    border: '1px solid rgba(194, 65, 12, 0.28)',
    borderRadius: '6px',
    color: '#C2410C',
    fontSize: '11px',
    fontWeight: '700',
  },
  onTimeBadge: {
    display: 'inline-block',
    padding: '3px 8px',
    backgroundColor: 'rgba(21, 128, 61, 0.1)',
    borderRadius: '6px',
    color: '#15803D',
    fontSize: '11px',
    fontWeight: '700',
  },
  quickMarkGroup: {
    display: 'inline-flex',
    gap: '6px',
  },
  quickBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    padding: '5px 8px',
    borderRadius: '6px',
    border: '1px solid',
    fontSize: '11px',
    fontWeight: '700',
    cursor: 'pointer',
    color: '#3D2830',
    transition: 'all 0.15s',
  },
  actionBtnGroup: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  },
  actionBtn: {
    padding: '6px 8px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s',
  },
  remarksText: {
    fontSize: '11px',
    color: '#6E5860',
    maxWidth: '160px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    display: 'inline-block',
  },
  dateGoldText: {
    color: '#6B0F2A',
    fontWeight: '700',
    fontSize: '12px',
  },
  paginationFooter: {
    padding: '14px 20px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FAF7F2',
    borderTop: '1px solid rgba(107, 15, 42, 0.14)',
    flexWrap: 'wrap',
    gap: '12px',
  },
  pageInfoText: {
    fontSize: '12px',
    color: '#6E5860',
  },
  paginationControls: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  pageNavBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 12px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    color: '#3D2830',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  pageNumberBadge: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#6B0F2A',
    padding: '0 8px',
  },
  loadingCell: {
    padding: '60px 20px',
    textAlign: 'center',
  },
  loadingWrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
    color: '#4A353D',
    fontSize: '14px',
  },
  emptyCell: {
    padding: '60px 20px',
    textAlign: 'center',
  },
  emptyWrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
  },
  emptyTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: '6px 0 0 0',
  },
  emptyDesc: {
    fontSize: '13px',
    color: '#6E5860',
    margin: 0,
    maxWidth: '400px',
  },
  // Reports
  reportsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  reportsHeaderCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '14px',
    padding: '20px 24px',
    boxShadow: '0 4px 16px rgba(74, 9, 27, 0.05)',
  },
  reportControls: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '14px',
  },
  periodBtnGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  periodLabel: {
    fontSize: '13px',
    color: '#6E5860',
    fontWeight: '600',
  },
  periodBtn: {
    padding: '6px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '6px',
    color: '#3D2830',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  periodBtnActive: {
    backgroundColor: '#6B0F2A',
    borderColor: '#6B0F2A',
    color: '#FAF7F2',
    fontWeight: '800',
  },
  reportTableTitleRow: {
    padding: '14px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#FAF7F2',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
  },
  reportTableTitle: {
    fontSize: '13px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
    margin: 0,
  },
  // Modals
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.55)',
    backdropFilter: 'blur(5px)',
    zIndex: 9990,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
  },
  modalBox: {
    width: '100%',
    maxWidth: '560px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    borderRadius: '16px',
    boxShadow: '0 20px 50px rgba(74, 9, 27, 0.24)',
    overflow: 'hidden',
    maxHeight: '92vh',
    display: 'flex',
    flexDirection: 'column',
  },
  profileModalBox: {
    width: '100%',
    maxWidth: '720px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    borderRadius: '16px',
    boxShadow: '0 20px 50px rgba(74, 9, 27, 0.24)',
    overflow: 'hidden',
    maxHeight: '92vh',
    display: 'flex',
    flexDirection: 'column',
  },
  modalHeader: {
    padding: '20px 24px',
    backgroundColor: '#FAF7F2',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalIconBox: {
    width: '42px',
    height: '42px',
    borderRadius: '10px',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#6B0F2A',
    margin: '0 0 2px 0',
  },
  modalSubtitle: {
    fontSize: '12px',
    color: '#6E5860',
    margin: 0,
  },
  modalCloseBtn: {
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    padding: '4px',
    display: 'flex',
  },
  modalForm: {
    padding: '24px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  formRow: {
    display: 'flex',
    gap: '16px',
    flexWrap: 'wrap',
  },
  formGroupFlex1: {
    flex: '1 1 180px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  formGroupFull: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  formLabel: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#3D2830',
  },
  reqStar: {
    color: '#B91C1C',
  },
  hintSubText: {
    fontSize: '10px',
    color: '#6E5860',
  },
  formInput: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
  },
  formSelect: {
    padding: '10px 12px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
  },
  formTextarea: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    color: '#231419',
    fontSize: '13px',
    outline: 'none',
    resize: 'vertical',
  },
  errorText: {
    fontSize: '11px',
    color: '#B91C1C',
    fontWeight: '600',
  },
  modalActions: {
    marginTop: '10px',
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
  },
  modalCancelBtn: {
    padding: '10px 18px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#3D2830',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  modalSubmitBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 22px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    border: 'none',
    borderRadius: '8px',
    color: '#FAF7F2',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 4px 14px rgba(107, 15, 42, 0.25)',
  },
  // Profile Modal
  profileContent: {
    padding: '24px',
    overflowY: 'auto',
  },
  profileHero: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    padding: '16px 20px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '12px',
    marginBottom: '18px',
  },
  profileHeroAvatar: {
    width: '54px',
    height: '54px',
    borderRadius: '50%',
    backgroundColor: '#6B0F2A',
    border: '2px solid #6B0F2A',
    color: '#FAF7F2',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
    fontWeight: '900',
  },
  profileHeroInfo: {
    flex: 1,
  },
  profileHeroName: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#231419',
    margin: '0 0 4px 0',
  },
  profileHeroRole: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    color: '#4A353D',
  },
  profileStatsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))',
    gap: '10px',
    marginBottom: '20px',
  },
  statMetricPill: {
    padding: '10px 12px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '8px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    textAlign: 'center',
  },
  statMetricLabel: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#6E5860',
    letterSpacing: '0.5px',
  },
  sectionTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    margin: '0 0 10px 0',
    letterSpacing: '0.6px',
  },
  // Delete Dialog
  confirmModalBox: {
    width: '100%',
    maxWidth: '460px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(185, 28, 28, 0.35)',
    borderRadius: '16px',
    padding: '28px',
    textAlign: 'center',
    boxShadow: '0 20px 50px rgba(74, 9, 27, 0.24)',
  },
  confirmIconBox: {
    width: '60px',
    height: '60px',
    borderRadius: '50%',
    backgroundColor: 'rgba(185, 28, 28, 0.1)',
    margin: '0 auto 16px auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTitle: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#231419',
    margin: '0 0 10px 0',
  },
  confirmText: {
    fontSize: '14px',
    color: '#3D2830',
    lineHeight: '1.5',
    margin: '0 0 8px 0',
  },
  confirmWarning: {
    fontSize: '12px',
    color: '#B91C1C',
    margin: '0 0 20px 0',
    fontWeight: '600',
  },
  confirmActions: {
    display: 'flex',
    justifyContent: 'center',
    gap: '12px',
  },
  confirmDeleteBtn: {
    padding: '10px 20px',
    backgroundColor: '#B91C1C',
    border: 'none',
    borderRadius: '8px',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  // Printable Paper Layout
  printModalBox: {
    width: '100%',
    maxWidth: '820px',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    borderRadius: '12px',
    boxShadow: '0 25px 60px rgba(74, 9, 27, 0.3)',
    overflow: 'hidden',
    maxHeight: '94vh',
    display: 'flex',
    flexDirection: 'column',
  },
  printActionBar: {
    padding: '14px 20px',
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 100%)',
    borderBottom: '1px solid rgba(243, 229, 208, 0.3)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  printActionTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#FAF7F2',
  },
  printTriggerBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    border: 'none',
    borderRadius: '6px',
    color: '#6B0F2A',
    fontWeight: '800',
    fontSize: '12px',
    cursor: 'pointer',
  },
  printablePaper: {
    padding: '36px 42px',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    overflowY: 'auto',
    fontFamily: "'Inter', sans-serif",
  },
  paperHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '16px',
  },
  paperBrandLeft: {
    display: 'flex',
    gap: '16px',
    alignItems: 'flex-start',
  },
  paperHotelTitle: {
    fontSize: '22px',
    fontWeight: '900',
    color: '#6B0F2A',
    margin: '0 0 2px 0',
    letterSpacing: '0.5px',
  },
  paperHotelSubtitle: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#831434',
    margin: '0 0 4px 0',
  },
  paperAddress: {
    fontSize: '11px',
    color: '#475569',
    margin: 0,
  },
  paperDocRight: {
    textAlign: 'right',
  },
  paperDocBadge: {
    display: 'inline-block',
    padding: '5px 12px',
    backgroundColor: '#FAF7F2',
    border: '1px solid #6B0F2A',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    marginBottom: '6px',
  },
  paperMetaRow: {
    fontSize: '11px',
    color: '#475569',
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '6px',
    marginTop: '2px',
  },
  paperDivider: {
    height: '2px',
    backgroundColor: '#e2e8f0',
    margin: '16px 0 20px 0',
  },
  paperSummaryStrip: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, 1fr)',
    gap: '10px',
    padding: '12px 14px',
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    marginBottom: '20px',
  },
  paperSummaryCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    fontSize: '11px',
    color: '#475569',
  },
  paperTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '11px',
    marginBottom: '20px',
  },
  paperTh: {
    padding: '8px 10px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    color: '#334155',
    fontWeight: '700',
    textAlign: 'left',
  },
  paperTd: {
    padding: '8px 10px',
    border: '1px solid #e2e8f0',
    color: '#0f172a',
  },
  paperSignaturesRow: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: '44px',
    marginBottom: '24px',
  },
  signatureCol: {
    width: '28%',
    textAlign: 'center',
  },
  sigLine: {
    height: '1px',
    backgroundColor: '#475569',
    marginBottom: '6px',
  },
  sigLabel: {
    fontSize: '10px',
    fontWeight: '700',
    color: '#475569',
  },
  paperFooter: {
    borderTop: '1px solid #e2e8f0',
    paddingTop: '12px',
    textAlign: 'center',
    fontSize: '10px',
    color: '#64748b',
  },
}
