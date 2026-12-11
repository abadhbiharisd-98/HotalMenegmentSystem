import { useState, useEffect, useMemo } from 'react'
import {
  LogIn,
  LogOut,
  Key,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  BedDouble,
  IndianRupee,
  FileText,
  X,
  ShieldCheck,
  Eye,
  DoorOpen,
  CalendarCheck,
  UserPlus,
  Receipt,
} from 'lucide-react'
import { checkInOutAPI, guestAPI, roomAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import SummaryCard from '../components/dashboard/SummaryCard'

export default function CheckInOut() {
  const { hasPermission } = useAuth()
  const canCheckIn = hasPermission('check_in_out', 'CREATE')
  const canCheckOut = hasPermission('check_in_out', 'EDIT')

  // Navigation / Tabs: 'active' (in-house), 'eligible' (pending check-ins), 'history'
  const [activeTab, setActiveTab] = useState('active')

  // Data states
  const [activeStays, setActiveStays] = useState([])
  const [eligibleReservations, setEligibleReservations] = useState([])
  const [historyRecords, setHistoryRecords] = useState([])
  const [guestsList, setGuestsList] = useState([])
  const [roomsList, setRoomsList] = useState([])
  const [summaryMetrics, setSummaryMetrics] = useState({
    activeStays: 0,
    todayCheckIns: 0,
    todayCheckOuts: 0,
    pendingArrivals: 0,
  })

  // Loading & Refreshing states
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('')
  const [historyStatusFilter, setHistoryStatusFilter] = useState('all')

  // Modals state
  const [checkInModalData, setCheckInModalData] = useState(null) // reservation obj
  const [checkOutModalData, setCheckOutModalData] = useState(null) // stay obj
  const [checkOutFolio, setCheckOutFolio] = useState(null)
  const [folioLoading, setFolioLoading] = useState(false)
  const [viewFolioData, setViewFolioData] = useState(null) // stay obj
  const [viewFolioDetails, setViewFolioDetails] = useState(null)
  const [walkInModalOpen, setWalkInModalOpen] = useState(false)

  // Form states for Check-in Modal
  const [checkInForm, setCheckInForm] = useState({
    roomKeyStatus: 'issued',
    keyNumber: '',
    idVerified: true,
    notes: '',
  })
  const [checkInSubmitting, setCheckInSubmitting] = useState(false)

  // Form states for Walk-in Check-in Modal
  const tomorrowDefault = new Date()
  tomorrowDefault.setDate(tomorrowDefault.getDate() + 1)
  const tomorrowIso = tomorrowDefault.toISOString().split('T')[0]

  const [walkInForm, setWalkInForm] = useState({
    guestMode: 'existing',
    guestId: '',
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    idType: 'Aadhar Card',
    idNumber: '',
    address: '',
    nationality: 'Indian',
    roomId: '',
    checkOutDate: tomorrowIso,
    numberOfGuests: 1,
    advanceAmount: '',
    paymentMethod: 'cash',
    roomKeyStatus: 'issued',
    keyNumber: '',
    notes: '',
  })
  const [walkInSubmitting, setWalkInSubmitting] = useState(false)

  // Form states for Check-out Modal
  const [checkOutForm, setCheckOutForm] = useState({
    roomKeyStatus: 'returned',
    settleBalance: true,
    settleAmount: '',
    paymentMethod: 'cash',
    notes: '',
  })
  const [checkOutSubmitting, setCheckOutSubmitting] = useState(false)

  // Toast feedback
  const [toast, setToast] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4500)
  }

  // Fetch all live data from backend
  useEffect(() => {
    let isMounted = true

    async function loadData() {
      try {
        const [staysRes, eligibleRes, historyRes, summaryRes, guestsRes, roomsRes] = await Promise.all([
          checkInOutAPI.getActiveStays(),
          checkInOutAPI.getEligible(),
          checkInOutAPI.getHistory(),
          checkInOutAPI.getSummary(),
          guestAPI.getGuests().catch(() => ({ data: [] })),
          roomAPI.getRooms().catch(() => ({ data: [] })),
        ])

        if (isMounted) {
          setActiveStays(staysRes?.data || [])
          setEligibleReservations(eligibleRes?.data || [])
          setHistoryRecords(historyRes?.data || [])
          setGuestsList(guestsRes?.data || [])
          setRoomsList(roomsRes?.data || [])
          setSummaryMetrics(
            summaryRes?.data || {
              activeStays: 0,
              todayCheckIns: 0,
              todayCheckOuts: 0,
              pendingArrivals: 0,
            }
          )
        }
      } catch (err) {
        if (isMounted) {
          showToast(err.message || 'Failed to load check-in/out records from server.', 'error')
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

  // Filtered Active Stays
  const filteredActiveStays = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return activeStays
    return activeStays.filter((stay) => {
      const name = `${stay.first_name || ''} ${stay.last_name || ''}`.toLowerCase()
      return (
        name.includes(q) ||
        (stay.phone || '').toLowerCase().includes(q) ||
        (stay.room_number || '').toLowerCase().includes(q) ||
        String(stay.reservation_id) === q ||
        String(stay.id) === q
      )
    })
  }, [activeStays, searchTerm])

  // Filtered Eligible Reservations
  const filteredEligible = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return eligibleReservations
    return eligibleReservations.filter((res) => {
      const name = `${res.first_name || ''} ${res.last_name || ''}`.toLowerCase()
      return (
        name.includes(q) ||
        (res.phone || '').toLowerCase().includes(q) ||
        (res.room_number || '').toLowerCase().includes(q) ||
        String(res.id) === q
      )
    })
  }, [eligibleReservations, searchTerm])

  // Filtered History
  const filteredHistory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return historyRecords.filter((rec) => {
      const name = `${rec.first_name || ''} ${rec.last_name || ''}`.toLowerCase()
      const matchesSearch =
        !q ||
        name.includes(q) ||
        (rec.phone || '').toLowerCase().includes(q) ||
        (rec.room_number || '').toLowerCase().includes(q) ||
        String(rec.reservation_id) === q ||
        String(rec.id) === q

      const matchesStatus =
        historyStatusFilter === 'all' || rec.stay_status === historyStatusFilter

      return matchesSearch && matchesStatus
    })
  }, [historyRecords, searchTerm, historyStatusFilter])

  // Check-in Modal Handlers
  const openCheckInModal = (reservation) => {
    if (!canCheckIn) {
      showToast('Permission denied: You do not have permission to perform check-in.', 'error')
      return
    }
    if (reservation.room_status !== 'available') {
      showToast(
        `Room #${reservation.room_number} is currently '${reservation.room_status}'. Only available rooms can be checked in.`,
        'error'
      )
      return
    }
    setCheckInModalData(reservation)
    setCheckInForm({
      roomKeyStatus: 'issued',
      keyNumber: `KEY-${reservation.room_number}`,
      idVerified: true,
      notes: reservation.special_requests ? `Requests: ${reservation.special_requests}` : '',
    })
  }

  // Walk-in Check-in Handlers
  const openWalkInModal = () => {
    if (!canCheckIn) {
      showToast('Permission denied: You do not have permission to perform check-in.', 'error')
      return
    }
    const firstAvailableRoom = roomsList.find((r) => r.status === 'available')
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)

    setWalkInForm({
      guestMode: guestsList.length > 0 ? 'existing' : 'new',
      guestId: guestsList[0]?.id ? String(guestsList[0].id) : '',
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      idType: 'Aadhar Card',
      idNumber: '',
      address: '',
      nationality: 'Indian',
      roomId: firstAvailableRoom ? String(firstAvailableRoom.id) : '',
      checkOutDate: tomorrow.toISOString().split('T')[0],
      numberOfGuests: 1,
      advanceAmount: '',
      paymentMethod: 'cash',
      roomKeyStatus: 'issued',
      keyNumber: firstAvailableRoom ? `KEY-${firstAvailableRoom.room_number}` : '',
      notes: '',
    })
    setWalkInModalOpen(true)
  }

  const walkInSelectedRoom = useMemo(
    () => roomsList.find((r) => String(r.id) === String(walkInForm.roomId)) || null,
    [roomsList, walkInForm.roomId]
  )

  const walkInEstimatedTotal = useMemo(() => {
    if (!walkInSelectedRoom || !walkInForm.checkOutDate) return { nights: 0, total: 0 }
    const todayStr = new Date().toISOString().slice(0, 10)
    if (walkInForm.checkOutDate <= todayStr) return { nights: 0, total: 0 }
    const nights = Math.max(
      1,
      Math.ceil((new Date(walkInForm.checkOutDate) - new Date(todayStr)) / (1000 * 60 * 60 * 24))
    )
    return { nights, total: nights * parseFloat(walkInSelectedRoom.price_per_night || 0) }
  }, [walkInSelectedRoom, walkInForm.checkOutDate])

  const handleConfirmWalkIn = async (e) => {
    e.preventDefault()
    if (!walkInForm.roomId) {
      showToast('Please select an available room for walk-in check-in.', 'error')
      return
    }
    if (!walkInSelectedRoom || walkInSelectedRoom.status !== 'available') {
      showToast('Selected room is not available for check-in.', 'error')
      return
    }
    const todayStr = new Date().toISOString().slice(0, 10)
    if (!walkInForm.checkOutDate || walkInForm.checkOutDate <= todayStr) {
      showToast('Check-out date must be strictly after today.', 'error')
      return
    }

    const advVal = walkInForm.advanceAmount !== '' ? Number(walkInForm.advanceAmount) : 0
    if (!Number.isFinite(advVal) || advVal < 0) {
      showToast('Advance payment cannot be negative.', 'error')
      return
    }
    if (advVal > walkInEstimatedTotal.total) {
      showToast(
        `Advance payment (₹${advVal.toFixed(2)}) cannot exceed estimated stay charges (₹${walkInEstimatedTotal.total.toFixed(2)}).`,
        'error'
      )
      return
    }

    const payload = {
      roomId: parseInt(walkInForm.roomId, 10),
      checkOutDate: walkInForm.checkOutDate,
      numberOfGuests: parseInt(walkInForm.numberOfGuests, 10) || 1,
      advanceAmount: advVal,
      paymentMethod: walkInForm.paymentMethod,
      roomKeyStatus: walkInForm.roomKeyStatus,
      notes: [
        walkInForm.keyNumber ? `Key: ${walkInForm.keyNumber}` : null,
        walkInForm.notes.trim() || null,
      ]
        .filter(Boolean)
        .join(' | '),
    }

    if (walkInForm.guestMode === 'existing') {
      if (!walkInForm.guestId) {
        showToast('Please select a guest profile or switch to New Guest.', 'error')
        return
      }
      payload.guestId = parseInt(walkInForm.guestId, 10)
    } else {
      if (!walkInForm.firstName.trim() || !walkInForm.lastName.trim() || !walkInForm.phone.trim() || !walkInForm.idNumber.trim()) {
        showToast('First Name, Last Name, Phone, and ID Number are required for walk-in guest.', 'error')
        return
      }
      payload.guest = {
        firstName: walkInForm.firstName.trim(),
        lastName: walkInForm.lastName.trim(),
        phone: walkInForm.phone.trim(),
        email: walkInForm.email.trim() || null,
        idType: walkInForm.idType,
        idNumber: walkInForm.idNumber.trim(),
        address: walkInForm.address.trim() || null,
        nationality: walkInForm.nationality.trim() || 'Indian',
      }
    }

    setWalkInSubmitting(true)
    try {
      await checkInOutAPI.walkInCheckIn(payload)
      showToast(`Walk-in guest checked into Room #${walkInSelectedRoom.room_number} successfully!`, 'success')
      setWalkInModalOpen(false)
      setActiveTab('active')
      handleRefresh()
    } catch (err) {
      showToast(err.message || 'Walk-in check-in failed.', 'error')
    } finally {
      setWalkInSubmitting(false)
    }
  }

  const handleConfirmCheckIn = async (e) => {
    e.preventDefault()
    if (!checkInModalData) return
    if (!checkInForm.idVerified) {
      showToast('Please confirm guest identity verification before proceeding.', 'error')
      return
    }
    if (checkInModalData.room_status !== 'available') {
      showToast(
        `Cannot check in: Room #${checkInModalData.room_number} is currently '${checkInModalData.room_status}'.`,
        'error'
      )
      return
    }

    setCheckInSubmitting(true)
    try {
      const payload = {
        reservationId: checkInModalData.id,
        roomKeyStatus: checkInForm.roomKeyStatus,
        notes: [
          checkInForm.keyNumber ? `Key: ${checkInForm.keyNumber}` : null,
          checkInForm.notes.trim() || null,
        ]
          .filter(Boolean)
          .join(' | '),
      }

      await checkInOutAPI.checkIn(payload)
      showToast(
        `Guest ${checkInModalData.first_name} ${checkInModalData.last_name} checked into Room #${checkInModalData.room_number} successfully!`,
        'success'
      )
      setCheckInModalData(null)
      setActiveTab('active')
      handleRefresh()
    } catch (err) {
      showToast(err.message || 'Check-in failed. Please verify room status.', 'error')
    } finally {
      setCheckInSubmitting(false)
    }
  }

  // Check-out & Folio Modal Handlers
  const openCheckOutModal = async (stay) => {
    if (!canCheckOut) {
      showToast('Permission denied: You do not have permission to process check-out.', 'error')
      return
    }
    const total = parseFloat(stay.total_amount || 0)
    const paid = parseFloat(stay.total_paid || 0)
    const balance = Math.max(0, Math.round((total - paid) * 100) / 100)

    setCheckOutModalData(stay)
    setCheckOutFolio(null)
    setCheckOutForm({
      roomKeyStatus: 'returned',
      settleBalance: balance > 0,
      settleAmount: balance > 0 ? balance.toFixed(2) : '0.00',
      paymentMethod: 'cash',
      notes: '',
    })

    setFolioLoading(true)
    try {
      const res = await checkInOutAPI.getFolio(stay.reservation_id)
      const folioData = res?.data || null
      setCheckOutFolio(folioData)
      if (folioData?.breakdown) {
        const rem = Math.max(0, Number(folioData.breakdown.remainingBalance || 0))
        setCheckOutForm((prev) => ({
          ...prev,
          settleBalance: rem > 0,
          settleAmount: rem > 0 ? rem.toFixed(2) : '0.00',
        }))
      }
    } catch {
      // Fallback to pre-loaded stay metrics if folio fetch fails
    } finally {
      setFolioLoading(false)
    }
  }

  const openViewFolioModal = async (stay) => {
    setViewFolioData(stay)
    setViewFolioDetails(null)
    try {
      const res = await checkInOutAPI.getFolio(stay.reservation_id)
      setViewFolioDetails(res?.data || null)
    } catch {
      setViewFolioDetails(null)
    }
  }

  const handleConfirmCheckOut = async (e) => {
    e.preventDefault()
    if (!checkOutModalData) return

    const total = checkOutFolio?.breakdown
      ? Number(checkOutFolio.breakdown.grandTotal || 0)
      : parseFloat(checkOutModalData.total_amount || 0)
    const paid = checkOutFolio?.breakdown
      ? Number(checkOutFolio.breakdown.totalPaid || 0)
      : parseFloat(checkOutModalData.total_paid || 0)
    const balance = Math.max(0, Math.round((total - paid) * 100) / 100)

    const payload = {
      checkInOutId: checkOutModalData.id,
      reservationId: checkOutModalData.reservation_id,
      roomKeyStatus: checkOutForm.roomKeyStatus,
      notes: checkOutForm.notes.trim() || null,
    }

    if (checkOutForm.settleBalance && balance > 0) {
      const settleNum = Number(checkOutForm.settleAmount)
      if (!Number.isFinite(settleNum) || settleNum <= 0) {
        showToast('Please enter a valid positive settlement amount.', 'error')
        return
      }
      if (Math.round(settleNum * 100) / 100 > balance) {
        showToast(
          `Settlement amount (₹${settleNum.toFixed(2)}) cannot exceed remaining balance of ₹${balance.toFixed(2)}.`,
          'error'
        )
        return
      }
      payload.settlePayment = Math.round(settleNum * 100) / 100
      payload.paymentMethod = checkOutForm.paymentMethod
    }

    setCheckOutSubmitting(true)
    try {
      await checkInOutAPI.checkOut(payload)
      showToast(
        `Guest ${checkOutModalData.first_name} ${checkOutModalData.last_name} checked out. Room #${checkOutModalData.room_number} is now Available.`,
        'success'
      )
      setCheckOutModalData(null)
      setCheckOutFolio(null)
      handleRefresh()
    } catch (err) {
      showToast(err.message || 'Checkout failed. Please try again.', 'error')
    } finally {
      setCheckOutSubmitting(false)
    }
  }

  // Calculate elapsed stay duration
  const formatDuration = (checkInTime) => {
    if (!checkInTime) return 'Just checked in'
    const diffMs = new Date() - new Date(checkInTime)
    if (diffMs < 0) return 'Just now'
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffDays = Math.floor(diffHours / 24)
    if (diffDays > 0) {
      const remHours = diffHours % 24
      return `${diffDays}d ${remHours}h`
    }
    return `${Math.max(1, diffHours)}h in-house`
  }

  return (
    <div style={styles.container}>
      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            ...styles.toast,
            backgroundColor: toast.type === 'success' ? '#15803D' : '#B91C1C',
            borderColor: toast.type === 'success' ? '#16a34a' : '#dc2626',
          }}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={18} color="#ffffff" />
          ) : (
            <AlertCircle size={18} color="#ffffff" />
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
            <Key size={14} color="#FAF7F2" />
            <span>FRONT DESK OPERATIONS COMMAND</span>
          </div>
          <h1 style={styles.headerTitle}>Check-in & Check-out Hub</h1>
          <p style={styles.headerSubtitle}>
            Live in-house guest tracking, express arrival key issuance, folio payment settlement, and automated room turnover.
          </p>
        </div>

        <div style={styles.headerRight}>
          {canCheckIn && (
            <button
              style={styles.walkInHeaderBtn}
              onClick={openWalkInModal}
              title="Check in a walk-in or existing guest directly"
            >
              <LogIn size={16} color="#6B0F2A" />
              <span>Walk-in Check-in</span>
            </button>
          )}
          <button
            style={styles.refreshBtn}
            onClick={handleRefresh}
            disabled={refreshing}
            title="Sync latest stay records from PostgreSQL"
          >
            <RefreshCw
              size={16}
              color="#6B0F2A"
              style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }}
            />
            <span>{refreshing ? 'Syncing...' : 'Sync Live DB'}</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div style={styles.summaryGrid}>
        <SummaryCard
          title="Active In-House Stays"
          value={summaryMetrics.activeStays}
          subtitle="Currently occupied rooms"
          icon={BedDouble}
        />
        <SummaryCard
          title="Today's Check-ins"
          value={summaryMetrics.todayCheckIns}
          subtitle="Physical arrivals today"
          icon={LogIn}
        />
        <SummaryCard
          title="Today's Check-outs"
          value={summaryMetrics.todayCheckOuts}
          subtitle="Departures completed today"
          icon={LogOut}
        />
        <SummaryCard
          title="Pending Arrivals"
          value={summaryMetrics.pendingArrivals}
          subtitle="Eligible bookings ready"
          icon={CalendarCheck}
        />
      </div>

      {/* Navigation Tabs & Search Bar */}
      <div style={styles.tabBarCard}>
        <div style={styles.tabButtonsGroup}>
          <button
            style={{
              ...styles.tabBtn,
              ...(activeTab === 'active' ? styles.tabBtnActive : {}),
            }}
            onClick={() => setActiveTab('active')}
          >
            <BedDouble size={16} color={activeTab === 'active' ? '#FAF7F2' : '#6B0F2A'} />
            <span>Active In-House Guests ({activeStays.length})</span>
          </button>

          <button
            style={{
              ...styles.tabBtn,
              ...(activeTab === 'eligible' ? styles.tabBtnActive : {}),
            }}
            onClick={() => setActiveTab('eligible')}
          >
            <LogIn size={16} color={activeTab === 'eligible' ? '#FAF7F2' : '#6B0F2A'} />
            <span>Pending Arrivals ({eligibleReservations.length})</span>
          </button>

          <button
            style={{
              ...styles.tabBtn,
              ...(activeTab === 'history' ? styles.tabBtnActive : {}),
            }}
            onClick={() => setActiveTab('history')}
          >
            <Clock size={16} color={activeTab === 'history' ? '#FAF7F2' : '#6B0F2A'} />
            <span>Stays & History ({historyRecords.length})</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div style={styles.filterControlsGroup}>
          <div style={styles.searchWrapper}>
            <Search size={16} color="#6E5860" style={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search guest, mobile, room #..."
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

          {activeTab === 'history' && (
            <select
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value)}
              style={styles.filterSelect}
            >
              <option value="all">All Stays</option>
              <option value="active">Active Only</option>
              <option value="completed">Departed Only</option>
            </select>
          )}
        </div>
      </div>

      {/* TAB CONTENT 1: ACTIVE IN-HOUSE GUESTS */}
      {activeTab === 'active' && (
        <div style={styles.tableCard}>
          <div style={styles.tableHeaderSection}>
            <div style={styles.tableHeading}>
              <BedDouble size={18} color="#6B0F2A" />
              <h2 style={styles.tableTitleText}>Occupied Rooms & In-House Guests</h2>
            </div>
            <span style={styles.tableSubtitleText}>
              Showing {filteredActiveStays.length} active in-house stays
            </span>
          </div>

          {loading ? (
            <div style={styles.loadingBox}>
              <RefreshCw size={24} color="#6B0F2A" style={{ animation: 'spin 1s linear infinite' }} />
              <span style={styles.loadingText}>Synchronizing in-house stays from PostgreSQL...</span>
            </div>
          ) : filteredActiveStays.length === 0 ? (
            <div style={styles.emptyBox}>
              <DoorOpen size={48} color="#6B0F2A" style={{ opacity: 0.4 }} />
              <h3 style={styles.emptyTitle}>No In-House Guests Currently</h3>
              <p style={styles.emptyDesc}>
                All hotel rooms are vacant or departures are completed. Process a Walk-in Check-in or review Pending Arrivals to check in guests.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' }}>
                {canCheckIn && (
                  <button style={styles.checkinActionBtn} onClick={openWalkInModal}>
                    <LogIn size={15} color="#FAF7F2" />
                    <span>Walk-in Check-in</span>
                  </button>
                )}
                <button
                  style={styles.cancelBtn}
                  onClick={() => setActiveTab('eligible')}
                >
                  <CalendarCheck size={15} color="#4A353D" style={{ marginRight: '6px', verticalAlign: 'text-bottom' }} />
                  Pending Arrivals ({eligibleReservations.length})
                </button>
              </div>
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Room</th>
                    <th style={styles.th}>Guest Info</th>
                    <th style={styles.th}>Stay Duration</th>
                    <th style={styles.th}>Expected Checkout</th>
                    <th style={styles.th}>Folio & Balance</th>
                    <th style={styles.th}>Key Status</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActiveStays.map((stay) => {
                    const total = parseFloat(stay.total_amount || 0)
                    const paid = parseFloat(stay.total_paid || 0)
                    const balance = Math.max(0, total - paid)
                    const checkInTime = new Date(stay.actual_check_in)
                    const expectedOut = new Date(stay.check_out_date)

                    return (
                      <tr key={stay.id} style={styles.tr}>
                        {/* Room Number Badge */}
                        <td style={styles.td}>
                          <div style={styles.roomCol}>
                            <div style={styles.roomBadge}>
                              <BedDouble size={14} color="#6B0F2A" />
                              <span style={styles.roomBadgeText}>#{stay.room_number}</span>
                            </div>
                            <span style={styles.roomTypeSub}>{stay.room_type} (Fl {stay.floor})</span>
                          </div>
                        </td>

                        {/* Guest Details */}
                        <td style={styles.td}>
                          <div style={styles.guestCol}>
                            <span style={styles.guestName}>
                              {stay.first_name} {stay.last_name}
                            </span>
                            <span style={styles.guestPhone}>{stay.phone}</span>
                            <span style={styles.guestIdBadge}>
                              {stay.id_type}: {stay.id_number}
                            </span>
                          </div>
                        </td>

                        {/* Stay Duration */}
                        <td style={styles.td}>
                          <div style={styles.durationCol}>
                            <div style={styles.durationBadge}>
                              <Clock size={12} color="#1D4ED8" />
                              <span>{formatDuration(stay.actual_check_in)}</span>
                            </div>
                            <span style={styles.dateSub}>
                              In: {checkInTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{' '}
                              {checkInTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </td>

                        {/* Expected Departure */}
                        <td style={styles.td}>
                          <span style={styles.expectedOutText}>
                            {expectedOut.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </td>

                        {/* Financial Folio */}
                        <td style={styles.td}>
                          <div style={styles.folioCol}>
                            <span style={styles.totalAmountVal}>
                              ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <div style={styles.balanceRow}>
                              <span style={styles.paidBadge}>Paid: ₹{paid.toLocaleString('en-IN')}</span>
                              {balance > 0 ? (
                                <span style={styles.dueBadge}>Due: ₹{balance.toLocaleString('en-IN')}</span>
                              ) : (
                                <span style={styles.settledBadge}>Settled</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Room Key Status */}
                        <td style={styles.td}>
                          <span style={styles.keyBadge}>
                            <Key size={12} color="#6B0F2A" />
                            <span>{stay.room_key_status || 'issued'}</span>
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ ...styles.td, textAlign: 'right' }}>
                          <div style={styles.actionBtnsGroup}>
                            <button
                              style={styles.viewBtn}
                              onClick={() => openViewFolioModal(stay)}
                              title="View Stay Folio"
                            >
                              <Eye size={15} color="#6B0F2A" />
                            </button>
                            {canCheckOut && (
                              <button
                                style={styles.checkoutBtn}
                                onClick={() => openCheckOutModal(stay)}
                                title="Express Checkout & Release Room"
                              >
                                <LogOut size={14} color="#FAF7F2" />
                                <span>Checkout</span>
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
      )}

      {/* TAB CONTENT 2: PENDING ARRIVALS (CHECK-IN READY) */}
      {activeTab === 'eligible' && (
        <div style={styles.tableCard}>
          <div style={styles.tableHeaderSection}>
            <div style={styles.tableHeading}>
              <LogIn size={18} color="#6B0F2A" />
              <h2 style={styles.tableTitleText}>Confirmed Reservations Ready for Check-in</h2>
            </div>
            <span style={styles.tableSubtitleText}>
              Showing {filteredEligible.length} pending guest arrivals
            </span>
          </div>

          {loading ? (
            <div style={styles.loadingBox}>
              <RefreshCw size={24} color="#6B0F2A" style={{ animation: 'spin 1s linear infinite' }} />
              <span style={styles.loadingText}>Loading eligible reservations...</span>
            </div>
          ) : filteredEligible.length === 0 ? (
            <div style={styles.emptyBox}>
              <CalendarCheck size={48} color="#6B0F2A" style={{ opacity: 0.4 }} />
              <h3 style={styles.emptyTitle}>No Pending Arrivals</h3>
              <p style={styles.emptyDesc}>
                There are currently no pending arrivals waiting for check-in. You can start a direct Walk-in Check-in or create a booking in Reservations.
              </p>
              {canCheckIn && (
                <button style={styles.checkinActionBtn} onClick={openWalkInModal}>
                  <LogIn size={15} color="#FAF7F2" />
                  <span>Walk-in Check-in</span>
                </button>
              )}
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Booking ID</th>
                    <th style={styles.th}>Guest Profile</th>
                    <th style={styles.th}>Assigned Room</th>
                    <th style={styles.th}>Schedule</th>
                    <th style={styles.th}>Financials</th>
                    <th style={styles.th}>Room Readiness</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Check-in Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEligible.map((res) => {
                    const total = parseFloat(res.total_amount || 0)
                    const paid = parseFloat(res.total_paid || 0)
                    const inDate = new Date(res.check_in_date)
                    const outDate = new Date(res.check_out_date)
                    const isRoomAvailable = res.room_status === 'available'

                    return (
                      <tr key={res.id} style={styles.tr}>
                        {/* Booking ID */}
                        <td style={styles.td}>
                          <div style={styles.bookingPill}>
                            <span>#{res.id}</span>
                          </div>
                        </td>

                        {/* Guest Info */}
                        <td style={styles.td}>
                          <div style={styles.guestCol}>
                            <span style={styles.guestName}>
                              {res.first_name} {res.last_name}
                            </span>
                            <span style={styles.guestPhone}>{res.phone}</span>
                            <span style={styles.guestIdBadge}>
                              {res.id_type}: {res.id_number}
                            </span>
                          </div>
                        </td>

                        {/* Assigned Room */}
                        <td style={styles.td}>
                          <div style={styles.roomCol}>
                            <div style={styles.roomBadge}>
                              <BedDouble size={14} color="#6B0F2A" />
                              <span style={styles.roomBadgeText}>#{res.room_number}</span>
                            </div>
                            <span style={styles.roomTypeSub}>{res.room_type}</span>
                          </div>
                        </td>

                        {/* Schedule */}
                        <td style={styles.td}>
                          <div style={styles.datesCol}>
                            <div style={styles.dateRow}>
                              <span style={styles.dateLabel}>In:</span>
                              <span style={styles.dateVal}>
                                {inDate.toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                            </div>
                            <div style={styles.dateRow}>
                              <span style={styles.dateLabel}>Out:</span>
                              <span style={styles.dateVal}>
                                {outDate.toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Financials */}
                        <td style={styles.td}>
                          <div style={styles.folioCol}>
                            <span style={styles.totalAmountVal}>
                              ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <span style={styles.paidBadge}>Advance: ₹{paid.toLocaleString('en-IN')}</span>
                          </div>
                        </td>

                        {/* Room Readiness */}
                        <td style={styles.td}>
                          {isRoomAvailable ? (
                            <span style={styles.readyBadge}>
                              <CheckCircle2 size={12} color="#15803D" />
                              <span>Ready & Vacant</span>
                            </span>
                          ) : (
                            <span style={styles.occupiedBadge}>
                              <AlertCircle size={12} color="#B45309" />
                              <span>Current: {res.room_status}</span>
                            </span>
                          )}
                        </td>

                        {/* Check-in Action Button */}
                        <td style={{ ...styles.td, textAlign: 'right' }}>
                          {canCheckIn ? (
                            <button
                              style={{
                                ...styles.checkinActionBtn,
                                ...(!isRoomAvailable
                                  ? {
                                      opacity: 0.5,
                                      cursor: 'not-allowed',
                                      background: '#9E8B92',
                                    }
                                  : {}),
                              }}
                              onClick={() => openCheckInModal(res)}
                              disabled={!isRoomAvailable}
                              title={
                                isRoomAvailable
                                  ? 'Process Guest Check-in'
                                  : `Disabled: Room #${res.room_number} is currently '${res.room_status}'`
                              }
                            >
                              <LogIn size={14} color="#FAF7F2" />
                              <span>{isRoomAvailable ? 'Check-in' : 'Room Unavailable'}</span>
                            </button>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: '#6E5860' }}>View Only</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 3: STAYS & HISTORY */}
      {activeTab === 'history' && (
        <div style={styles.tableCard}>
          <div style={styles.tableHeaderSection}>
            <div style={styles.tableHeading}>
              <Clock size={18} color="#6B0F2A" />
              <h2 style={styles.tableTitleText}>Complete Guest Stays Log & Archive</h2>
            </div>
            <span style={styles.tableSubtitleText}>
              Showing {filteredHistory.length} stay records
            </span>
          </div>

          {loading ? (
            <div style={styles.loadingBox}>
              <RefreshCw size={24} color="#6B0F2A" style={{ animation: 'spin 1s linear infinite' }} />
              <span style={styles.loadingText}>Loading stays archive...</span>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div style={styles.emptyBox}>
              <FileText size={48} color="#6B0F2A" style={{ opacity: 0.4 }} />
              <h3 style={styles.emptyTitle}>No History Records Found</h3>
              <p style={styles.emptyDesc}>No previous check-in or checkout logs match your search.</p>
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={styles.th}>Stay ID</th>
                    <th style={styles.th}>Guest Name</th>
                    <th style={styles.th}>Room</th>
                    <th style={styles.th}>Check-in Date & Time</th>
                    <th style={styles.th}>Check-out Date & Time</th>
                    <th style={styles.th}>Status</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((rec) => {
                    const checkInTime = new Date(rec.actual_check_in)
                    const checkOutTime = rec.actual_check_out ? new Date(rec.actual_check_out) : null
                    const isActive = rec.stay_status === 'active'

                    return (
                      <tr key={rec.id} style={styles.tr}>
                        <td style={styles.td}>
                          <span style={styles.historyId}>#{rec.id}</span>
                        </td>
                        <td style={styles.td}>
                          <div style={styles.guestCol}>
                            <span style={styles.guestName}>
                              {rec.first_name} {rec.last_name}
                            </span>
                            <span style={styles.guestPhone}>{rec.phone}</span>
                          </div>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.roomHistText}>Room #{rec.room_number}</span>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.timeVal}>
                            {checkInTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                            {checkInTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </td>
                        <td style={styles.td}>
                          {checkOutTime ? (
                            <span style={styles.timeVal}>
                              {checkOutTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                              {checkOutTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : (
                            <span style={styles.inHouseText}>In-House</span>
                          )}
                        </td>
                        <td style={styles.td}>
                          {isActive ? (
                            <span style={styles.activePill}>Active Stay</span>
                          ) : (
                            <span style={styles.completedPill}>Departed</span>
                          )}
                        </td>
                        <td style={{ ...styles.td, textAlign: 'right' }}>
                          <button
                            style={styles.viewBtn}
                            onClick={() => openViewFolioModal(rec)}
                            title="View Stay Details"
                          >
                            <Eye size={15} color="#6B0F2A" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: CHECK-IN VERIFICATION & KEY ISSUANCE */}
      {/* ==================================================================== */}
      {checkInModalData && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            {/* Modal Header */}
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={styles.modalIconWrap}>
                  <LogIn size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Guest Arrival & Check-in</h3>
                  <span style={styles.modalSubheading}>
                    Verify guest identity and issue room access key
                  </span>
                </div>
              </div>
              <button
                style={styles.modalCloseBtn}
                onClick={() => setCheckInModalData(null)}
                disabled={checkInSubmitting}
              >
                <X size={18} color="#6E5860" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleConfirmCheckIn}>
              <div style={styles.modalBody}>
                {/* Guest Identity Card */}
                <div style={styles.guestVerifyCard}>
                  <div style={styles.verifyCardHeader}>
                    <ShieldCheck size={16} color="#6B0F2A" />
                    <span style={styles.verifyCardTitle}>Registered Guest Verification</span>
                  </div>
                  <div style={styles.verifyGrid}>
                    <div>
                      <span style={styles.verifyLabel}>Guest Full Name</span>
                      <span style={styles.verifyValue}>
                        {checkInModalData.first_name} {checkInModalData.last_name}
                      </span>
                    </div>
                    <div>
                      <span style={styles.verifyLabel}>Mobile Phone</span>
                      <span style={styles.verifyValue}>{checkInModalData.phone}</span>
                    </div>
                    <div>
                      <span style={styles.verifyLabel}>Identity Document</span>
                      <span style={styles.verifyValueHighlight}>
                        {checkInModalData.id_type}: {checkInModalData.id_number}
                      </span>
                    </div>
                    <div>
                      <span style={styles.verifyLabel}>Address</span>
                      <span style={styles.verifyValue}>{checkInModalData.address || 'Not Provided'}</span>
                    </div>
                  </div>

                  {/* Identity confirmation check */}
                  <label style={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={checkInForm.idVerified}
                      onChange={(e) =>
                        setCheckInForm({ ...checkInForm, idVerified: e.target.checked })
                      }
                      style={styles.checkboxInput}
                    />
                    <span style={styles.checkboxLabelText}>
                      I have verified the physical identity document against the records above.
                    </span>
                  </label>
                </div>

                {/* Stay Allocation Card */}
                <div style={styles.stayAllocationCard}>
                  <div style={styles.allocationRow}>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Assigned Room</span>
                      <span style={styles.allocVal}>
                        Room #{checkInModalData.room_number} ({checkInModalData.room_type})
                      </span>
                    </div>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Floor</span>
                      <span style={styles.allocVal}>Floor {checkInModalData.floor}</span>
                    </div>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Check-out Date</span>
                      <span style={styles.allocVal}>
                        {new Date(checkInModalData.check_out_date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Key Issuance & Notes Fields */}
                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Room Key Card / Physical Key Status</label>
                    <select
                      value={checkInForm.roomKeyStatus}
                      onChange={(e) =>
                        setCheckInForm({ ...checkInForm, roomKeyStatus: e.target.value })
                      }
                      style={styles.select}
                    >
                      <option value="issued">Issued to Guest</option>
                      <option value="returned">Not Issued</option>
                    </select>
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Key Card Tag / Reference</label>
                    <input
                      type="text"
                      value={checkInForm.keyNumber}
                      onChange={(e) =>
                        setCheckInForm({ ...checkInForm, keyNumber: e.target.value })
                      }
                      placeholder="e.g. KEY-101 / RFID-48"
                      style={styles.input}
                    />
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Check-in Notes / Special Instructions</label>
                  <textarea
                    rows={2}
                    value={checkInForm.notes}
                    onChange={(e) =>
                      setCheckInForm({ ...checkInForm, notes: e.target.value })
                    }
                    placeholder="Luggage assistance, extra bed issued, special requests..."
                    style={styles.textarea}
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.cancelBtn}
                  onClick={() => setCheckInModalData(null)}
                  disabled={checkInSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={styles.submitBtn}
                  disabled={checkInSubmitting}
                >
                  <LogIn size={16} color="#FAF7F2" />
                  <span>
                    {checkInSubmitting ? 'Confirming Arrival...' : 'Confirm Check-in & Occupy Room'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: EXPRESS CHECKOUT & FOLIO SETTLEMENT */}
      {/* ==================================================================== */}
      {checkOutModalData && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            {/* Modal Header */}
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={{ ...styles.modalIconWrap, backgroundColor: '#B45309' }}>
                  <LogOut size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Guest Departure & Checkout</h3>
                  <span style={styles.modalSubheading}>
                    Settle final folio, verify room keys, and mark room available
                  </span>
                </div>
              </div>
              <button
                style={styles.modalCloseBtn}
                onClick={() => setCheckOutModalData(null)}
                disabled={checkOutSubmitting}
              >
                <X size={18} color="#6E5860" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleConfirmCheckOut}>
              <div style={styles.modalBody}>
                {/* Stay Summary Info */}
                <div style={styles.stayAllocationCard}>
                  <div style={styles.allocationRow}>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Guest Name</span>
                      <span style={styles.allocVal}>
                        {checkOutModalData.first_name} {checkOutModalData.last_name}
                      </span>
                    </div>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Room Occupied</span>
                      <span style={styles.allocVal}>Room #{checkOutModalData.room_number}</span>
                    </div>
                    <div style={styles.allocationItem}>
                      <span style={styles.allocLabel}>Stay Duration</span>
                      <span style={styles.allocVal}>
                        {formatDuration(checkOutModalData.actual_check_in)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Financial Folio Settlement Card */}
                {(() => {
                  const b = checkOutFolio?.breakdown
                  const roomCharges = b ? Number(b.roomCharges || 0) : parseFloat(checkOutModalData.room_charges ?? checkOutModalData.total_amount ?? 0)
                  const itemsTotal = b ? Number(b.itemsSubtotal || 0) : parseFloat(checkOutModalData.items_subtotal || 0)
                  const servicesTotal = b ? Number(b.servicesSubtotal || 0) : parseFloat(checkOutModalData.services_subtotal || 0)
                  const taxAmount = b ? Number(b.taxAmount || 0) : parseFloat(checkOutModalData.tax_amount || 0)
                  const discountAmount = b ? Number(b.discountAmount || 0) : parseFloat(checkOutModalData.discount_amount || 0)
                  const total = b ? Number(b.grandTotal || 0) : parseFloat(checkOutModalData.total_amount || 0)
                  const paid = b ? Number(b.totalPaid || 0) : parseFloat(checkOutModalData.total_paid || 0)
                  const balance = b ? Number(b.remainingBalance || 0) : Math.max(0, Math.round((total - paid) * 100) / 100)

                  return (
                    <div style={styles.folioSettlementCard}>
                      <div style={styles.folioSettlementHeader}>
                        <Receipt size={16} color="#6B0F2A" />
                        <span style={styles.folioSettlementTitle}>
                          Folio Settlement Balance
                          {checkOutFolio?.invoiceNumber ? ` (${checkOutFolio.invoiceNumber})` : ''}
                        </span>
                      </div>

                      {folioLoading ? (
                        <div style={{ fontSize: '12px', color: '#6E5860', padding: '8px 0' }}>
                          Loading itemized charges, services & GST from PostgreSQL...
                        </div>
                      ) : (
                        <div style={styles.folioBreakdownBox}>
                          <div style={styles.folioBreakdownRow}>
                            <span>Room Stay Charges</span>
                            <strong>₹{roomCharges.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                          </div>
                          {itemsTotal > 0 && (
                            <div style={styles.folioBreakdownRow}>
                              <span>Hotel Items ({b?.itemsCount || 0})</span>
                              <strong>+ ₹{itemsTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                            </div>
                          )}
                          {servicesTotal > 0 && (
                            <div style={styles.folioBreakdownRow}>
                              <span>Hotel Services ({b?.servicesCount || 0})</span>
                              <strong>+ ₹{servicesTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                            </div>
                          )}
                          {taxAmount > 0 && (
                            <div style={styles.folioBreakdownRow}>
                              <span>GST / Taxes</span>
                              <strong>+ ₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                            </div>
                          )}
                          {discountAmount > 0 && (
                            <div style={{ ...styles.folioBreakdownRow, color: '#15803D' }}>
                              <span>Discount</span>
                              <strong>- ₹{discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                            </div>
                          )}
                        </div>
                      )}

                      <div style={styles.folioNumbersGrid}>
                        <div style={styles.folioNumBox}>
                          <span style={styles.folioLabel}>Grand Total</span>
                          <span style={styles.folioAmount}>
                            ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div style={styles.folioNumBox}>
                          <span style={styles.folioLabel}>Previous Paid</span>
                          <span style={{ ...styles.folioAmount, color: '#15803D' }}>
                            ₹{paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div style={styles.folioNumBox}>
                          <span style={styles.folioLabel}>Remaining Due</span>
                          <span
                            style={{
                              ...styles.folioAmount,
                              color: balance > 0 ? '#B91C1C' : '#15803D',
                            }}
                          >
                            ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      {balance > 0 ? (
                        <div style={styles.settleOptionsBox}>
                          <label style={styles.checkboxRow}>
                            <input
                              type="checkbox"
                              checked={checkOutForm.settleBalance}
                              onChange={(e) =>
                                setCheckOutForm({
                                  ...checkOutForm,
                                  settleBalance: e.target.checked,
                                  settleAmount: e.target.checked && !checkOutForm.settleAmount ? balance.toFixed(2) : checkOutForm.settleAmount,
                                })
                              }
                              style={styles.checkboxInput}
                            />
                            <span style={styles.checkboxLabelText}>
                              Collect payment during checkout (Full or Partial Settlement)
                            </span>
                          </label>

                          {checkOutForm.settleBalance && (
                            <div style={{ ...styles.formRow, marginTop: '12px' }}>
                              <div style={styles.formGroup}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <label style={styles.label}>Settlement Amount (₹)</label>
                                  <button
                                    type="button"
                                    onClick={() => setCheckOutForm({ ...checkOutForm, settleAmount: balance.toFixed(2) })}
                                    style={{ fontSize: '11px', fontWeight: '700', color: '#6B0F2A', textDecoration: 'underline' }}
                                  >
                                    Full (₹{balance.toFixed(2)})
                                  </button>
                                </div>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  max={balance}
                                  value={checkOutForm.settleAmount}
                                  onChange={(e) =>
                                    setCheckOutForm({
                                      ...checkOutForm,
                                      settleAmount: e.target.value,
                                    })
                                  }
                                  style={styles.input}
                                  required={checkOutForm.settleBalance}
                                />
                              </div>

                              <div style={styles.formGroup}>
                                <label style={styles.label}>Payment Method</label>
                                <select
                                  value={checkOutForm.paymentMethod}
                                  onChange={(e) =>
                                    setCheckOutForm({
                                      ...checkOutForm,
                                      paymentMethod: e.target.value,
                                    })
                                  }
                                  style={styles.select}
                                >
                                  <option value="cash">Cash</option>
                                  <option value="upi">UPI / QR Payment</option>
                                  <option value="credit_card">Credit Card</option>
                                  <option value="debit_card">Debit Card</option>
                                  <option value="bank_transfer">Bank Transfer</option>
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={styles.allSettledNote}>
                          <CheckCircle2 size={16} color="#15803D" />
                          <span>All stay charges are fully settled. Zero outstanding balance.</span>
                        </div>
                      )}
                    </div>
                  )
                })()}

                {/* Key Return Status */}
                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Room Key Card Return</label>
                    <select
                      value={checkOutForm.roomKeyStatus}
                      onChange={(e) =>
                        setCheckOutForm({ ...checkOutForm, roomKeyStatus: e.target.value })
                      }
                      style={styles.select}
                    >
                      <option value="returned">Key Card Returned</option>
                      <option value="lost">Key Card Lost / Chargeable</option>
                    </select>
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Checkout Notes / Minibar</label>
                    <input
                      type="text"
                      value={checkOutForm.notes}
                      onChange={(e) =>
                        setCheckOutForm({ ...checkOutForm, notes: e.target.value })
                      }
                      placeholder="Room inspected, minibar empty, luggage stored..."
                      style={styles.input}
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.cancelBtn}
                  onClick={() => setCheckOutModalData(null)}
                  disabled={checkOutSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ ...styles.submitBtn, backgroundColor: '#B45309' }}
                  disabled={checkOutSubmitting}
                >
                  <LogOut size={16} color="#FAF7F2" />
                  <span>
                    {checkOutSubmitting
                      ? 'Processing Departure...'
                      : 'Complete Departure & Release Room'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: VIEW STAY AUDIT FOLIO */}
      {/* ==================================================================== */}
      {viewFolioData && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={styles.modalIconWrap}>
                  <FileText size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Guest Stay Folio & Audit Log</h3>
                  <span style={styles.modalSubheading}>
                    Permanent record of arrival, departure, and financials
                  </span>
                </div>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setViewFolioData(null)}>
                <X size={18} color="#6E5860" />
              </button>
            </div>

            <div style={styles.modalBody}>
              <div style={styles.guestVerifyCard}>
                <div style={styles.verifyGrid}>
                  <div>
                    <span style={styles.verifyLabel}>Guest Name</span>
                    <span style={styles.verifyValue}>
                      {viewFolioData.first_name} {viewFolioData.last_name}
                    </span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Mobile Phone</span>
                    <span style={styles.verifyValue}>{viewFolioData.phone}</span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Room Allocation</span>
                    <span style={styles.verifyValueHighlight}>
                      Room #{viewFolioData.room_number} ({viewFolioData.room_type})
                    </span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>ID Reference</span>
                    <span style={styles.verifyValue}>
                      {viewFolioData.id_type}: {viewFolioData.id_number}
                    </span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Actual Check-in Time</span>
                    <span style={styles.verifyValue}>
                      {new Date(viewFolioData.actual_check_in).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Actual Check-out Time</span>
                    <span style={styles.verifyValue}>
                      {viewFolioData.actual_check_out
                        ? new Date(viewFolioData.actual_check_out).toLocaleString()
                        : 'Currently In-House'}
                    </span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Key Status</span>
                    <span style={styles.verifyValue}>{viewFolioData.room_key_status}</span>
                  </div>
                  <div>
                    <span style={styles.verifyLabel}>Stay Notes</span>
                    <span style={styles.verifyValue}>{viewFolioData.notes || 'None'}</span>
                  </div>
                </div>
              </div>

              {viewFolioDetails?.breakdown && (
                <div style={styles.folioSettlementCard}>
                  <div style={styles.folioSettlementHeader}>
                    <IndianRupee size={16} color="#6B0F2A" />
                    <span style={styles.folioSettlementTitle}>
                      Billing Folio Summary
                      {viewFolioDetails.invoiceNumber ? ` (${viewFolioDetails.invoiceNumber} — ${(viewFolioDetails.invoicePaymentStatus || 'unpaid').toUpperCase()})` : ''}
                    </span>
                  </div>
                  <div style={styles.folioBreakdownBox}>
                    <div style={styles.folioBreakdownRow}>
                      <span>Room Charges</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.roomCharges || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={styles.folioBreakdownRow}>
                      <span>Hotel Items ({viewFolioDetails.breakdown.itemsCount})</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.itemsSubtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={styles.folioBreakdownRow}>
                      <span>Hotel Services ({viewFolioDetails.breakdown.servicesCount})</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.servicesSubtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={styles.folioBreakdownRow}>
                      <span>GST / Tax</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.taxAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={{ ...styles.folioBreakdownRow, borderTop: '1px solid rgba(107, 15, 42, 0.14)', paddingTop: '6px', color: '#6B0F2A' }}>
                      <span>Grand Total</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={{ ...styles.folioBreakdownRow, color: '#15803D' }}>
                      <span>Total Paid</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.totalPaid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    <div style={{ ...styles.folioBreakdownRow, color: viewFolioDetails.breakdown.remainingBalance > 0 ? '#B91C1C' : '#15803D' }}>
                      <span>Remaining Balance</span>
                      <strong>₹{Number(viewFolioDetails.breakdown.remainingBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={styles.modalFooter}>
              <button
                type="button"
                style={styles.cancelBtn}
                onClick={() => {
                  setViewFolioData(null)
                  setViewFolioDetails(null)
                }}
              >
                Close Folio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: WALK-IN DIRECT CHECK-IN */}
      {/* ==================================================================== */}
      {walkInModalOpen && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleGroup}>
                <div style={styles.modalIconWrap}>
                  <UserPlus size={20} color="#FAF7F2" />
                </div>
                <div>
                  <h3 style={styles.modalHeading}>Walk-in / Direct Check-in</h3>
                  <span style={styles.modalSubheading}>
                    Register or select guest, assign available room, and issue key immediately
                  </span>
                </div>
              </div>
              <button
                style={styles.modalCloseBtn}
                onClick={() => setWalkInModalOpen(false)}
                disabled={walkInSubmitting}
              >
                <X size={18} color="#6E5860" />
              </button>
            </div>

            <form onSubmit={handleConfirmWalkIn}>
              <div style={styles.modalBody}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    style={{
                      ...styles.tabBtn,
                      flex: 1,
                      justifyContent: 'center',
                      ...(walkInForm.guestMode === 'existing' ? styles.tabBtnActive : {}),
                    }}
                    onClick={() => setWalkInForm({ ...walkInForm, guestMode: 'existing' })}
                  >
                    Existing Registered Guest
                  </button>
                  <button
                    type="button"
                    style={{
                      ...styles.tabBtn,
                      flex: 1,
                      justifyContent: 'center',
                      ...(walkInForm.guestMode === 'new' ? styles.tabBtnActive : {}),
                    }}
                    onClick={() => setWalkInForm({ ...walkInForm, guestMode: 'new' })}
                  >
                    New Walk-in Guest
                  </button>
                </div>

                {walkInForm.guestMode === 'existing' ? (
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Select Guest *</label>
                    <select
                      value={walkInForm.guestId}
                      onChange={(e) => setWalkInForm({ ...walkInForm, guestId: e.target.value })}
                      style={styles.select}
                      required
                    >
                      <option value="">-- Select Registered Guest --</option>
                      {guestsList.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.first_name} {g.last_name}{g.phone ? ` (${g.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div style={styles.guestVerifyCard}>
                    <div style={styles.formRow}>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>First Name *</label>
                        <input
                          type="text"
                          value={walkInForm.firstName}
                          onChange={(e) => setWalkInForm({ ...walkInForm, firstName: e.target.value })}
                          placeholder="First name"
                          style={styles.input}
                          required
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>Last Name *</label>
                        <input
                          type="text"
                          value={walkInForm.lastName}
                          onChange={(e) => setWalkInForm({ ...walkInForm, lastName: e.target.value })}
                          placeholder="Last name"
                          style={styles.input}
                          required
                        />
                      </div>
                    </div>
                    <div style={{ ...styles.formRow, marginTop: '10px' }}>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>Mobile Phone *</label>
                        <input
                          type="text"
                          value={walkInForm.phone}
                          onChange={(e) => setWalkInForm({ ...walkInForm, phone: e.target.value })}
                          placeholder="+91 ..."
                          style={styles.input}
                          required
                        />
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>Email</label>
                        <input
                          type="email"
                          value={walkInForm.email}
                          onChange={(e) => setWalkInForm({ ...walkInForm, email: e.target.value })}
                          placeholder="guest@example.com"
                          style={styles.input}
                        />
                      </div>
                    </div>
                    <div style={{ ...styles.formRow, marginTop: '10px' }}>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>ID Document Type</label>
                        <select
                          value={walkInForm.idType}
                          onChange={(e) => setWalkInForm({ ...walkInForm, idType: e.target.value })}
                          style={styles.select}
                        >
                          <option value="Aadhar Card">Aadhar Card</option>
                          <option value="Passport">Passport</option>
                          <option value="Driving License">Driving License</option>
                          <option value="Voter ID">Voter ID</option>
                        </select>
                      </div>
                      <div style={styles.formGroup}>
                        <label style={styles.label}>ID Number *</label>
                        <input
                          type="text"
                          value={walkInForm.idNumber}
                          onChange={(e) => setWalkInForm({ ...walkInForm, idNumber: e.target.value })}
                          placeholder="Document number"
                          style={styles.input}
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Assign Available Room *</label>
                    <select
                      value={walkInForm.roomId}
                      onChange={(e) => {
                        const chosen = roomsList.find((r) => String(r.id) === e.target.value)
                        setWalkInForm({
                          ...walkInForm,
                          roomId: e.target.value,
                          keyNumber: chosen ? `KEY-${chosen.room_number}` : '',
                        })
                      }}
                      style={styles.select}
                      required
                    >
                      <option value="">-- Select Room --</option>
                      {roomsList.map((room) => {
                        const avail = room.status === 'available'
                        return (
                          <option key={room.id} value={room.id} disabled={!avail}>
                            Room #{room.room_number} — {room.room_type} (₹{Number(room.price_per_night).toLocaleString('en-IN')}/night)
                            {avail ? '' : ` [${String(room.status).toUpperCase()} — Disabled]`}
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Expected Check-out Date *</label>
                    <input
                      type="date"
                      value={walkInForm.checkOutDate}
                      min={tomorrowIso}
                      onChange={(e) => setWalkInForm({ ...walkInForm, checkOutDate: e.target.value })}
                      style={styles.input}
                      required
                    />
                  </div>
                </div>

                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Advance Deposit (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max={walkInEstimatedTotal.total || undefined}
                      value={walkInForm.advanceAmount}
                      onChange={(e) => setWalkInForm({ ...walkInForm, advanceAmount: e.target.value })}
                      placeholder="0.00"
                      style={styles.input}
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Payment Method</label>
                    <select
                      value={walkInForm.paymentMethod}
                      onChange={(e) => setWalkInForm({ ...walkInForm, paymentMethod: e.target.value })}
                      style={styles.select}
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI / QR</option>
                      <option value="credit_card">Credit Card</option>
                      <option value="debit_card">Debit Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                <div style={styles.formRow}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Key Card Reference</label>
                    <input
                      type="text"
                      value={walkInForm.keyNumber}
                      onChange={(e) => setWalkInForm({ ...walkInForm, keyNumber: e.target.value })}
                      placeholder="KEY-101"
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>No. of Guests</label>
                    <input
                      type="number"
                      min="1"
                      value={walkInForm.numberOfGuests}
                      onChange={(e) => setWalkInForm({ ...walkInForm, numberOfGuests: e.target.value })}
                      style={styles.input}
                    />
                  </div>
                </div>

                {walkInSelectedRoom && walkInEstimatedTotal.nights > 0 && (
                  <div style={styles.stayAllocationCard}>
                    <div style={styles.allocationRow}>
                      <div style={styles.allocationItem}>
                        <span style={styles.allocLabel}>Stay Duration</span>
                        <span style={styles.allocVal}>{walkInEstimatedTotal.nights} Night(s)</span>
                      </div>
                      <div style={styles.allocationItem}>
                        <span style={styles.allocLabel}>Estimated Room Total</span>
                        <span style={{ ...styles.allocVal, color: '#6B0F2A' }}>
                          ₹{walkInEstimatedTotal.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div style={styles.allocationItem}>
                        <span style={styles.allocLabel}>Balance After Advance</span>
                        <span style={styles.allocVal}>
                          ₹{Math.max(0, walkInEstimatedTotal.total - (Number(walkInForm.advanceAmount) || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div style={styles.formGroup}>
                  <label style={styles.label}>Check-in Notes</label>
                  <input
                    type="text"
                    value={walkInForm.notes}
                    onChange={(e) => setWalkInForm({ ...walkInForm, notes: e.target.value })}
                    placeholder="Optional arrival remarks..."
                    style={styles.input}
                  />
                </div>
              </div>

              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.cancelBtn}
                  onClick={() => setWalkInModalOpen(false)}
                  disabled={walkInSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={styles.submitBtn}
                  disabled={walkInSubmitting || !walkInForm.roomId}
                >
                  <LogIn size={16} color="#FAF7F2" />
                  <span>{walkInSubmitting ? 'Checking In...' : 'Complete Walk-in Check-in'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// Royal Burgundy & Off-White Styling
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
    boxShadow: '0 10px 25px rgba(74,9,27,0.22)',
    animation: 'cardEntrance 0.25s ease-out',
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
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 50%, #4A091B 100%)',
    borderRadius: '18px',
    border: '1px solid rgba(243, 229, 208, 0.32)',
    marginBottom: '24px',
    flexWrap: 'wrap',
    gap: '20px',
    boxShadow: '0 16px 36px rgba(74, 9, 27, 0.32)',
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
    backgroundColor: 'rgba(250, 247, 242, 0.14)',
    borderRadius: '20px',
    border: '1px solid rgba(250, 247, 242, 0.36)',
    fontSize: '12px',
    fontWeight: '700',
    color: '#FAF7F2',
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
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 18px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #FAF7F2 65%, #F3E5D0 100%)',
    border: '1px solid rgba(250, 247, 242, 0.9)',
    borderRadius: '10px',
    color: '#6B0F2A',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  walkInHeaderBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 20px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    border: '1px solid #FFFFFF',
    borderRadius: '10px',
    color: '#6B0F2A',
    fontSize: '14px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 6px 16px rgba(42, 4, 15, 0.28)',
    transition: 'all 0.2s ease',
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '20px',
    marginBottom: '28px',
  },
  tabBarCard: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    backgroundColor: '#FFFFFF',
    padding: '16px 20px',
    borderRadius: '14px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 6px 18px rgba(74, 9, 27, 0.05)',
    marginBottom: '24px',
  },
  tabButtonsGroup: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  },
  tabBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    borderRadius: '8px',
    color: '#4A353D',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  tabBtnActive: {
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    borderColor: '#6B0F2A',
    color: '#FAF7F2',
    boxShadow: '0 4px 12px rgba(107, 15, 42, 0.25)',
  },
  filterControlsGroup: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
    flex: '1',
    maxWidth: '460px',
    justifyContent: 'flex-end',
  },
  searchWrapper: {
    position: 'relative',
    flex: '1',
    minWidth: '220px',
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
  filterSelect: {
    padding: '10px 14px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#6B0F2A',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '16px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    overflow: 'hidden',
    boxShadow: '0 8px 24px rgba(74, 9, 27, 0.06)',
  },
  tableHeaderSection: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.12)',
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
    color: '#6B0F2A',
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
    fontWeight: '700',
    color: '#6B0F2A',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    borderBottom: '1px solid rgba(107, 15, 42, 0.16)',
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
  roomCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  roomBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    borderRadius: '6px',
    width: 'fit-content',
  },
  roomBadgeText: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#6B0F2A',
  },
  roomTypeSub: {
    fontSize: '12px',
    color: '#6E5860',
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
  guestPhone: {
    fontSize: '12px',
    color: '#6E5860',
  },
  guestIdBadge: {
    fontSize: '11px',
    color: '#6B0F2A',
    marginTop: '2px',
  },
  durationCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  durationBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 8px',
    backgroundColor: 'rgba(29, 78, 216, 0.08)',
    borderRadius: '4px',
    color: '#1D4ED8',
    fontSize: '12px',
    fontWeight: '600',
    width: 'fit-content',
  },
  dateSub: {
    fontSize: '11px',
    color: '#6E5860',
  },
  expectedOutText: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#231419',
  },
  folioCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  totalAmountVal: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#6B0F2A',
  },
  balanceRow: {
    display: 'flex',
    gap: '6px',
    alignItems: 'center',
  },
  paidBadge: {
    fontSize: '11px',
    color: '#15803D',
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  dueBadge: {
    fontSize: '11px',
    color: '#B91C1C',
    backgroundColor: 'rgba(185, 28, 28, 0.10)',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  settledBadge: {
    fontSize: '11px',
    color: '#15803D',
    fontWeight: '600',
  },
  keyBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    color: '#4A353D',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.14)',
    padding: '4px 8px',
    borderRadius: '4px',
  },
  actionBtnsGroup: {
    display: 'flex',
    gap: '8px',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  viewBtn: {
    padding: '7px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'flex',
  },
  checkoutBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '7px 14px',
    backgroundColor: '#B45309',
    border: 'none',
    borderRadius: '6px',
    color: '#FAF7F2',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  checkinActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 16px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    border: 'none',
    borderRadius: '6px',
    color: '#FAF7F2',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  bookingPill: {
    display: 'inline-block',
    padding: '4px 8px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    borderRadius: '4px',
    fontWeight: '700',
    fontSize: '12px',
    color: '#6B0F2A',
  },
  datesCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  dateRow: {
    display: 'flex',
    gap: '6px',
    fontSize: '12px',
  },
  dateLabel: {
    color: '#6E5860',
    width: '24px',
  },
  dateVal: {
    color: '#231419',
    fontWeight: '500',
  },
  readyBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 8px',
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    borderRadius: '4px',
    color: '#15803D',
    fontSize: '12px',
    fontWeight: '600',
  },
  occupiedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 8px',
    backgroundColor: 'rgba(180, 83, 9, 0.10)',
    borderRadius: '4px',
    color: '#B45309',
    fontSize: '12px',
    fontWeight: '600',
  },
  historyId: {
    fontWeight: '700',
    color: '#6B0F2A',
  },
  roomHistText: {
    fontWeight: '600',
    color: '#231419',
  },
  timeVal: {
    fontSize: '12px',
    color: '#4A353D',
  },
  inHouseText: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#1D4ED8',
  },
  activePill: {
    display: 'inline-block',
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '700',
    backgroundColor: 'rgba(29, 78, 216, 0.10)',
    color: '#1D4ED8',
  },
  completedPill: {
    display: 'inline-block',
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '700',
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    color: '#15803D',
  },
  // Modal Styles
  modalBackdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.6)',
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
    maxWidth: '620px',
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
  guestVerifyCard: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    borderRadius: '10px',
    padding: '16px',
  },
  verifyCardHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '12px',
  },
  verifyCardTitle: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#6B0F2A',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  verifyGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '12px',
    marginBottom: '12px',
  },
  verifyLabel: {
    fontSize: '11px',
    color: '#6E5860',
    display: 'block',
    marginBottom: '2px',
  },
  verifyValue: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#231419',
  },
  verifyValueHighlight: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#6B0F2A',
  },
  checkboxRow: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    cursor: 'pointer',
    marginTop: '6px',
  },
  checkboxInput: {
    accentColor: '#6B0F2A',
    width: '16px',
    height: '16px',
    marginTop: '2px',
    cursor: 'pointer',
  },
  checkboxLabelText: {
    fontSize: '13px',
    color: '#3D2830',
    lineHeight: '1.4',
  },
  stayAllocationCard: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.14)',
    borderRadius: '10px',
    padding: '14px 18px',
  },
  allocationRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '16px',
    flexWrap: 'wrap',
  },
  allocationItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  allocLabel: {
    fontSize: '11px',
    color: '#6E5860',
  },
  allocVal: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#231419',
  },
  formRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '16px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  label: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#4A353D',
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
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '8px',
    color: '#4A353D',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  submitBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 20px',
    backgroundColor: '#6B0F2A',
    border: 'none',
    borderRadius: '8px',
    color: '#FAF7F2',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },
  folioSettlementCard: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.20)',
    borderRadius: '10px',
    padding: '16px',
  },
  folioSettlementHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '12px',
  },
  folioBreakdownBox: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.14)',
    borderRadius: '8px',
    padding: '10px 14px',
    marginBottom: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  folioBreakdownRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '12.5px',
    color: '#3D2830',
  },
  folioSettlementTitle: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#6B0F2A',
    textTransform: 'uppercase',
  },
  folioNumbersGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '12px',
    marginBottom: '12px',
  },
  folioNumBox: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.12)',
    padding: '10px 12px',
    borderRadius: '8px',
    textAlign: 'center',
  },
  folioLabel: {
    fontSize: '11px',
    color: '#6E5860',
    display: 'block',
    marginBottom: '4px',
  },
  folioAmount: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#231419',
  },
  settleOptionsBox: {
    marginTop: '10px',
    padding: '12px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.12)',
    borderRadius: '8px',
  },
  allSettledNote: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    color: '#15803D',
    marginTop: '6px',
  },
}
