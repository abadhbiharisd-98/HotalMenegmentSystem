import { useState, useEffect, useRef } from 'react'
import {
  Users,
  UserCheck,
  UserX,
  IndianRupee,
  Search,
  RefreshCw,
  Plus,
  Printer,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit2,
  Trash2,
  Phone,
  Mail,
  Shield,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Building,
  Sparkles,
  Clock,
} from 'lucide-react'
import { staffAPI } from '../services/api'
import SummaryCard from '../components/dashboard/SummaryCard'
import HotelLogo from '../components/common/HotelLogo'

// Department configuration with luxury styling and icons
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

const STATUS_CONFIG = {
  active: { label: 'Active', color: '#15803D', bg: 'rgba(21, 128, 61, 0.1)', border: 'rgba(21, 128, 61, 0.28)' },
  inactive: { label: 'Inactive', color: '#6E5860', bg: 'rgba(110, 88, 96, 0.1)', border: 'rgba(110, 88, 96, 0.28)' },
  on_leave: { label: 'On Leave', color: '#B45309', bg: 'rgba(180, 83, 9, 0.1)', border: 'rgba(180, 83, 9, 0.28)' },
  terminated: { label: 'Terminated', color: '#B91C1C', bg: 'rgba(185, 28, 28, 0.1)', border: 'rgba(185, 28, 28, 0.28)' },
}

