import { useState, useEffect, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Menu,
  Bell,
  Crown,
  Clock,
  CheckCircle,
  ChevronDown,
  Shield,
  Key,
  Activity,
  Lock,
  Settings,
  UserCog,
  LogOut,
  X,
  AlertTriangle,
} from 'lucide-react'
import { healthAPI, authAPI, inventoryAPI, adminAPI } from '../../services/api'
import { useAuth } from '../../context/useAuth'
import HotelLogo from '../common/HotelLogo'

const ROUTE_TITLES = {
  '/dashboard': 'Operations Dashboard',
  '/rooms': 'Rooms Management',
  '/guests': 'Guest Management',
  '/reservations': 'Reservations',
  '/check-in-out': 'Check-in / Check-out',
  '/payments': 'Payments Ledger',
  '/invoices': 'Invoices & Billing',
  '/expenses': 'Hotel Expenses',
  '/staff': 'Staff Management',
  '/attendance': 'Staff Attendance',
  '/payroll': 'Staff Payroll',
  '/inventory': 'Inventory & Services',
  '/digital-register': 'Digital Register',
  '/housekeeping': 'Housekeeping',
  '/maintenance': 'Maintenance',
  '/reports': 'Reports & Analytics',
  '/settings': 'Hotel Settings',
  '/admin/users': 'Admin & User Management',
  '/admin/roles': 'Roles & Permissions',
  '/admin/logs': 'Admin Activity Logs',
  '/admin/security': 'Security Settings',
}

