import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/useAuth'

export default function ProtectedRoute({ requiredPermission = null, requiredRoles = null, children = null }) {
  const { isAuthenticated, loading, hasPermission, hasRole, user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={styles.loadingText}>Verifying Security Session...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  let allowed = true
  if (requiredRoles && Array.isArray(requiredRoles)) {
    allowed = hasRole(...requiredRoles)
  }
  if (allowed && requiredPermission) {
    const [mod, act = 'VIEW'] = requiredPermission.split('.')
    allowed = hasPermission(mod, act)
  }

  if (!allowed) {
    return (
      <div style={styles.deniedWrap}>
        <div style={styles.deniedCard}>
          <div style={styles.deniedIcon}>
            <ShieldAlert size={36} color="#B91C1C" />
          </div>
          <h2 style={styles.deniedTitle}>Access Restricted (403)</h2>
          <p style={styles.deniedText}>
            Your current role (<strong>{String(user?.role || 'STAFF').replace('_', ' ')}</strong>) does not have
            authorization to view this module. Contact the Super Administrator if access is required.
          </p>
          <button style={styles.backBtn} onClick={() => navigate('/dashboard')}>
            <ArrowLeft size={16} />
            <span>Return to Dashboard</span>
          </button>
        </div>
      </div>
    )
  }

  return children || <Outlet />
}

const styles = {
  loadingContainer: {
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF7F2',
    gap: '16px',
  },
  spinner: {
    width: '40px',
    height: '40px',
    border: '3px solid rgba(107, 15, 42, 0.18)',
    borderTopColor: '#6B0F2A',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  loadingText: {
    color: '#4A353D',
    fontSize: '15px',
    fontWeight: '600',
  },
  deniedWrap: {
    padding: '48px 20px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deniedCard: {
    maxWidth: '500px',
    width: '100%',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(185, 28, 28, 0.3)',
    borderRadius: '18px',
    padding: '36px 28px',
    textAlign: 'center',
    color: '#231419',
    boxShadow: '0 12px 30px rgba(74, 9, 27, 0.08)',
  },
  deniedIcon: {
    width: '68px',
    height: '68px',
    borderRadius: '50%',
    backgroundColor: 'rgba(185, 28, 28, 0.10)',
    border: '1px solid rgba(185, 28, 28, 0.30)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '16px',
  },
  deniedTitle: { fontSize: '22px', fontWeight: '900', color: '#B91C1C', margin: '0 0 10px' },
  deniedText: { fontSize: '13.5px', color: '#4A353D', lineHeight: 1.6, margin: '0 0 22px' },
  backBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    borderRadius: '10px',
    border: 'none',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    color: '#FAF7F2',
    fontWeight: '800',
    fontSize: '13px',
    cursor: 'pointer',
  },
}
