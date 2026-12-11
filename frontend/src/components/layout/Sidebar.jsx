import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  BedDouble,
  Users,
  CalendarCheck,
  LogIn,
  CreditCard,
  FileText,
  Receipt,
  UserCheck,
  CalendarDays,
  Banknote,
  Boxes,
  BookOpen,
  Sparkles,
  Wrench,
  BarChart3,
  Settings,
  Shield,
  Key,
  Activity,
  Lock,
  LogOut,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import HotelLogo from '../common/HotelLogo'

const navItems = [
  { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, module: 'dashboard' },
  { name: 'Rooms Management', path: '/rooms', icon: BedDouble, module: 'rooms' },
  { name: 'Guest Management', path: '/guests', icon: Users, module: 'guests' },
  { name: 'Reservations', path: '/reservations', icon: CalendarCheck, module: 'reservations' },
  { name: 'Check-in / Check-out', path: '/check-in-out', icon: LogIn, module: 'check_in_out' },
  { name: 'Payments', path: '/payments', icon: CreditCard, module: 'payments' },
  { name: 'Invoices', path: '/invoices', icon: FileText, module: 'billing' },
  { name: 'Hotel Expenses', path: '/expenses', icon: Receipt, module: 'expenses' },
  { name: 'Staff Management', path: '/staff', icon: UserCheck, module: 'staff' },
  { name: 'Staff Attendance', path: '/attendance', icon: CalendarDays, module: 'attendance' },
  { name: 'Staff Payroll', path: '/payroll', icon: Banknote, module: 'payroll' },
  { name: 'Inventory & Services', path: '/inventory', icon: Boxes, module: 'inventory' },
  { name: 'Digital Register', path: '/digital-register', icon: BookOpen, module: 'digital_registers' },
  { name: 'Housekeeping', path: '/housekeeping', icon: Sparkles, module: 'housekeeping' },
  { name: 'Maintenance', path: '/maintenance', icon: Wrench, module: 'maintenance' },
  { name: 'Reports & Analytics', path: '/reports', icon: BarChart3, module: 'reports' },
  { name: 'Settings', path: '/settings', icon: Settings, module: 'system_settings' },
]

const adminNavItems = [
  { name: 'Admin Management', path: '/admin/users', icon: Shield },
  { name: 'Roles & Permissions', path: '/admin/roles', icon: Key },
  { name: 'Activity Logs', path: '/admin/logs', icon: Activity },
  { name: 'Security Settings', path: '/admin/security', icon: Lock },
]