export default function Navbar({ onToggleSidebar }) {
  const { user, logout, updateUserSession, hasRole, hasPermission } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [currentTime, setCurrentTime] = useState(new Date())
  const [dbHealthy, setDbHealthy] = useState(true)

  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [notifLoading, setNotifLoading] = useState(false)

  // Profile & Change Password Modal State
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '' })
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [accountMsg, setAccountMsg] = useState(null)
  const [accountSaving, setAccountSaving] = useState(false)

  const profileMenuRef = useRef(null)
  const notifMenuRef = useRef(null)

  const isSuperAdmin = hasRole('SUPER_ADMIN')
  const canViewSettings = hasPermission('system_settings', 'VIEW')
  const canViewInventory = hasPermission('inventory', 'VIEW')
  const currentTitle = ROUTE_TITLES[location.pathname] || 'Hotel Operations'

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Health status check
  useEffect(() => {
    let isMounted = true
    const checkHealth = async () => {
      try {
        const res = await healthAPI.checkHealth()
        if (isMounted) setDbHealthy(res?.database?.connected ?? true)
      } catch {
        if (isMounted) setDbHealthy(false)
      }
    }
    checkHealth()
    const healthInterval = setInterval(checkHealth, 30000)
    return () => {
      isMounted = false
      clearInterval(healthInterval)
    }
  }, [])

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false)
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false)
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  const loadNotifications = useCallback(async () => {
    try {
      setNotifLoading(true)
      const items = []
      if (canViewInventory) {
        const lowRes = await inventoryAPI.getLowStockAlerts().catch(() => null)
        const lowList = Array.isArray(lowRes?.data) ? lowRes.data : []
        lowList.slice(0, 4).forEach((it) => {
          items.push({
            id: `low-${it.id}`,
            type: 'warning',
            title: `Low Stock: ${it.name}`,
            detail: `Only ${it.current_stock} left (min ${it.min_stock_level})`,
            path: '/inventory',
          })
        })
      }
      if (isSuperAdmin) {
        const logRes = await adminAPI.getActivityLogs({ limit: 4 }).catch(() => null)
        const logs = logRes?.data?.logs || []
        logs.forEach((l) => {
          items.push({
            id: `log-${l.id}`,
            type: 'info',
            title: l.action,
            detail: l.description,
            path: '/admin/logs',
          })
        })
      }
      setNotifications(items)
    } finally {
      setNotifLoading(false)
    }
  }, [canViewInventory, isSuperAdmin])

  const handleToggleNotif = () => {
    const next = !notifOpen
    setNotifOpen(next)
    setProfileMenuOpen(false)
    if (next) loadNotifications()
  }

  const openAccountModal = () => {
    setProfileMenuOpen(false)
    setProfileForm({
      fullName: user?.full_name || user?.fullName || '',
      phone: user?.phone || '',
    })
    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setAccountMsg(null)
    setAccountModalOpen(true)
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!profileForm.fullName.trim()) {
      setAccountMsg({ type: 'error', text: 'Full name is required.' })
      return
    }
    try {
      setAccountSaving(true)
      const res = await authAPI.updateProfile({
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
      })
      if (res?.success && res.data) {
        updateUserSession(res.data)
        setAccountMsg({ type: 'success', text: 'Profile updated successfully.' })
      }
    } catch (err) {
      setAccountMsg({ type: 'error', text: err?.message || 'Failed to update profile.' })
    } finally {
      setAccountSaving(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (passwordForm.newPassword.length < 6) {
      setAccountMsg({ type: 'error', text: 'New password must be at least 6 characters.' })
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setAccountMsg({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    try {
      setAccountSaving(true)
      const res = await authAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      })
      if (res?.success && res.data?.token) {
        updateUserSession(user, res.data.token)
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
        setAccountMsg({ type: 'success', text: 'Password updated and older sessions invalidated.' })
      }
    } catch (err) {
      setAccountMsg({ type: 'error', text: err?.message || 'Failed to change password.' })
    } finally {
      setAccountSaving(false)
    }
  }

  const handleSignOut = async () => {
    setProfileMenuOpen(false)
    await logout()
    navigate('/login')
  }

  const goTo = (path) => {
    setProfileMenuOpen(false)
    setNotifOpen(false)
    navigate(path)
  }

  const displayName = user?.full_name || user?.fullName || 'System Administrator'
  const displayRole = String(user?.role || 'STAFF').replace(/_/g, ' ').toUpperCase()

  return (
    <>
      <header style={styles.header}>
        <div style={styles.leftSection}>
          <button style={styles.menuBtn} onClick={onToggleSidebar} aria-label="Toggle Menu">
            <Menu size={20} color="#6B0F2A" />
          </button>
          <div style={styles.breadcrumb}>
            <div style={styles.hotelPill}>
              <HotelLogo size={26} />
              <span style={styles.hotelName}>GITA DEVI HOTEL</span>
            </div>
            <span style={styles.breadcrumbDivider}>›</span>
            <span style={styles.breadcrumbCurrent}>{currentTitle}</span>
          </div>
        </div>

        <div style={styles.rightSection}>
          {/* Live Date and Time */}
          <div style={styles.timeBadge}>
            <Clock size={14} color="#6B0F2A" />
            <span style={styles.timeText}>
              {currentTime.toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}{' '}
              • {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>

          {/* Database Health Badge */}
          <div
            style={{
              ...styles.statusBadge,
              backgroundColor: dbHealthy ? 'rgba(21, 128, 61, 0.10)' : 'rgba(185, 28, 28, 0.10)',
              borderColor: dbHealthy ? 'rgba(21, 128, 61, 0.35)' : 'rgba(185, 28, 28, 0.35)',
              color: dbHealthy ? '#15803D' : '#B91C1C',
            }}
            title={dbHealthy ? 'PostgreSQL 18 Connected on Port 5432' : 'Database disconnected'}
          >
            <div
              style={{
                ...styles.statusDot,
                backgroundColor: dbHealthy ? '#15803D' : '#B91C1C',
                animation: dbHealthy ? 'liveDotGlow 2s infinite' : 'none',
              }}
            />
            <span>{dbHealthy ? 'DB Active' : 'DB Offline'}</span>
            {dbHealthy && <CheckCircle size={13} color="#15803D" />}
          </div>

          {/* Notification Bell with Live Popover */}
          <div style={styles.dropdownWrap} ref={notifMenuRef}>
            <button
              type="button"
              style={styles.notificationBtn}
              onClick={handleToggleNotif}
              title="System Alerts & Recent Activity"
              aria-expanded={notifOpen}
            >
              <Bell size={17} color="#6B0F2A" />
              <div style={styles.notificationDot} />
            </button>

            {notifOpen && (
              <div style={styles.dropdownPanel}>
                <div style={styles.dropdownHeader}>
                  <span style={styles.dropdownTitle}>Live System Alerts</span>
                  <button type="button" style={styles.miniLink} onClick={loadNotifications}>Refresh</button>
                </div>
                {notifLoading ? (
                  <div style={styles.dropdownEmpty}>Loading alerts...</div>
                ) : notifications.length === 0 ? (
                  <div style={styles.dropdownEmpty}>All systems operational. No pending alerts.</div>
                ) : (
                  <div style={styles.notifList}>
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        style={styles.notifItem}
                        onClick={() => goTo(n.path)}
                      >
                        <AlertTriangle size={14} color={n.type === 'warning' ? '#B45309' : '#1D4ED8'} style={{ flexShrink: 0 }} />
                        <div style={{ textAlign: 'left', minWidth: 0 }}>
                          <div style={styles.notifTitle}>{n.title}</div>
                          <div style={styles.notifDetail}>{n.detail}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Admin / User Profile Pill */}
          <div style={styles.dropdownWrap} ref={profileMenuRef}>
            <button
              type="button"
              style={styles.profilePill}
              onClick={() => {
                setProfileMenuOpen((v) => !v)
                setNotifOpen(false)
              }}
              aria-expanded={profileMenuOpen}
              title="Open Account & Admin Menu"
            >
              <div style={styles.profileAvatar}>
                <Crown size={15} color="#FAF7F2" />
              </div>
              <div style={styles.profileText}>
                <span style={styles.profileName}>{displayName}</span>
                <span style={styles.profileRole}>{displayRole}</span>
              </div>
              <ChevronDown
                size={14}
                color="#6B0F2A"
                style={{ transform: profileMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
              />
            </button>

            {profileMenuOpen && (
              <div style={{ ...styles.dropdownPanel, width: '270px' }}>
                <div style={styles.profileHeaderCard}>
                  <div style={{ fontWeight: '800', color: '#6B0F2A', fontSize: '13.5px' }}>{displayName}</div>
                  <div style={{ fontSize: '11.5px', color: '#6E5860', marginTop: '2px' }}>{user?.email}</div>
                  <div style={styles.rolePillInline}>{displayRole}</div>
                </div>

                <div style={styles.menuList}>
                  <button type="button" style={styles.menuItem} onClick={openAccountModal}>
                    <UserCog size={15} color="#6B0F2A" />
                    <span>My Profile &amp; Password</span>
                  </button>

                  {isSuperAdmin && (
                    <>
                      <div style={styles.menuDivider}>ADMIN CONTROL PANEL</div>
                      <button type="button" style={styles.menuItem} onClick={() => goTo('/admin/users')}>
                        <Shield size={15} color="#6B0F2A" />
                        <span>Admin Management</span>
                      </button>
                      <button type="button" style={styles.menuItem} onClick={() => goTo('/admin/roles')}>
                        <Key size={15} color="#6B0F2A" />
                        <span>Roles &amp; Permissions</span>
                      </button>
                      <button type="button" style={styles.menuItem} onClick={() => goTo('/admin/logs')}>
                        <Activity size={15} color="#6B0F2A" />
                        <span>Activity Logs</span>
                      </button>
                      <button type="button" style={styles.menuItem} onClick={() => goTo('/admin/security')}>
                        <Lock size={15} color="#6B0F2A" />
                        <span>Security Settings</span>
                      </button>
                    </>
                  )}

                  {canViewSettings && (
                    <button type="button" style={styles.menuItem} onClick={() => goTo('/settings')}>
                      <Settings size={15} color="#6E5860" />
                      <span>Hotel Settings</span>
                    </button>
                  )}

                  <div style={styles.menuSeparator} />
                  <button type="button" style={{ ...styles.menuItem, color: '#B91C1C' }} onClick={handleSignOut}>
                    <LogOut size={15} color="#B91C1C" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Account Profile & Change Password Modal */}
      {accountModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                <UserCog size={18} color="#6B0F2A" />
                <span>Account Profile &amp; Security</span>
              </h2>
              <button type="button" style={styles.closeBtn} onClick={() => setAccountModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            {accountMsg && (
              <div
                style={{
                  ...styles.msgBox,
                  borderColor: accountMsg.type === 'error' ? '#B91C1C' : '#15803D',
                  color: accountMsg.type === 'error' ? '#B91C1C' : '#15803D',
                }}
              >
                {accountMsg.text}
              </div>
            )}

            <form onSubmit={handleSaveProfile} style={styles.modalSection}>
              <div style={styles.sectionSub}>PROFILE DETAILS ({displayRole})</div>
              <div style={styles.field}>
                <label style={styles.label}>Full Name *</label>
                <input
                  style={styles.input}
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Phone</label>
                <input
                  style={styles.input}
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
              </div>
              <button type="submit" style={styles.btnGold} disabled={accountSaving}>
                {accountSaving ? 'Saving...' : 'Update Profile'}
              </button>
            </form>

            <form onSubmit={handleChangePassword} style={{ ...styles.modalSection, marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(107, 15, 42, 0.16)' }}>
              <div style={styles.sectionSub}>CHANGE PASSWORD</div>
              <div style={styles.field}>
                <label style={styles.label}>Current Password *</label>
                <input
                  type="password"
                  style={styles.input}
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  required
                />
              </div>
              <div style={styles.formRow}>
                <div style={styles.field}>
                  <label style={styles.label}>New Password (min 6) *</label>
                  <input
                    type="password"
                    minLength={6}
                    style={styles.input}
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    required
                  />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Confirm Password *</label>
                  <input
                    type="password"
                    minLength={6}
                    style={styles.input}
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    required
                  />
                </div>
              </div>
              <button type="submit" style={styles.btnSecondary} disabled={accountSaving}>
                {accountSaving ? 'Updating...' : 'Change Password & Revoke Old Sessions'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

const styles = {
  header: {
    height: '70px',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    borderBottom: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 4px 18px -2px rgba(74, 9, 27, 0.08)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 22px',
    position: 'sticky',
    top: 0,
    zIndex: 30,
    gap: '12px',
  },
  leftSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    minWidth: 0,
  },
  menuBtn: {
    padding: '8px',
    borderRadius: '10px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  breadcrumb: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '13.5px',
    minWidth: 0,
  },
  hotelPill: {
    padding: '4px 12px 4px 6px',
    borderRadius: '24px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 60%, #4A091B 100%)',
    border: '1px solid rgba(107, 15, 42, 0.4)',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    boxShadow: '0 4px 12px rgba(107, 15, 42, 0.2)',
    flexShrink: 0,
  },
  hotelName: {
    color: '#FAF7F2',
    fontWeight: '800',
    fontSize: '13px',
    letterSpacing: '1px',
    textShadow: 'none',
    whiteSpace: 'nowrap',
  },
  breadcrumbDivider: {
    color: '#6B0F2A',
    fontSize: '14px',
    opacity: 0.65,
  },
  breadcrumbCurrent: {
    color: '#231419',
    fontWeight: '700',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  rightSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexShrink: 0,
  },
  timeBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#4A353D',
    backgroundColor: '#FAF7F2',
    padding: '6px 12px',
    borderRadius: '9999px',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    whiteSpace: 'nowrap',
  },
  timeText: { color: '#3D2830' },
  statusBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '7px',
    padding: '5px 11px',
    borderRadius: '9999px',
    border: '1px solid',
    fontSize: '11.5px',
    fontWeight: '700',
    whiteSpace: 'nowrap',
  },
  statusDot: { width: '7px', height: '7px', borderRadius: '50%' },
  dropdownWrap: { position: 'relative' },
  notificationBtn: {
    width: '38px',
    height: '38px',
    borderRadius: '10px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    top: '8px',
    right: '8px',
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: '#6B0F2A',
    boxShadow: '0 0 6px rgba(107, 15, 42, 0.5)',
  },
  profilePill: {
    display: 'flex',
    alignItems: 'center',
    gap: '9px',
    padding: '4px 12px 4px 6px',
    borderRadius: '9999px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.28)',
    boxShadow: '0 2px 10px rgba(107, 15, 42, 0.08)',
    cursor: 'pointer',
    maxWidth: '250px',
  },
  profileAvatar: {
    width: '30px',
    height: '30px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 60%, #4A091B 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(107, 15, 42, 0.3)',
    flexShrink: 0,
  },
  profileText: {
    display: 'flex',
    flexDirection: 'column',
    lineHeight: '1.2',
    textAlign: 'left',
    minWidth: 0,
  },
  profileName: {
    fontSize: '12.5px',
    fontWeight: '700',
    color: '#231419',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  profileRole: {
    fontSize: '9.5px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.6px',
    whiteSpace: 'nowrap',
  },
  dropdownPanel: {
    position: 'absolute',
    top: 'calc(100% + 10px)',
    right: 0,
    width: '300px',
    backgroundColor: '#FFFFFF',
    borderRadius: '14px',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    boxShadow: '0 18px 40px rgba(74, 9, 27, 0.16)',
    padding: '12px',
    zIndex: 100,
  },
  dropdownHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '8px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.12)',
    marginBottom: '8px',
  },
  dropdownTitle: { fontSize: '12.5px', fontWeight: '800', color: '#6B0F2A' },
  miniLink: { background: 'transparent', border: 'none', color: '#6B0F2A', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer' },
  dropdownEmpty: { fontSize: '12px', color: '#6E5860', padding: '12px 4px', textAlign: 'center' },
  notifList: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '280px', overflowY: 'auto' },
  notifItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
    padding: '8px',
    borderRadius: '8px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.12)',
    cursor: 'pointer',
    width: '100%',
  },
  notifTitle: { fontSize: '12px', fontWeight: '700', color: '#231419', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  notifDetail: { fontSize: '11px', color: '#6E5860', marginTop: '2px', whiteSpace: 'normal', lineHeight: 1.3 },
  profileHeaderCard: {
    padding: '10px',
    borderRadius: '10px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    marginBottom: '8px',
  },
  rolePillInline: {
    display: 'inline-block',
    marginTop: '6px',
    padding: '2px 8px',
    borderRadius: '999px',
    fontSize: '10px',
    fontWeight: '800',
    backgroundColor: 'rgba(107, 15, 42, 0.10)',
    color: '#6B0F2A',
  },
  menuList: { display: 'flex', flexDirection: 'column', gap: '3px' },
  menuItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '9px 10px',
    borderRadius: '8px',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#231419',
    fontSize: '12.5px',
    fontWeight: '600',
    cursor: 'pointer',
    textAlign: 'left',
    width: '100%',
  },
  menuDivider: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#6B0F2A',
    letterSpacing: '0.8px',
    padding: '8px 10px 4px',
  },
  menuSeparator: { height: '1px', backgroundColor: 'rgba(107, 15, 42, 0.12)', margin: '6px 0' },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '16px',
  },
  modalBox: {
    width: '100%',
    maxWidth: '500px',
    backgroundColor: '#FFFFFF',
    borderRadius: '16px',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    boxShadow: '0 24px 50px rgba(74, 9, 27, 0.2)',
    padding: '22px',
    color: '#231419',
  },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' },
  modalTitle: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  closeBtn: { background: 'transparent', border: 'none', color: '#6E5860', cursor: 'pointer' },
  msgBox: { padding: '10px 12px', borderRadius: '8px', backgroundColor: '#FAF7F2', border: '1px solid', fontSize: '12.5px', marginBottom: '12px' },
  modalSection: { display: 'flex', flexDirection: 'column', gap: '10px' },
  sectionSub: { fontSize: '11px', fontWeight: '800', color: '#6B0F2A', letterSpacing: '0.6px' },
  formRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' },
  field: { display: 'flex', flexDirection: 'column', gap: '4px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  input: {
    padding: '9px 11px',
    borderRadius: '8px',
    border: '1px solid rgba(107, 15, 42, 0.24)',
    backgroundColor: '#FAF7F2',
    color: '#231419',
    fontSize: '13px',
  },
  btnGold: {
    padding: '10px 14px',
    borderRadius: '9px',
    border: 'none',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    color: '#FAF7F2',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer',
  },
  btnSecondary: {
    padding: '10px 14px',
    borderRadius: '9px',
    border: '1px solid rgba(107, 15, 42, 0.30)',
    backgroundColor: '#FAF7F2',
    color: '#6B0F2A',
    fontWeight: '700',
    fontSize: '13px',
    cursor: 'pointer',
  },
}
