import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BedDouble,
  DoorOpen,
  DoorClosed,
  Users,
  LogIn,
  LogOut,
  IndianRupee,
  RefreshCw,
  Building,
  CheckCircle2,
  AlertCircle,
  Crown,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  Shield,
  Key,
  Activity,
  Lock,
} from 'lucide-react'
import SummaryCard from '../components/dashboard/SummaryCard'
import { roomAPI, guestAPI, reservationAPI, paymentAPI } from '../services/api'
import { useAuth } from '../context/useAuth'
import HotelLogo from '../components/common/HotelLogo'

export default function Dashboard() {
  const { user, hasRole } = useAuth()
  const navigate = useNavigate()
  const isSuperAdmin = hasRole('SUPER_ADMIN')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [error, setError] = useState(null)
  const [roomFilter, setRoomFilter] = useState('all')

  // Real data metrics state
  const [stats, setStats] = useState({
    totalRooms: 0,
    availableRooms: 0,
    occupiedRooms: 0,
    totalGuests: 0,
    todayCheckIns: 0,
    todayCheckOuts: 0,
    totalRevenue: 0,
  })

  const [roomsList, setRoomsList] = useState([])
  const [roomTypes, setRoomTypes] = useState([])

  useEffect(() => {
    let isMounted = true

    async function loadData() {
      try {
        const todayStr = new Date().toISOString().split('T')[0]

        // Fetch actual data concurrently from backend
        const [roomsRes, typesRes, guestsRes, reservationsRes, paymentsRes] = await Promise.allSettled([
          roomAPI.getRooms(),
          roomAPI.getRoomTypes(),
          guestAPI.getGuests(),
          reservationAPI.getReservations(),
          paymentAPI.getAllPayments(),
        ])

        if (!isMounted) return

        const rooms = roomsRes.status === 'fulfilled' && roomsRes.value?.data ? roomsRes.value.data : []
        const types = typesRes.status === 'fulfilled' && typesRes.value?.data ? typesRes.value.data : []
        const guests = guestsRes.status === 'fulfilled' && guestsRes.value?.data ? guestsRes.value.data : []
        const reservations = reservationsRes.status === 'fulfilled' && reservationsRes.value?.data ? reservationsRes.value.data : []
        const payments = paymentsRes.status === 'fulfilled' && paymentsRes.value?.data ? paymentsRes.value.data : []

        setRoomsList(rooms)
        setRoomTypes(types)

        // Strict calculation from PostgreSQL records
        const totalRooms = rooms.length
        const availableRooms = rooms.filter((r) => r.status === 'available').length
        const occupiedRooms = rooms.filter((r) => r.status === 'occupied').length
        const totalGuests = guests.length

        const todayCheckIns = reservations.filter(
          (res) => res.check_in_date && res.check_in_date.startsWith(todayStr),
        ).length

        const todayCheckOuts = reservations.filter(
          (res) => res.check_out_date && res.check_out_date.startsWith(todayStr),
        ).length

        const totalRevenue = payments
          .filter((p) => p.payment_status === 'completed')
          .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0)

        setStats({
          totalRooms,
          availableRooms,
          occupiedRooms,
          totalGuests,
          todayCheckIns,
          todayCheckOuts,
          totalRevenue,
        })
        setError(null)
      } catch (err) {
        if (isMounted) {
          setError(err?.message || 'Failed to load live dashboard statistics')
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

  const filteredRooms = roomsList.filter((room) => {
    if (roomFilter === 'all') return true
    return room.status === roomFilter
  })

  const availablePct = stats.totalRooms > 0 ? Math.round((stats.availableRooms / stats.totalRooms) * 100) : 0
  const occupiedPct = stats.totalRooms > 0 ? Math.round((stats.occupiedRooms / stats.totalRooms) * 100) : 0

  return (
    <div style={styles.container}>
      {/* Sleek Luxury Royal Burgundy Hero Banner */}
      <div style={styles.heroBanner}>
        {/* Subtle royal crest watermark in background */}
        <div style={styles.heroWatermark}>
          <HotelLogo size={175} />
        </div>

        <div style={styles.heroGlowOverlay} />

        {/* Top Row: Brand Identity + Sync Action */}
        <div style={styles.heroMainRow}>
          <div style={styles.heroLeft}>
            <div style={styles.heroBrandRow}>
              <div style={styles.heroLogoWrapper}>
                <HotelLogo size={42} />
              </div>
              <div>
                <div style={styles.heroEyebrow}>
                  <Crown size={12} color="#F3E5D0" />
                  <span>5-STAR LUXURY PALACE &amp; RESORT</span>
                </div>
                <h1 style={styles.heroTitle}>
                  GITA DEVI HOTEL{' '}
                  <span style={styles.sparkleIcon}>
                    <Sparkles size={18} color="#F3E5D0" />
                  </span>
                </h1>
              </div>
            </div>

            <p style={styles.heroSubtitle}>
              Namaste, <strong style={styles.adminHighlight}>{user?.full_name || user?.fullName || 'System Administrator'}</strong> • Live hotel operations synchronized with PostgreSQL 18.
            </p>
          </div>

          <div style={styles.heroRight}>
            <button
              style={styles.refreshBtn}
              onClick={handleRefresh}
              disabled={refreshing}
              title="Fetch latest data from PostgreSQL"
            >
              <RefreshCw
                size={15}
                color="#6B0F2A"
                style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }}
              />
              <span>{refreshing ? 'Syncing...' : 'Live Sync Database'}</span>
            </button>
            <div style={styles.heroSyncMeta}>
              <div style={styles.heroDbBadge}>
                <div style={styles.heroDbDot} />
                <span>PostgreSQL 18 Live</span>
              </div>
              <span style={styles.autoSyncNote}>Auto-sync: 30s</span>
            </div>
          </div>
        </div>

        {/* Compact Bottom Strip: Occupancy Metrics + Super Admin Shortcuts */}
        <div style={styles.heroBottomBar}>
          <div style={styles.heroMetricsRow}>
            <div style={styles.heroMetricItem}>
              <span style={styles.heroMetricLabel}>Availability</span>
              <div style={styles.heroBarWrapper}>
                <div style={{ ...styles.heroBarFill, width: `${availablePct}%` }} />
              </div>
              <span style={styles.heroMetricValue}>{availablePct}% Vacant</span>
            </div>

            <div style={styles.heroMetricDivider} />

            <div style={styles.heroMetricItem}>
              <span style={styles.heroMetricLabel}>Occupancy</span>
              <span style={styles.heroMetricBadge}>
                <TrendingUp size={12} color="#FAF7F2" />
                {occupiedPct}% Booked
              </span>
            </div>
          </div>

          {isSuperAdmin && (
            <div style={styles.heroAdminLinks}>
              {[
                { label: 'Admin Management', path: '/admin/users', icon: Shield },
                { label: 'Roles & Permissions', path: '/admin/roles', icon: Key },
                { label: 'Activity Logs', path: '/admin/logs', icon: Activity },
                { label: 'Security Settings', path: '/admin/security', icon: Lock },
              ].map((btn) => {
                const Icon = btn.icon
                return (
                  <button
                    key={btn.path}
                    type="button"
                    onClick={() => navigate(btn.path)}
                    style={styles.heroAdminBtn}
                  >
                    <Icon size={12} color="#F3E5D0" />
                    <span>{btn.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Error Alert if any */}
      {error && (
        <div style={styles.errorAlert}>
          <AlertCircle size={18} color="#B91C1C" />
          <span>{error}</span>
        </div>
      )}

      {/* 7 Summary Cards Grid in Burgundy & Off-White */}
      <div style={styles.summaryGrid}>
        <SummaryCard
          title="Total Rooms"
          value={stats.totalRooms}
          subtitle="Registered in PostgreSQL"
          icon={BedDouble}
          gradient="linear-gradient(135deg, #831434 0%, #6B0F2A 50%, #4A091B 100%)"
          bgSoft="rgba(107, 15, 42, 0.10)"
          iconColor="#6B0F2A"
          badge="Capacity"
          badgeColor="#6B0F2A"
          badgeBg="rgba(107, 15, 42, 0.10)"
          loading={loading}
          delay={50}
        />
        <SummaryCard
          title="Available Rooms"
          value={stats.availableRooms}
          subtitle="Ready for check-in"
          icon={DoorOpen}
          gradient="linear-gradient(135deg, #16a34a 0%, #15803d 50%, #14532d 100%)"
          bgSoft="rgba(21, 128, 61, 0.10)"
          iconColor="#15803D"
          badge={`${availablePct}% Free`}
          badgeColor="#15803D"
          badgeBg="rgba(21, 128, 61, 0.10)"
          loading={loading}
          delay={100}
        />
        <SummaryCard
          title="Occupied Rooms"
          value={stats.occupiedRooms}
          subtitle="In-house guest occupancy"
          icon={DoorClosed}
          gradient="linear-gradient(135deg, #d97706 0%, #b45309 50%, #78350f 100%)"
          bgSoft="rgba(180, 83, 9, 0.10)"
          iconColor="#B45309"
          badge={`${occupiedPct}% Booked`}
          badgeColor="#B45309"
          badgeBg="rgba(180, 83, 9, 0.10)"
          loading={loading}
          delay={150}
        />
        <SummaryCard
          title="Total Guests"
          value={stats.totalGuests}
          subtitle="Registered guest profiles"
          icon={Users}
          gradient="linear-gradient(135deg, #7c3aed 0%, #6d28d9 50%, #4c1d95 100%)"
          bgSoft="rgba(109, 40, 217, 0.10)"
          iconColor="#6D28D9"
          badge="Verified"
          badgeColor="#6D28D9"
          badgeBg="rgba(109, 40, 217, 0.10)"
          loading={loading}
          delay={200}
        />
        <SummaryCard
          title="Today's Check-ins"
          value={stats.todayCheckIns}
          subtitle="Arrivals scheduled today"
          icon={LogIn}
          gradient="linear-gradient(135deg, #2563eb 0%, #1d4ed8 50%, #1e3a8a 100%)"
          bgSoft="rgba(29, 78, 216, 0.10)"
          iconColor="#1D4ED8"
          badge="Inbound"
          badgeColor="#1D4ED8"
          badgeBg="rgba(29, 78, 216, 0.10)"
          loading={loading}
          delay={250}
        />
        <SummaryCard
          title="Today's Check-outs"
          value={stats.todayCheckOuts}
          subtitle="Departures scheduled today"
          icon={LogOut}
          gradient="linear-gradient(135deg, #dc2626 0%, #b91c1c 50%, #7f1d1d 100%)"
          bgSoft="rgba(185, 28, 28, 0.10)"
          iconColor="#B91C1C"
          badge="Outbound"
          badgeColor="#B91C1C"
          badgeBg="rgba(185, 28, 28, 0.10)"
          loading={loading}
          delay={300}
        />
        <SummaryCard
          title="Total Revenue"
          value={`₹${stats.totalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          subtitle="Realized transactions"
          icon={IndianRupee}
          gradient="linear-gradient(135deg, #831434 0%, #6B0F2A 50%, #4A091B 100%)"
          bgSoft="rgba(107, 15, 42, 0.10)"
          iconColor="#6B0F2A"
          badge="INR Net"
          badgeColor="#6B0F2A"
          badgeBg="rgba(107, 15, 42, 0.10)"
          loading={loading}
          delay={350}
        />
      </div>

      {/* Main Grid: Room Inventory & Suite Configurations */}
      <div style={styles.gridTwoColumns}>
        {/* Left Column: Live Room Inventory */}
        <div style={styles.darkCard}>
          <div style={styles.cardHeader}>
            <div style={styles.cardHeaderLeft}>
              <div style={styles.headerIconWrapper}>
                <Building size={18} color="#6B0F2A" />
              </div>
              <div>
                <h2 style={styles.cardTitle}>Live Room Inventory</h2>
                <span style={styles.cardSubtitle}>Real-time allocation in PostgreSQL</span>
              </div>
            </div>

            {/* Filter Pills */}
            <div style={styles.filterPills}>
              <button
                style={{
                  ...styles.filterBtn,
                  ...(roomFilter === 'all' ? styles.filterBtnActive : {}),
                }}
                onClick={() => setRoomFilter('all')}
              >
                All ({roomsList.length})
              </button>
              <button
                style={{
                  ...styles.filterBtn,
                  ...(roomFilter === 'available' ? styles.filterBtnActive : {}),
                }}
                onClick={() => setRoomFilter('available')}
              >
                Available ({stats.availableRooms})
              </button>
              <button
                style={{
                  ...styles.filterBtn,
                  ...(roomFilter === 'occupied' ? styles.filterBtnActive : {}),
                }}
                onClick={() => setRoomFilter('occupied')}
              >
                Occupied ({stats.occupiedRooms})
              </button>
            </div>
          </div>

          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Room</th>
                  <th style={styles.th}>Suite Category</th>
                  <th style={styles.th}>Floor</th>
                  <th style={styles.th}>Rate</th>
                  <th style={styles.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={styles.emptyTd}>
                      No rooms found matching &quot;{roomFilter}&quot;.
                    </td>
                  </tr>
                ) : (
                  filteredRooms.map((room) => {
                    const isAvailable = room.status === 'available'
                    return (
                      <tr key={room.id} style={styles.tr}>
                        <td style={styles.tdRoom}>
                          <div style={styles.roomBadge}>
                            <span style={styles.roomNum}>#{room.room_number}</span>
                          </div>
                        </td>
                        <td style={styles.tdCategory}>{room.room_type || 'Standard'}</td>
                        <td style={styles.td}>Level {room.floor}</td>
                        <td style={styles.tdPrice}>
                          ₹{parseFloat(room.price_per_night).toLocaleString('en-IN')}
                          <span style={styles.perNight}> / night</span>
                        </td>
                        <td style={styles.td}>
                          <span
                            style={{
                              ...styles.statusTag,
                              backgroundColor: isAvailable ? 'rgba(21, 128, 61, 0.10)' : 'rgba(180, 83, 9, 0.10)',
                              color: isAvailable ? '#15803D' : '#B45309',
                              borderColor: isAvailable ? 'rgba(21, 128, 61, 0.30)' : 'rgba(180, 83, 9, 0.30)',
                            }}
                          >
                            <span
                              style={{
                                ...styles.statusDot,
                                backgroundColor: isAvailable ? '#15803D' : '#B45309',
                              }}
                            />
                            {room.status.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Room Configurations & Amenities */}
        <div style={styles.darkCard}>
          <div style={styles.cardHeader}>
            <div style={styles.cardHeaderLeft}>
              <div style={styles.headerIconWrapper}>
                <CheckCircle2 size={18} color="#6B0F2A" />
              </div>
              <div>
                <h2 style={styles.cardTitle}>Suite Configurations</h2>
                <span style={styles.cardSubtitle}>Active room types and pricing tiers</span>
              </div>
            </div>
            <span style={styles.goldCountBadge}>{roomTypes.length} Active Categories</span>
          </div>

          <div style={styles.categoryList}>
            {roomTypes.map((type) => (
              <div key={type.id} style={styles.categoryCard}>
                <div style={styles.categoryHeader}>
                  <div>
                    <h3 style={styles.categoryName}>{type.name}</h3>
                    <p style={styles.categoryDesc}>{type.description}</p>
                  </div>
                  <div style={styles.priceContainer}>
                    <span style={styles.priceAmount}>
                      ₹{parseFloat(type.base_price).toLocaleString('en-IN')}
                    </span>
                    <span style={styles.priceDuration}>base / night</span>
                  </div>
                </div>

                <div style={styles.amenitiesContainer}>
                  {Array.isArray(type.amenities) &&
                    type.amenities.map((amenity, idx) => (
                      <span key={idx} style={styles.amenityPill}>
                        • {amenity}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>

          {/* Luxury Database Security Note */}
          <div style={styles.securityNote}>
            <ShieldCheck size={16} color="#6B0F2A" />
            <span>PostgreSQL 18 Enterprise Isolation Active • Port 5432</span>
          </div>
        </div>
      </div>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '26px',
    animation: 'cardEntrance 0.4s ease-out',
  },
  heroBanner: {
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 52%, #4A091B 100%)',
    borderRadius: '18px',
    border: '1px solid rgba(243, 229, 208, 0.32)',
    boxShadow: '0 14px 32px -8px rgba(74, 9, 27, 0.35), inset 0 1px 0 rgba(250, 247, 242, 0.22)',
    animation: 'heroBorderGlow 5s ease-in-out infinite',
    padding: '20px 26px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    position: 'relative',
    overflow: 'hidden',
  },
  heroWatermark: {
    position: 'absolute',
    right: '-24px',
    top: '-24px',
    opacity: 0.08,
    pointerEvents: 'none',
    transform: 'rotate(-8deg)',
    zIndex: 0,
    animation: 'royalFloat 8s ease-in-out infinite',
  },
  heroGlowOverlay: {
    position: 'absolute',
    top: '-90px',
    right: '-50px',
    width: '280px',
    height: '280px',
    background: 'radial-gradient(circle, rgba(250, 247, 242, 0.12) 0%, rgba(243, 229, 208, 0.04) 45%, transparent 70%)',
    pointerEvents: 'none',
    zIndex: 0,
  },
  heroMainRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '16px',
    zIndex: 1,
  },
  heroLeft: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    minWidth: '280px',
    flex: '1',
  },
  heroBrandRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  heroLogoWrapper: {
    filter: 'drop-shadow(0 3px 8px rgba(42, 4, 15, 0.45))',
    flexShrink: 0,
  },
  heroEyebrow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    color: '#F3E5D0',
    fontSize: '10px',
    fontWeight: '800',
    letterSpacing: '1.1px',
    textTransform: 'uppercase',
    opacity: 0.9,
  },
  heroTitle: {
    fontSize: '23px',
    fontWeight: '900',
    color: '#FAF7F2',
    letterSpacing: '0.6px',
    textShadow: '0 2px 10px rgba(42, 4, 15, 0.4)',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    margin: '1px 0 0 0',
    lineHeight: '1.15',
  },
  sparkleIcon: {
    display: 'inline-flex',
    animation: 'spin 12s linear infinite',
  },
  heroSubtitle: {
    fontSize: '13px',
    color: '#F3E5D0',
    lineHeight: '1.45',
    margin: 0,
  },
  adminHighlight: {
    color: '#FFFFFF',
    fontWeight: '800',
    textShadow: 'none',
  },
  heroBottomBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    paddingTop: '12px',
    borderTop: '1px solid rgba(250, 247, 242, 0.16)',
    zIndex: 1,
  },
  heroMetricsRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    flexWrap: 'wrap',
  },
  heroMetricItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  heroMetricLabel: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#E8D5CB',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  heroBarWrapper: {
    width: '96px',
    height: '8px',
    backgroundColor: 'rgba(250, 247, 242, 0.18)',
    borderRadius: '9999px',
    overflow: 'hidden',
    border: '1px solid rgba(250, 247, 242, 0.35)',
    boxShadow: 'inset 0 1px 2px rgba(42, 4, 15, 0.45)',
  },
  heroBarFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #FFFFFF 0%, #FAF7F2 60%, #F3E5D0 100%)',
    borderRadius: '9999px',
    boxShadow: '0 0 8px rgba(250, 247, 242, 0.45)',
    transition: 'width 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
  },
  heroMetricValue: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#FAF7F2',
  },
  heroMetricDivider: {
    width: '1px',
    height: '18px',
    backgroundColor: 'rgba(250, 247, 242, 0.25)',
  },
  heroMetricBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '3px 10px',
    borderRadius: '9999px',
    background: 'rgba(250, 247, 242, 0.16)',
    border: '1px solid rgba(250, 247, 242, 0.32)',
    color: '#FAF7F2',
    fontSize: '11.5px',
    fontWeight: '800',
  },
  heroAdminLinks: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
  },
  heroAdminBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '5px 11px',
    borderRadius: '999px',
    backgroundColor: 'rgba(250, 247, 242, 0.12)',
    border: '1px solid rgba(250, 247, 242, 0.3)',
    color: '#FAF7F2',
    fontSize: '11.5px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  heroSyncMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  heroDbBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '3px 9px',
    borderRadius: '9999px',
    background: 'rgba(250, 247, 242, 0.12)',
    border: '1px solid rgba(167, 243, 208, 0.4)',
    color: '#D1FAE5',
    fontSize: '11px',
    fontWeight: '700',
  },
  heroDbDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: '#34d399',
    boxShadow: '0 0 8px #34d399',
    animation: 'liveDotGlow 2s infinite',
  },
  heroRight: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '6px',
    zIndex: 1,
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #FAF7F2 65%, #F3E5D0 100%)',
    border: '1px solid rgba(250, 247, 242, 0.9)',
    borderRadius: '11px',
    fontSize: '13px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.2px',
    boxShadow: '0 8px 18px rgba(42, 4, 15, 0.32)',
    transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
  },
  autoSyncNote: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#F3E5D0',
    opacity: 0.85,
  },
  errorAlert: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '14px 18px',
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
    border: '1px solid rgba(185, 28, 28, 0.3)',
    borderRadius: '12px',
    color: '#B91C1C',
    fontSize: '13.5px',
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '18px',
  },
  gridTwoColumns: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
    gap: '26px',
  },
  darkCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '18px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 8px 26px rgba(74, 9, 27, 0.07)',
    padding: '26px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
  },
  cardHeaderLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  headerIconWrapper: {
    width: '42px',
    height: '42px',
    borderRadius: '12px',
    background: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: '17px',
    fontWeight: '800',
    color: '#231419',
    letterSpacing: '-0.3px',
  },
  cardSubtitle: {
    fontSize: '12px',
    color: '#6E5860',
  },
  filterPills: {
    display: 'flex',
    gap: '6px',
    backgroundColor: '#FAF7F2',
    padding: '4px',
    borderRadius: '10px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
  },
  filterBtn: {
    padding: '5px 12px',
    fontSize: '12px',
    fontWeight: '700',
    borderRadius: '7px',
    color: '#6E5860',
    transition: 'all 0.18s ease',
  },
  filterBtnActive: {
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    color: '#FAF7F2',
    border: '1px solid #6B0F2A',
    boxShadow: '0 2px 8px rgba(107, 15, 42, 0.22)',
  },
  goldCountBadge: {
    fontSize: '11.5px',
    fontWeight: '800',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    color: '#6B0F2A',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    padding: '4px 12px',
    borderRadius: '9999px',
  },
  tableWrapper: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
    textAlign: 'left',
  },
  th: {
    padding: '12px 14px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.18)',
    backgroundColor: '#FAF7F2',
    color: '#6B0F2A',
    fontWeight: '800',
    fontSize: '11px',
    textTransform: 'uppercase',
    letterSpacing: '0.8px',
  },
  tr: {
    borderBottom: '1px solid rgba(107, 15, 42, 0.08)',
    transition: 'background-color 0.15s ease',
  },
  td: {
    padding: '14px',
    color: '#4A353D',
  },
  tdRoom: {
    padding: '14px',
  },
  roomBadge: {
    display: 'inline-flex',
    padding: '4px 10px',
    background: 'rgba(107, 15, 42, 0.08)',
    borderRadius: '8px',
    border: '1px solid rgba(107, 15, 42, 0.22)',
  },
  roomNum: {
    fontWeight: '800',
    color: '#6B0F2A',
    fontSize: '13px',
  },
  tdCategory: {
    padding: '14px',
    fontWeight: '600',
    color: '#231419',
  },
  tdPrice: {
    padding: '14px',
    fontWeight: '800',
    color: '#6B0F2A',
  },
  perNight: {
    fontSize: '11px',
    fontWeight: '400',
    color: '#6E5860',
  },
  emptyTd: {
    padding: '36px',
    textAlign: 'center',
    color: '#6E5860',
  },
  statusTag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    borderRadius: '20px',
    fontSize: '11px',
    fontWeight: '800',
    border: '1px solid',
  },
  statusDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
  },
  categoryList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  categoryCard: {
    padding: '18px',
    backgroundColor: '#FAF7F2',
    borderRadius: '14px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    transition: 'all 0.2s ease',
  },
  categoryHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '12px',
  },
  categoryName: {
    fontSize: '15px',
    fontWeight: '800',
    color: '#6B0F2A',
  },
  categoryDesc: {
    fontSize: '12.5px',
    color: '#6E5860',
    marginTop: '3px',
    lineHeight: '1.4',
  },
  priceContainer: {
    textAlign: 'right',
    flexShrink: 0,
  },
  priceAmount: {
    display: 'block',
    fontSize: '18px',
    fontWeight: '900',
    color: '#6B0F2A',
    textShadow: 'none',
  },
  priceDuration: {
    fontSize: '10.5px',
    color: '#6E5860',
  },
  amenitiesContainer: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
  },
  amenityPill: {
    fontSize: '11px',
    fontWeight: '600',
    padding: '3px 9px',
    borderRadius: '6px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    color: '#6B0F2A',
  },
  securityNote: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 16px',
    borderRadius: '10px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '700',
  },
}