export default function Staff() {
  // Staff list & statistics
  const [staffList, setStaffList] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [stats, setStats] = useState({
    totalStaff: 0,
    activeStaff: 0,
    inactiveStaff: 0,
    onLeaveStaff: 0,
    terminatedStaff: 0,
    totalMonthlyPayroll: 0,
    departmentSummary: [],
    designationSummary: [],
    recentStaff: [],
  })

  // Loading & refresh
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(10)

  // Modals
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState(null)
  const [viewingStaff, setViewingStaff] = useState(null)
  const [deletingStaff, setDeletingStaff] = useState(null)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTargetStaff, setPrintTargetStaff] = useState(null)

  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    employeeId: '',
    email: '',
    phone: '',
    address: '',
    gender: 'Male',
    dateOfBirth: '',
    hireDate: new Date().toISOString().split('T')[0],
    department: 'Front Desk',
    designation: 'Receptionist',
    employmentType: 'Full-time',
    salary: '',
    status: 'active',
    shift: 'morning',
    emergencyContact: '',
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

  // Load staff records and dashboard statistics
  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setLoading(true)
        const [staffRes, statsRes] = await Promise.all([
          staffAPI.getStaff({
            search: searchTerm,
            department: deptFilter,
            status: statusFilter,
            sort: sortBy,
            page: currentPage,
            limit: pageSize,
          }),
          staffAPI.getStats(),
        ])

        if (isMounted) {
          const resData = staffRes.data?.data
          if (resData && Array.isArray(resData.staff)) {
            setStaffList(resData.staff)
            setTotalCount(resData.totalCount || 0)
          } else if (Array.isArray(resData)) {
            setStaffList(resData)
            setTotalCount(resData.length)
          }

          if (statsRes.data?.data) {
            setStats(statsRes.data.data)
          }
        }
      } catch (err) {
        console.error('Failed to load staff data:', err)
        if (isMounted) {
          showToast('Failed to load live staff records from PostgreSQL.', 'error')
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
  }, [refreshTrigger, searchTerm, deptFilter, statusFilter, sortBy, currentPage, pageSize])

  const handleRefresh = () => {
    setRefreshing(true)
    setRefreshTrigger((prev) => prev + 1)
  }

  // Currency Formatter
  const formatINR = (val) => {
    const num = parseFloat(val) || 0
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  // Open Add Modal
  const openAddModal = () => {
    setEditingStaff(null)
    setFormData({
      fullName: '',
      employeeId: '',
      email: '',
      phone: '',
      address: '',
      gender: 'Male',
      dateOfBirth: '',
      hireDate: new Date().toISOString().split('T')[0],
      department: 'Front Desk',
      designation: 'Receptionist',
      employmentType: 'Full-time',
      salary: '',
      status: 'active',
      shift: 'morning',
      emergencyContact: '',
    })
    setFormErrors({})
    setIsAddEditModalOpen(true)
  }

  // Open Edit Modal
  const openEditModal = (staff) => {
    setEditingStaff(staff)
    setFormData({
      fullName: staff.full_name || '',
      employeeId: staff.employee_id || '',
      email: staff.email || '',
      phone: staff.phone || '',
      address: staff.address || '',
      gender: staff.gender || 'Male',
      dateOfBirth: staff.date_of_birth
        ? new Date(staff.date_of_birth).toISOString().split('T')[0]
        : '',
      hireDate: staff.hire_date
        ? new Date(staff.hire_date).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      department: staff.department || 'Front Desk',
      designation: staff.designation || staff.position || '',
      employmentType: staff.employment_type || 'Full-time',
      salary: staff.salary || '',
      status: staff.status || 'active',
      shift: staff.shift || 'morning',
      emergencyContact: staff.emergency_contact || '',
    })
    setFormErrors({})
    setIsAddEditModalOpen(true)
  }

  // Submit Add / Edit Form
  const handleFormSubmit = async (e) => {
    e.preventDefault()

    const errors = {}
    if (!formData.fullName.trim()) errors.fullName = 'Full Name is required.'
    if (!formData.department.trim()) errors.department = 'Department is required.'
    if (!formData.designation.trim()) errors.designation = 'Designation is required.'

    if (formData.salary !== '' && formData.salary !== null) {
      const numSal = parseFloat(formData.salary)
      if (isNaN(numSal) || numSal < 0) {
        errors.salary = 'Salary must be a non-negative number.'
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors)
      return
    }

    try {
      setFormSubmitting(true)
      const payload = {
        fullName: formData.fullName.trim(),
        employeeId: formData.employeeId ? formData.employeeId.trim().toUpperCase() : undefined,
        email: formData.email ? formData.email.trim().toLowerCase() : undefined,
        phone: formData.phone ? formData.phone.trim() : undefined,
        address: formData.address ? formData.address.trim() : undefined,
        gender: formData.gender,
        dateOfBirth: formData.dateOfBirth || null,
        hireDate: formData.hireDate,
        department: formData.department.trim(),
        designation: formData.designation.trim(),
        employmentType: formData.employmentType,
        salary: formData.salary ? parseFloat(formData.salary) : 0,
        status: formData.status,
        shift: formData.shift,
        emergencyContact: formData.emergencyContact ? formData.emergencyContact.trim() : undefined,
      }

      if (editingStaff) {
        await staffAPI.updateStaff(editingStaff.id, payload)
        showToast(`Staff member "${formData.fullName}" updated successfully.`)
      } else {
        const res = await staffAPI.createStaff(payload)
        const empId = res.data?.data?.employee_id || ''
        showToast(`Staff registered successfully! Employee ID: ${empId}`)
      }

      setIsAddEditModalOpen(false)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Staff form submission error:', err)
      const msg = err.response?.data?.message || err.message || 'Operation failed.'
      showToast(msg, 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  // Toggle Staff Active/Inactive Status
  const handleToggleStatus = async (staff) => {
    try {
      const res = await staffAPI.toggleStatus(staff.id)
      const updated = res.data?.data
      showToast(`Status for ${staff.full_name} updated to ${updated?.status?.toUpperCase()}.`)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Toggle status error:', err)
      const msg = err.response?.data?.message || err.message || 'Failed to update status.'
      showToast(msg, 'error')
    }
  }

  // Confirm Delete
  const confirmDeleteStaff = async () => {
    if (!deletingStaff) return
    try {
      await staffAPI.deleteStaff(deletingStaff.id)
      showToast(`Staff member "${deletingStaff.full_name}" deleted safely.`)
      setDeletingStaff(null)
      setRefreshTrigger((prev) => prev + 1)
    } catch (err) {
      console.error('Delete staff error:', err)
      const msg = err.response?.data?.message || err.message || 'Failed to delete staff record.'
      showToast(msg, 'error')
    }
  }

  // Open Print Modal for Staff ID Badge or Profile Folio
  const openPrintModal = (staff) => {
    setPrintTargetStaff(staff)
    setIsPrintModalOpen(true)
  }

  const triggerBrowserPrint = () => {
    window.print()
  }

  const totalPages = Math.ceil(totalCount / pageSize) || 1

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
              POSTGRESQL LIVE STAFF DIRECTORY
            </span>
            <span style={styles.royalPill}>HUMAN CAPITAL & PAYROLL</span>
          </div>
          <h1 style={styles.title}>Staff & Human Resource Management</h1>
          <p style={styles.subtitle}>
            Register hotel employees, configure work shifts, monitor departmental staffing levels, and maintain employee audit folios.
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

          <button style={styles.primaryBtn} onClick={openAddModal}>
            <Plus size={18} color="#6B0F2A" />
            <span>Register New Staff</span>
          </button>
        </div>
      </div>

      {/* Top 4 KPI Summary Cards */}
      <div style={styles.kpiGrid}>
        <SummaryCard
          title="TOTAL STAFF"
          value={stats.totalStaff}
          subtitle="Registered employees"
          icon={Users}
          badge="Headcount"
          badgeColor="#6B0F2A"
          badgeBg="rgba(107, 15, 42, 0.1)"
          iconColor="#6B0F2A"
          loading={loading}
          delay={0}
        />
        <SummaryCard
          title="ACTIVE PERSONNEL"
          value={stats.activeStaff}
          subtitle={`${stats.inactiveStaff + stats.onLeaveStaff} inactive or on-leave`}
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
          title="INACTIVE / ON LEAVE"
          value={stats.inactiveStaff + stats.onLeaveStaff}
          subtitle={`${stats.onLeaveStaff} on approved leave`}
          icon={UserX}
          badge="Off Duty"
          badgeColor="#B45309"
          badgeBg="rgba(180, 83, 9, 0.1)"
          iconColor="#B45309"
          gradient="linear-gradient(135deg, #D97706 0%, #B45309 100%)"
          loading={loading}
          delay={200}
        />
        <SummaryCard
          title="MONTHLY PAYROLL"
          value={formatINR(stats.totalMonthlyPayroll)}
          subtitle="Basic salary commitments"
          icon={IndianRupee}
          badge="Operational Opex"
          badgeColor="#1D4ED8"
          badgeBg="rgba(29, 78, 216, 0.1)"
          iconColor="#1D4ED8"
          gradient="linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)"
          loading={loading}
          delay={300}
        />
      </div>

      {/* Department Staffing Distribution Strip */}
      <div style={styles.departmentStripCard}>
        <div style={styles.stripHeader}>
          <div style={styles.stripTitleGroup}>
            <Building size={18} color="#6B0F2A" />
            <span style={styles.stripTitle}>DEPARTMENTAL STAFFING ALLOCATION</span>
          </div>
          <span style={styles.stripSub}>Aggregated from active hotel departments</span>
        </div>

        <div style={styles.deptGrid}>
          {stats.departmentSummary.length === 0 ? (
            <div style={styles.emptyDeptText}>No departmental data registered yet.</div>
          ) : (
            stats.departmentSummary.map((dept) => {
              const conf = DEPARTMENT_CONFIG[dept.department] || DEPARTMENT_CONFIG['Other']
              return (
                <div
                  key={dept.department}
                  style={{
                    ...styles.deptMiniCard,
                    backgroundColor: conf.bg,
                    borderColor: conf.border,
                  }}
                >
                  <div style={styles.deptMiniTop}>
                    <span style={{ ...styles.deptMiniName, color: conf.color }}>{dept.department}</span>
                    <span style={styles.deptMiniPct}>{dept.percentage}%</span>
                  </div>
                  <div style={styles.deptMiniCount}>{dept.count} personnel</div>
                  <div style={styles.deptMiniPayroll}>Payroll: {formatINR(dept.totalPayroll)}</div>
                  <div style={styles.progressBarTrack}>
                    <div
                      style={{
                        ...styles.progressBarFill,
                        width: `${Math.min(100, Math.max(4, dept.percentage))}%`,
                        backgroundColor: conf.color,
                      }}
                    />
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Recently Added Staff Banner */}
      {stats.recentStaff && stats.recentStaff.length > 0 && (
        <div style={styles.recentBannerCard}>
          <div style={styles.recentBannerHeader}>
            <Sparkles size={16} color="#6B0F2A" />
            <span style={styles.recentBannerTitle}>RECENTLY ONBOARDED PERSONNEL:</span>
          </div>
          <div style={styles.recentPillRow}>
            {stats.recentStaff.map((st) => (
              <div
                key={st.id}
                style={styles.recentPill}
                onClick={() => setViewingStaff(st)}
                title="Click to view full profile"
              >
                <div style={styles.recentAvatarSmall}>
                  {(st.full_name || 'S').substring(0, 2).toUpperCase()}
                </div>
                <div style={styles.recentPillText}>
                  <strong style={{ color: '#231419' }}>{st.full_name}</strong>
                  <span style={{ color: '#6B0F2A' }}>
                    {st.employee_id} • {st.designation}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Staff Directory Main Card */}
      <div style={styles.tableCard}>
        {/* Controls Bar: Search & Filters */}
        <div style={styles.filterBar}>
          {/* Search Box */}
          <div style={styles.searchBox}>
            <Search size={18} color="#6E5860" />
            <input
              type="text"
              placeholder="Search by name, employee ID, mobile, designation..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setCurrentPage(1)
              }}
              style={styles.searchInput}
            />
            {searchTerm && (
              <button style={styles.clearSearchBtn} onClick={() => setSearchTerm('')}>
                <X size={15} color="#6E5860" />
              </button>
            )}
          </div>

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
            <option value="Food & Beverage">Food & Beverage</option>
            <option value="Kitchen">Kitchen</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Security">Security</option>
            <option value="Management">Management</option>
            <option value="Accounts">Accounts</option>
            <option value="Other">Other</option>
          </select>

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
            <option value="active">Active Only</option>
            <option value="inactive">Inactive</option>
            <option value="on_leave">On Leave</option>
            <option value="terminated">Terminated</option>
          </select>

          {/* Sort By */}
          <button
            style={styles.sortToggleBtn}
            onClick={() => setSortBy((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            title="Toggle sorting order"
          >
            <ArrowUpDown size={15} color="#6B0F2A" />
            <span>{sortBy === 'newest' ? 'Newest First' : 'Oldest First'}</span>
          </button>
        </div>

        {/* Directory Table */}
        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeadRow}>
                <th style={styles.th}>EMPLOYEE ID</th>
                <th style={styles.th}>PERSONNEL INFO</th>
                <th style={styles.th}>DEPARTMENT</th>
                <th style={styles.th}>DESIGNATION & SHIFT</th>
                <th style={styles.th}>MONTHLY SALARY</th>
                <th style={styles.th}>JOINING DATE</th>
                <th style={styles.th}>STATUS</th>
                <th style={{ ...styles.th, textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={styles.loadingCell}>
                    <div style={styles.loadingWrapper}>
                      <RefreshCw size={24} color="#6B0F2A" className="animate-spin" />
                      <span>Fetching live PostgreSQL employee records...</span>
                    </div>
                  </td>
                </tr>
              ) : staffList.length === 0 ? (
                <tr>
                  <td colSpan={8} style={styles.emptyCell}>
                    <div style={styles.emptyWrapper}>
                      <Users size={44} color="rgba(107, 15, 42, 0.4)" />
                      <h3 style={styles.emptyTitle}>No Staff Records Found</h3>
                      <p style={styles.emptyDesc}>
                        {searchTerm || deptFilter !== 'all' || statusFilter !== 'all'
                          ? 'No staff members matched your filter criteria.'
                          : 'No hotel employees registered in the PostgreSQL database yet.'}
                      </p>
                      <button style={styles.emptyAddBtn} onClick={openAddModal}>
                        <Plus size={16} /> Register First Staff Member
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                staffList.map((st) => {
                  const deptConf = DEPARTMENT_CONFIG[st.department] || DEPARTMENT_CONFIG['Other']
                  const statusConf = STATUS_CONFIG[st.status] || STATUS_CONFIG['active']

                  return (
                    <tr key={st.id} style={styles.tableRow}>
                      <td style={styles.td}>
                        <span style={styles.empIdBadge}>{st.employee_id || `STF-#${st.id}`}</span>
                      </td>

                      <td style={styles.td}>
                        <div style={styles.staffInfoCol}>
                          <div style={styles.avatarCircle}>
                            {(st.full_name || 'S').substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div style={styles.staffNameText}>{st.full_name}</div>
                            <div style={styles.contactSubText}>
                              {st.phone && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Phone size={10} color="#6E5860" /> {st.phone}
                                </span>
                              )}
                              {st.email && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Mail size={10} color="#6E5860" /> {st.email}
                                </span>
                              )}
                            </div>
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
                          {st.department}
                        </span>
                      </td>

                      <td style={styles.td}>
                        <div style={styles.desigTitle}>{st.designation || st.position || 'Staff'}</div>
                        <div style={styles.shiftSubText}>
                          <Clock size={10} color="#6E5860" /> Shift:{' '}
                          <span style={{ textTransform: 'capitalize' }}>{st.shift || 'Morning'}</span>
                        </div>
                      </td>

                      <td style={styles.td}>
                        <span style={styles.salaryGold}>{formatINR(st.salary)}</span>
                      </td>

                      <td style={styles.td}>
                        <span style={styles.dateText}>
                          {st.hire_date
                            ? new Date(st.hire_date).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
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
                          <span
                            style={{
                              ...styles.statusDot,
                              backgroundColor: statusConf.color,
                            }}
                          />
                          {statusConf.label}
                        </span>
                      </td>

                      <td style={{ ...styles.td, textAlign: 'right' }}>
                        <div style={styles.actionBtnGroup}>
                          <button
                            style={styles.actionBtn}
                            onClick={() => setViewingStaff(st)}
                            title="View Full Profile"
                          >
                            <Eye size={15} color="#1D4ED8" />
                          </button>

                          <button
                            style={styles.actionBtn}
                            onClick={() => openPrintModal(st)}
                            title="Print Staff ID Card / Folio"
                          >
                            <Printer size={15} color="#6B0F2A" />
                          </button>

                          <button
                            style={styles.actionBtn}
                            onClick={() => openEditModal(st)}
                            title="Edit Staff Information"
                          >
                            <Edit2 size={15} color="#B45309" />
                          </button>

                          <button
                            style={{
                              ...styles.actionBtn,
                              borderColor:
                                st.status === 'active'
                                  ? 'rgba(180, 83, 9, 0.35)'
                                  : 'rgba(21, 128, 61, 0.35)',
                            }}
                            onClick={() => handleToggleStatus(st)}
                            title={st.status === 'active' ? 'Deactivate Staff' : 'Activate Staff'}
                          >
                            {st.status === 'active' ? (
                              <UserX size={15} color="#B45309" />
                            ) : (
                              <UserCheck size={15} color="#15803D" />
                            )}
                          </button>

                          <button
                            style={{ ...styles.actionBtn, borderColor: 'rgba(185, 28, 28, 0.28)' }}
                            onClick={() => setDeletingStaff(st)}
                            title="Delete Staff"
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

        {/* Pagination Footer */}
        {totalCount > pageSize && (
          <div style={styles.paginationFooter}>
            <span style={styles.pageInfoText}>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, totalCount)} of {totalCount} staff members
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

      {/* ========================================================================= */}
      {/* MODAL 1: REGISTER / EDIT STAFF */}
      {/* ========================================================================= */}
      {isAddEditModalOpen && (
        <div style={styles.modalOverlay} onClick={() => setIsAddEditModalOpen(false)}>
          <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={styles.modalIconBox}>
                  <Users size={22} color="#6B0F2A" />
                </div>
                <div>
                  <h2 style={styles.modalTitle}>
                    {editingStaff ? `Edit Personnel: ${editingStaff.full_name}` : 'Register New Staff Member'}
                  </h2>
                  <p style={styles.modalSubtitle}>GITA DEVI HOTEL — Human Resource Ledger</p>
                </div>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setIsAddEditModalOpen(false)}>
                <X size={20} color="#6E5860" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} style={styles.modalForm}>
              {/* Row 1: Full Name & Employee ID */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex2}>
                  <label style={styles.formLabel}>
                    Full Legal Name <span style={styles.reqStar}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Kumar Sharma"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    style={{
                      ...styles.formInput,
                      borderColor: formErrors.fullName ? '#B91C1C' : 'rgba(107, 15, 42, 0.24)',
                    }}
                  />
                  {formErrors.fullName && <span style={styles.errorText}>{formErrors.fullName}</span>}
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>
                    Employee ID <span style={styles.optTag}>(Auto if blank)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. EMP-001"
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    style={styles.formInput}
                  />
                </div>
              </div>

              {/* Row 2: Department, Designation & Shift */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>
                    Department <span style={styles.reqStar}>*</span>
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="Front Desk">Front Desk</option>
                    <option value="Housekeeping">Housekeeping</option>
                    <option value="Food & Beverage">Food & Beverage</option>
                    <option value="Kitchen">Kitchen</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Security">Security</option>
                    <option value="Management">Management</option>
                    <option value="Accounts">Accounts</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>
                    Designation / Title <span style={styles.reqStar}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Receptionist, Chef, Supervisor"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    style={{
                      ...styles.formInput,
                      borderColor: formErrors.designation ? '#B91C1C' : 'rgba(107, 15, 42, 0.24)',
                    }}
                  />
                  {formErrors.designation && <span style={styles.errorText}>{formErrors.designation}</span>}
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Work Shift</label>
                  <select
                    value={formData.shift}
                    onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="morning">Morning Shift</option>
                    <option value="evening">Evening Shift</option>
                    <option value="night">Night Shift</option>
                    <option value="rotational">Rotational Shift</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Salary, Employment Type & Account Status */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Monthly Basic Salary (INR)</label>
                  <div style={styles.inputPrefixWrapper}>
                    <span style={styles.inputPrefix}>₹</span>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      placeholder="e.g. 25000"
                      value={formData.salary}
                      onChange={(e) => setFormData({ ...formData, salary: e.target.value })}
                      style={styles.formInputPrefixed}
                    />
                  </div>
                  {formErrors.salary && <span style={styles.errorText}>{formErrors.salary}</span>}
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Employment Type</label>
                  <select
                    value={formData.employmentType}
                    onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="Full-time">Full-time Regular</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contractual</option>
                    <option value="Intern">Internship / Trainee</option>
                  </select>
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Account Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="active">Active Duty</option>
                    <option value="inactive">Inactive</option>
                    <option value="on_leave">On Approved Leave</option>
                    <option value="terminated">Terminated / Resigned</option>
                  </select>
                </div>
              </div>

              {/* Row 4: Phone & Email */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Mobile Number</label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 98765 43210"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    style={styles.formInput}
                  />
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. rajesh.staff@gitadevihotel.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    style={styles.formInput}
                  />
                </div>
              </div>

              {/* Row 5: Gender, DOB, Joining Date */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    style={styles.formSelect}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Date of Birth</label>
                  <input
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    style={styles.formInput}
                  />
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Joining / Hire Date</label>
                  <input
                    type="date"
                    value={formData.hireDate}
                    onChange={(e) => setFormData({ ...formData, hireDate: e.target.value })}
                    style={styles.formInput}
                  />
                </div>
              </div>

              {/* Row 6: Address & Emergency Contact */}
              <div style={styles.formRow}>
                <div style={styles.formGroupFlex2}>
                  <label style={styles.formLabel}>Residential Address</label>
                  <input
                    type="text"
                    placeholder="e.g. Flat 302, Royal Enclave, Civil Lines, Patna"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    style={styles.formInput}
                  />
                </div>

                <div style={styles.formGroupFlex1}>
                  <label style={styles.formLabel}>Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="e.g. Father: +91 9988776655"
                    value={formData.emergencyContact}
                    onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                    style={styles.formInput}
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.modalCancelBtn}
                  onClick={() => setIsAddEditModalOpen(false)}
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
                    <span>{editingStaff ? 'Save Changes' : 'Register Staff Member'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: VIEW COMPLETE STAFF PROFILE */}
      {/* ========================================================================= */}
      {viewingStaff && (
        <div style={styles.modalOverlay} onClick={() => setViewingStaff(null)}>
          <div style={styles.profileModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={styles.modalIconBox}>
                  <Users size={22} color="#6B0F2A" />
                </div>
                <div>
                  <h2 style={styles.modalTitle}>Employee Personnel Folio</h2>
                  <p style={styles.modalSubtitle}>GITA DEVI HOTEL — Human Resources Official Record</p>
                </div>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setViewingStaff(null)}>
                <X size={20} color="#6E5860" />
              </button>
            </div>

            <div style={styles.profileContent}>
              {/* Profile Top Hero Banner */}
              <div style={styles.profileHero}>
                <div style={styles.profileHeroAvatar}>
                  {(viewingStaff.full_name || 'S').substring(0, 2).toUpperCase()}
                </div>
                <div style={styles.profileHeroInfo}>
                  <div style={styles.profileHeroName}>{viewingStaff.full_name}</div>
                  <div style={styles.profileHeroRole}>
                    <span style={styles.profileEmpBadge}>{viewingStaff.employee_id || `ID #${viewingStaff.id}`}</span>
                    <span>•</span>
                    <span style={{ color: '#6B0F2A', fontWeight: '700' }}>{viewingStaff.designation || viewingStaff.position}</span>
                    <span>•</span>
                    <span style={{ color: '#1D4ED8', fontWeight: '600' }}>{viewingStaff.department}</span>
                  </div>
                </div>
                <div style={styles.profileHeroStatus}>
                  <span
                    style={{
                      ...styles.statusBadge,
                      backgroundColor: STATUS_CONFIG[viewingStaff.status]?.bg,
                      borderColor: STATUS_CONFIG[viewingStaff.status]?.border,
                      color: STATUS_CONFIG[viewingStaff.status]?.color,
                    }}
                  >
                    {STATUS_CONFIG[viewingStaff.status]?.label || viewingStaff.status}
                  </span>
                </div>
              </div>

              {/* Profile Details Grid */}
              <div style={styles.profileGrid}>
                {/* Employment Section */}
                <div style={styles.profileSectionCard}>
                  <div style={styles.profileSectionTitle}>
                    <Briefcase size={15} color="#6B0F2A" />
                    <span>EMPLOYMENT DETAILS</span>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Department:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.department}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Designation:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.designation || viewingStaff.position}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Employment Type:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.employment_type || 'Full-time'}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Work Shift:</span>
                    <strong style={{ ...styles.profileItemVal, textTransform: 'capitalize' }}>
                      {viewingStaff.shift || 'Morning'}
                    </strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Date of Joining:</span>
                    <strong style={styles.profileItemVal}>
                      {viewingStaff.hire_date
                        ? new Date(viewingStaff.hire_date).toLocaleDateString('en-IN', {
                            weekday: 'short',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })
                        : '—'}
                    </strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Monthly Basic Salary:</span>
                    <strong style={{ ...styles.profileItemVal, color: '#6B0F2A', fontSize: '15px' }}>
                      {formatINR(viewingStaff.salary)}
                    </strong>
                  </div>
                </div>

                {/* Personal Section */}
                <div style={styles.profileSectionCard}>
                  <div style={styles.profileSectionTitle}>
                    <Shield size={15} color="#6B0F2A" />
                    <span>CONTACT & IDENTITY</span>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Phone Number:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.phone || 'Not registered'}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Email Address:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.email || 'Not registered'}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Gender:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.gender || 'Male'}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Date of Birth:</span>
                    <strong style={styles.profileItemVal}>
                      {viewingStaff.date_of_birth
                        ? new Date(viewingStaff.date_of_birth).toLocaleDateString('en-IN')
                        : '—'}
                    </strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Address:</span>
                    <strong style={styles.profileItemVal}>{viewingStaff.address || '—'}</strong>
                  </div>
                  <div style={styles.profileItemRow}>
                    <span style={styles.profileItemKey}>Emergency Contact:</span>
                    <strong style={{ ...styles.profileItemVal, color: '#B91C1C' }}>
                      {viewingStaff.emergency_contact || 'None'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Profile Modal Footer Actions */}
              <div style={styles.profileActions}>
                <button
                  style={styles.printIdCardBtn}
                  onClick={() => {
                    setViewingStaff(null)
                    openPrintModal(viewingStaff)
                  }}
                >
                  <Printer size={16} />
                  <span>Print Staff ID Badge</span>
                </button>
                <button style={styles.modalCancelBtn} onClick={() => setViewingStaff(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: DELETE CONFIRMATION */}
      {/* ========================================================================= */}
      {deletingStaff && (
        <div style={styles.modalOverlay} onClick={() => setDeletingStaff(null)}>
          <div style={styles.confirmModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.confirmIconBox}>
              <AlertCircle size={32} color="#B91C1C" />
            </div>
            <h2 style={styles.confirmTitle}>Confirm Staff Record Deletion</h2>
            <p style={styles.confirmText}>
              Are you sure you want to delete staff member{' '}
              <strong style={{ color: '#6B0F2A' }}>"{deletingStaff.full_name}"</strong>{' '}
              ({deletingStaff.employee_id || `ID #${deletingStaff.id}`})?
            </p>
            <p style={styles.confirmWarning}>
              ⚠️ This will permanently remove their employment profile from the PostgreSQL database ledger.
            </p>

            <div style={styles.confirmActions}>
              <button style={styles.modalCancelBtn} onClick={() => setDeletingStaff(null)}>
                Cancel
              </button>
              <button style={styles.confirmDeleteBtn} onClick={confirmDeleteStaff}>
                Yes, Delete Staff Member
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: PRINTABLE STAFF IDENTITY BADGE & FOLIO */}
      {/* ========================================================================= */}
      {isPrintModalOpen && printTargetStaff && (
        <div style={styles.modalOverlay} onClick={() => setIsPrintModalOpen(false)}>
          <div style={styles.printModalBox} onClick={(e) => e.stopPropagation()} ref={printAreaRef}>
            {/* Action Bar (Hidden during paper print) */}
            <div style={styles.printActionBar} className="no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Printer size={18} color="#FAF7F2" />
                <span style={styles.printActionTitle}>
                  Official Personnel ID Card & Folio — {printTargetStaff.full_name}
                </span>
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

            {/* Printable Paper Document */}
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
                  <div style={styles.paperDocBadge}>STAFF IDENTITY FOLIO</div>
                  <div style={styles.paperMetaRow}>
                    <span>Generated:</span>
                    <strong>{new Date().toLocaleDateString('en-IN')}</strong>
                  </div>
                  <div style={styles.paperMetaRow}>
                    <span>Status:</span>
                    <strong>{(printTargetStaff.status || 'Active').toUpperCase()}</strong>
                  </div>
                </div>
              </div>

              <div style={styles.paperDivider} />

              {/* ID Badge Card Visual Representation */}
              <div style={styles.paperIdCard}>
                <div style={styles.idCardHeader}>
                  <span>GITA DEVI HOTEL • OFFICIAL STAFF BADGE</span>
                </div>
                <div style={styles.idCardBody}>
                  <div style={styles.idCardAvatarBox}>
                    <div style={styles.idCardAvatar}>
                      {(printTargetStaff.full_name || 'S').substring(0, 2).toUpperCase()}
                    </div>
                    <span style={styles.idCardEmpNum}>
                      {printTargetStaff.employee_id || `STF-#${printTargetStaff.id}`}
                    </span>
                  </div>

                  <div style={styles.idCardDetails}>
                    <h3 style={styles.idCardName}>{printTargetStaff.full_name}</h3>
                    <p style={styles.idCardTitle}>
                      {printTargetStaff.designation || printTargetStaff.position}
                    </p>
                    <p style={styles.idCardDept}>Department: {printTargetStaff.department}</p>
                    <div style={styles.idCardInfoGrid}>
                      <div>
                        <span>Work Shift:</span> <strong>{printTargetStaff.shift || 'Morning'}</strong>
                      </div>
                      <div>
                        <span>Joined:</span>{' '}
                        <strong>
                          {printTargetStaff.hire_date
                            ? new Date(printTargetStaff.hire_date).toLocaleDateString('en-IN')
                            : '—'}
                        </strong>
                      </div>
                      <div>
                        <span>Phone:</span> <strong>{printTargetStaff.phone || '—'}</strong>
                      </div>
                      <div>
                        <span>Emergency:</span> <strong>{printTargetStaff.emergency_contact || '—'}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Full Employment Table */}
              <h4 style={styles.paperSectionTitle}>COMPLETE EMPLOYMENT AUDIT RECORD</h4>
              <table style={styles.paperTable}>
                <tbody>
                  <tr>
                    <td style={styles.paperTh}>Employee ID:</td>
                    <td style={styles.paperTd}>
                      <strong>{printTargetStaff.employee_id || `STF-#${printTargetStaff.id}`}</strong>
                    </td>
                    <td style={styles.paperTh}>Department:</td>
                    <td style={styles.paperTd}>{printTargetStaff.department}</td>
                  </tr>
                  <tr>
                    <td style={styles.paperTh}>Designation / Role:</td>
                    <td style={styles.paperTd}>
                      {printTargetStaff.designation || printTargetStaff.position}
                    </td>
                    <td style={styles.paperTh}>Employment Type:</td>
                    <td style={styles.paperTd}>{printTargetStaff.employment_type || 'Full-time'}</td>
                  </tr>
                  <tr>
                    <td style={styles.paperTh}>Monthly Basic Salary:</td>
                    <td style={styles.paperTd}>
                      <strong>{formatINR(printTargetStaff.salary)}</strong>
                    </td>
                    <td style={styles.paperTh}>Work Shift:</td>
                    <td style={styles.paperTd}>{printTargetStaff.shift || 'Morning'}</td>
                  </tr>
                  <tr>
                    <td style={styles.paperTh}>Phone:</td>
                    <td style={styles.paperTd}>{printTargetStaff.phone || '—'}</td>
                    <td style={styles.paperTh}>Email:</td>
                    <td style={styles.paperTd}>{printTargetStaff.email || '—'}</td>
                  </tr>
                  <tr>
                    <td style={styles.paperTh}>Residential Address:</td>
                    <td colSpan={3} style={styles.paperTd}>
                      {printTargetStaff.address || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.paperTh}>Emergency Contact:</td>
                    <td colSpan={3} style={styles.paperTd}>
                      {printTargetStaff.emergency_contact || '—'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Signatures */}
              <div style={styles.paperSignaturesRow}>
                <div style={styles.signatureCol}>
                  <div style={styles.sigLine} />
                  <span style={styles.sigLabel}>Employee Signature</span>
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

              {/* Paper Footer */}
              <div style={styles.paperFooter}>
                <span>
                  Official Personnel Record • GITA DEVI HOTEL ERP • Property of Management.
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
  primaryBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 20px',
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
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '18px',
    marginBottom: '24px',
  },
  departmentStripCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '14px',
    padding: '20px 24px',
    marginBottom: '20px',
    boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)',
  },
  stripHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px',
    flexWrap: 'wrap',
    gap: '8px',
  },
  stripTitleGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  stripTitle: {
    fontSize: '13px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.8px',
  },
  stripSub: {
    fontSize: '12px',
    color: '#6E5860',
  },
  deptGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
    gap: '12px',
  },
  emptyDeptText: {
    color: '#6E5860',
    fontSize: '13px',
    gridColumn: '1 / -1',
  },
  deptMiniCard: {
    borderRadius: '10px',
    border: '1px solid',
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  deptMiniTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deptMiniName: {
    fontSize: '12px',
    fontWeight: '700',
  },
  deptMiniPct: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#231419',
  },
  deptMiniCount: {
    fontSize: '15px',
    fontWeight: '800',
    color: '#231419',
    marginTop: '2px',
  },
  deptMiniPayroll: {
    fontSize: '11px',
    color: '#4A353D',
    marginBottom: '6px',
  },
  progressBarTrack: {
    width: '100%',
    height: '4px',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: '2px',
    transition: 'width 0.4s ease',
  },
  recentBannerCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '12px',
    padding: '12px 20px',
    marginBottom: '24px',
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap',
    boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)',
  },
  recentBannerHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  recentBannerTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
  },
  recentPillRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap',
  },
  recentPill: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 12px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  recentAvatarSmall: {
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    backgroundColor: '#6B0F2A',
    border: '1px solid #6B0F2A',
    color: '#FAF7F2',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '10px',
    fontWeight: '800',
  },
  recentPillText: {
    display: 'flex',
    flexDirection: 'column',
    fontSize: '11px',
    lineHeight: '1.2',
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '14px',
    overflow: 'hidden',
    boxShadow: '0 6px 24px rgba(74, 9, 27, 0.06)',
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
    flex: '1 1 260px',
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
    padding: '14px 16px',
    color: '#3D2830',
  },
  empIdBadge: {
    padding: '4px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
  },
  staffInfoCol: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  avatarCircle: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    border: '1px solid rgba(107, 15, 42, 0.3)',
    color: '#6B0F2A',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    fontWeight: '800',
    flexShrink: 0,
  },
  staffNameText: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#231419',
  },
  contactSubText: {
    display: 'flex',
    gap: '10px',
    fontSize: '11px',
    color: '#6E5860',
    marginTop: '2px',
  },
  deptBadge: {
    display: 'inline-block',
    padding: '4px 10px',
    borderRadius: '6px',
    border: '1px solid',
    fontSize: '11px',
    fontWeight: '700',
  },
  desigTitle: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#231419',
  },
  shiftSubText: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '11px',
    color: '#6E5860',
    marginTop: '2px',
  },
  salaryGold: {
    color: '#6B0F2A',
    fontSize: '13px',
    fontWeight: '700',
  },
  dateText: {
    fontSize: '12px',
    color: '#6E5860',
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
  emptyAddBtn: {
    marginTop: '12px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    border: 'none',
    borderRadius: '8px',
    color: '#FAF7F2',
    fontWeight: '700',
    cursor: 'pointer',
    fontSize: '12px',
  },
  // Modal Styles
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
    maxWidth: '740px',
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
    maxWidth: '680px',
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
  formGroupFlex2: {
    flex: '2 1 280px',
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
  optTag: {
    color: '#6E5860',
    fontSize: '11px',
    fontWeight: 'normal',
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
  inputPrefixWrapper: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '8px',
    overflow: 'hidden',
  },
  inputPrefix: {
    padding: '0 12px',
    color: '#6B0F2A',
    fontWeight: '800',
    fontSize: '14px',
  },
  formInputPrefixed: {
    width: '100%',
    padding: '10px 12px',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#231419',
    fontSize: '14px',
    fontWeight: '700',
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
    gap: '18px',
    padding: '18px 22px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '12px',
    marginBottom: '20px',
    flexWrap: 'wrap',
  },
  profileHeroAvatar: {
    width: '64px',
    height: '64px',
    borderRadius: '50%',
    backgroundColor: '#6B0F2A',
    border: '2px solid #6B0F2A',
    color: '#FAF7F2',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '22px',
    fontWeight: '900',
  },
  profileHeroInfo: {
    flex: 1,
  },
  profileHeroName: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#231419',
    margin: '0 0 4px 0',
  },
  profileHeroRole: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    color: '#4A353D',
  },
  profileEmpBadge: {
    padding: '2px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.1)',
    border: '1px solid rgba(107, 15, 42, 0.28)',
    borderRadius: '4px',
    color: '#6B0F2A',
    fontWeight: '700',
    fontSize: '11px',
  },
  profileHeroStatus: {
    display: 'flex',
    alignItems: 'center',
  },
  profileGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
    gap: '18px',
    marginBottom: '20px',
  },
  profileSectionCard: {
    padding: '16px 20px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    borderRadius: '10px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  profileSectionTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    paddingBottom: '8px',
  },
  profileItemRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '12px',
  },
  profileItemKey: {
    color: '#6E5860',
    fontWeight: '500',
  },
  profileItemVal: {
    color: '#231419',
    fontWeight: '600',
    textAlign: 'right',
  },
  profileActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
  },
  printIdCardBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    borderRadius: '8px',
    color: '#6B0F2A',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  // Confirm Delete Dialog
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
  paperIdCard: {
    border: '2px solid #6B0F2A',
    borderRadius: '10px',
    overflow: 'hidden',
    backgroundColor: '#FAF7F2',
    marginBottom: '24px',
  },
  idCardHeader: {
    backgroundColor: '#6B0F2A',
    color: '#FAF7F2',
    padding: '8px 16px',
    fontSize: '11px',
    fontWeight: '800',
    letterSpacing: '1px',
    textAlign: 'center',
  },
  idCardBody: {
    padding: '20px 24px',
    display: 'flex',
    gap: '24px',
    alignItems: 'center',
  },
  idCardAvatarBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
  },
  idCardAvatar: {
    width: '74px',
    height: '74px',
    borderRadius: '50%',
    backgroundColor: '#FFFFFF',
    border: '2px solid #6B0F2A',
    color: '#6B0F2A',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '24px',
    fontWeight: '900',
  },
  idCardEmpNum: {
    padding: '2px 8px',
    backgroundColor: '#6B0F2A',
    color: '#FAF7F2',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '800',
  },
  idCardDetails: {
    flex: 1,
  },
  idCardName: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#0f172a',
    margin: '0 0 2px 0',
  },
  idCardTitle: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: '0 0 4px 0',
  },
  idCardDept: {
    fontSize: '12px',
    color: '#475569',
    margin: '0 0 10px 0',
  },
  idCardInfoGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
    fontSize: '11px',
    color: '#334155',
  },
  paperSectionTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#6B0F2A',
    margin: '20px 0 10px 0',
    letterSpacing: '0.5px',
  },
  paperTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '11px',
    marginBottom: '20px',
  },
  paperTh: {
    padding: '8px 12px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    color: '#334155',
    fontWeight: '700',
    width: '22%',
  },
  paperTd: {
    padding: '8px 12px',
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