export default function Sidebar({ isOpen, onClose }) {
  const { logout, user, hasPermission, hasRole } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const visibleNavItems = navItems.filter((item) => hasPermission(item.module, 'VIEW'))
  const isSuperAdmin = hasRole('SUPER_ADMIN')

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && <div style={styles.backdrop} onClick={onClose} />}

      <aside style={{ ...styles.sidebar, ...(isOpen ? styles.sidebarOpen : {}) }}>
        {/* Luxury Brand Header with Custom Logo */}
        <div style={styles.brandContainer}>
          <HotelLogo size={44} showText={true} />
          {isOpen && onClose && (
            <button style={{ ...styles.closeBtn, display: 'inline-flex' }} onClick={onClose} aria-label="Close sidebar">
              <X size={20} color="#FAF7F2" />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav style={styles.navContainer}>
          <div style={styles.navSectionLabel}>ROYAL PALACE MODULES</div>
          <ul style={styles.navList}>
            {visibleNavItems.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={() => onClose && onClose()}
                    style={({ isActive }) => ({
                      ...styles.navLink,
                      ...(isActive ? styles.navLinkActive : {}),
                    })}
                  >
                    {({ isActive }) => (
                      <>
                        <div
                          style={{
                            ...styles.iconBox,
                            backgroundColor: isActive ? 'rgba(250, 247, 242, 0.22)' : 'rgba(250, 247, 242, 0.08)',
                            border: isActive ? '1px solid rgba(250, 247, 242, 0.45)' : '1px solid transparent',
                          }}
                        >
                          <Icon
                            size={18}
                            color={isActive ? '#FAF7F2' : '#E8D5CB'}
                          />
                        </div>
                        <span
                          style={{
                            ...styles.navText,
                            color: isActive ? '#FFFFFF' : '#F3E5D0',
                            fontWeight: isActive ? '700' : '500',
                          }}
                        >
                          {item.name}
                        </span>
                        {isActive && <div style={styles.activeGoldPill} />}
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>

          {isSuperAdmin && (
            <>
              <div style={{ ...styles.navSectionLabel, marginTop: '18px' }}>ADMIN CONTROL PANEL</div>
              <ul style={styles.navList}>
                {adminNavItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.path}>
                      <NavLink
                        to={item.path}
                        onClick={() => onClose && onClose()}
                        style={({ isActive }) => ({
                          ...styles.navLink,
                          ...(isActive ? styles.navLinkActive : {}),
                        })}
                      >
                        {({ isActive }) => (
                          <>
                            <div
                              style={{
                                ...styles.iconBox,
                                backgroundColor: isActive ? 'rgba(250, 247, 242, 0.22)' : 'rgba(250, 247, 242, 0.08)',
                                border: isActive ? '1px solid rgba(250, 247, 242, 0.45)' : '1px solid transparent',
                              }}
                            >
                              <Icon size={18} color={isActive ? '#FAF7F2' : '#E8D5CB'} />
                            </div>
                            <span
                              style={{
                                ...styles.navText,
                                color: isActive ? '#FFFFFF' : '#F3E5D0',
                                fontWeight: isActive ? '700' : '500',
                              }}
                            >
                              {item.name}
                            </span>
                            {isActive && <div style={styles.activeGoldPill} />}
                          </>
                        )}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </nav>

        {/* Luxury Profile & Logout Footer */}
        <div style={styles.footerContainer}>
          <button
            type="button"
            onClick={() => {
              if (onClose) onClose()
              navigate(isSuperAdmin ? '/admin/users' : '/dashboard')
            }}
            title={isSuperAdmin ? 'Open Super Admin Management' : 'Return to Dashboard'}
            style={{
              ...styles.userInfo,
              background: isSuperAdmin ? 'rgba(250, 247, 242, 0.12)' : 'transparent',
              border: isSuperAdmin ? '1px solid rgba(250, 247, 242, 0.25)' : '1px solid transparent',
              borderRadius: '10px',
              padding: '6px 8px',
              cursor: 'pointer',
              width: '100%',
              textAlign: 'left',
            }}
          >
            <div style={styles.avatar}>
              {(user?.full_name || user?.fullName) ? (user.full_name || user.fullName).charAt(0).toUpperCase() : 'G'}
            </div>
            <div style={styles.userMeta}>
              <div style={styles.userName}>{user?.full_name || user?.fullName || 'System Administrator'}</div>
              <div style={styles.userRole}>{String(user?.role || 'STAFF').replace(/_/g, ' ').toUpperCase()}</div>
            </div>
          </button>
          <button style={styles.logoutBtn} onClick={handleLogout} title="Logout">
            <LogOut size={16} color="#FFE4E6" />
            <span style={styles.logoutText}>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  )
}

const styles = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.55)',
    zIndex: 40,
    backdropFilter: 'blur(4px)',
  },
  sidebar: {
    width: '280px',
    background: 'linear-gradient(180deg, #6B0F2A 0%, #520A20 60%, #3E0616 100%)',
    borderRight: '1px solid rgba(243, 229, 208, 0.18)',
    boxShadow: '6px 0 28px rgba(74, 9, 27, 0.22)',
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    position: 'sticky',
    top: 0,
    zIndex: 50,
    flexShrink: 0,
    transition: 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
  },
  sidebarOpen: {
    position: 'fixed',
    left: 0,
    top: 0,
    bottom: 0,
  },
  brandContainer: {
    padding: '20px 18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottom: '1px solid rgba(250, 247, 242, 0.15)',
    background: 'linear-gradient(180deg, rgba(250, 247, 242, 0.08) 0%, transparent 100%)',
  },
  closeBtn: {
    display: 'none',
    padding: '4px',
  },
  navContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '18px 12px',
  },
  navSectionLabel: {
    fontSize: '10px',
    fontWeight: '800',
    color: '#F3E5D0',
    letterSpacing: '1px',
    padding: '0 10px 10px 10px',
    opacity: 0.8,
  },
  navList: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    padding: '9px 12px',
    borderRadius: '10px',
    position: 'relative',
    transition: 'all 0.18s ease',
    border: '1px solid transparent',
  },
  navLinkActive: {
    background: 'linear-gradient(90deg, rgba(250, 247, 242, 0.20) 0%, rgba(250, 247, 242, 0.06) 100%)',
    border: '1px solid rgba(250, 247, 242, 0.36)',
    boxShadow: '0 4px 12px rgba(42, 4, 15, 0.25)',
  },
  iconBox: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: '12px',
    flexShrink: 0,
    transition: 'all 0.18s ease',
  },
  navText: {
    fontSize: '13px',
    flex: 1,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    letterSpacing: '0.2px',
  },
  activeGoldPill: {
    width: '4px',
    height: '18px',
    borderRadius: '4px',
    background: 'linear-gradient(180deg, #FFFFFF 0%, #F3E5D0 100%)',
    boxShadow: '0 0 8px rgba(250, 247, 242, 0.6)',
  },
  footerContainer: {
    padding: '16px',
    borderTop: '1px solid rgba(250, 247, 242, 0.15)',
    backgroundColor: 'rgba(42, 4, 15, 0.45)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  avatar: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    color: '#6B0F2A',
    fontWeight: '900',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '15px',
    boxShadow: '0 4px 10px rgba(42, 4, 15, 0.35)',
  },
  userMeta: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#FAF7F2',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  userRole: {
    fontSize: '9px',
    fontWeight: '800',
    color: '#F3E5D0',
    letterSpacing: '0.6px',
  },
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '9px',
    backgroundColor: 'rgba(250, 247, 242, 0.10)',
    border: '1px solid rgba(250, 247, 242, 0.28)',
    borderRadius: '8px',
    color: '#FFE4E6',
    fontSize: '12.5px',
    fontWeight: '700',
    transition: 'all 0.2s ease',
  },
  logoutText: {
    lineHeight: '1',
  },
}
