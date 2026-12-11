import { useState, useEffect, useCallback } from 'react'
import {
  Shield,
  UserPlus,
  Search,
  Edit2,
  KeyRound,
  UserCheck,
  UserX,
  RefreshCw,
  X,
  Crown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { adminAPI } from '../services/api'
import { useAuth } from '../context/useAuth'

const ROLE_META = {
  SUPER_ADMIN: { label: 'SUPER ADMIN', bg: 'rgba(107, 15, 42, 0.12)', border: 'rgba(107, 15, 42, 0.45)', color: '#6B0F2A' },
  HOTEL_ADMIN: { label: 'HOTEL ADMIN', bg: 'rgba(109, 40, 217, 0.10)', border: 'rgba(109, 40, 217, 0.35)', color: '#6D28D9' },
  MANAGER: { label: 'MANAGER', bg: 'rgba(29, 78, 216, 0.10)', border: 'rgba(29, 78, 216, 0.35)', color: '#1D4ED8' },
  ACCOUNTANT: { label: 'ACCOUNTANT', bg: 'rgba(21, 128, 61, 0.10)', border: 'rgba(21, 128, 61, 0.35)', color: '#15803D' },
  RECEPTIONIST: { label: 'RECEPTIONIST', bg: 'rgba(180, 83, 9, 0.10)', border: 'rgba(180, 83, 9, 0.35)', color: '#B45309' },
  STAFF: { label: 'STAFF', bg: 'rgba(110, 88, 96, 0.12)', border: 'rgba(110, 88, 96, 0.35)', color: '#4A353D' },
}

export default function AdminManagement() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState({ total_users: 0, active_users: 0, active_super_admins: 0, admin_accounts: 0 })
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 12, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role: 'HOTEL_ADMIN',
    status: 'active',
    password: '',
  })

  const [resetModalUser, setResetModalUser] = useState(null)
  const [newPassword, setNewPassword] = useState('')

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await adminAPI.getUsers({
        search: search || undefined,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        page,
        limit: 12,
      })
      if (res?.success && res.data) {
        setUsers(res.data.users || [])
        if (res.data.stats) setStats(res.data.stats)
        if (res.data.pagination) setPagination(res.data.pagination)
      }
    } catch (err) {
      showToast(err?.message || 'Failed to load administrator accounts.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, roleFilter, statusFilter, page])

  useEffect(() => {
    const id = setTimeout(() => { loadUsers() }, 0)
    return () => clearTimeout(id)
  }, [loadUsers])

  const openModal = (target = null) => {
    if (target) {
      setEditing(target)
      setForm({
        full_name: target.full_name || '',
        email: target.email || '',
        phone: target.phone || '',
        role: target.role || 'STAFF',
        status: target.status || 'active',
        password: '',
      })
    } else {
      setEditing(null)
      setForm({
        full_name: '',
        email: '',
        phone: '',
        role: 'HOTEL_ADMIN',
        status: 'active',
        password: '',
      })
    }
    setModalOpen(true)
  }

  const handleSaveUser = async (e) => {
    e.preventDefault()
    if (!form.full_name.trim()) {
      showToast('Full name is required.', 'error')
      return
    }
    if (!editing && (!form.email.trim() || form.password.length < 6)) {
      showToast('Valid email and password (min 6 characters) are required.', 'error')
      return
    }

    try {
      if (editing) {
        await adminAPI.updateUser(editing.id, {
          full_name: form.full_name,
          phone: form.phone,
          role: form.role,
          status: form.status,
        })
        showToast(`Account '${form.full_name}' updated successfully.`)
      } else {
        await adminAPI.createUser(form)
        showToast(`Account '${form.full_name}' created with role ${form.role}.`)
      }
      setModalOpen(false)
      loadUsers()
    } catch (err) {
      showToast(err?.message || 'Operation failed.', 'error')
    }
  }

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active'
    const verb = nextStatus === 'active' ? 'ACTIVATE' : 'DEACTIVATE'
    if (!window.confirm(`Are you sure you want to ${verb} account '${u.email}'?`)) return

    try {
      await adminAPI.toggleUserStatus(u.id, nextStatus)
      showToast(`Account '${u.email}' marked ${nextStatus}.`)
      loadUsers()
    } catch (err) {
      showToast(err?.message || 'Failed to change account status.', 'error')
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error')
      return
    }
    try {
      await adminAPI.resetPassword(resetModalUser.id, newPassword)
      showToast(`Password reset and sessions invalidated for ${resetModalUser.email}.`)
      setResetModalUser(null)
      setNewPassword('')
    } catch (err) {
      showToast(err?.message || 'Failed to reset password.', 'error')
    }
  }

  return (
    <div style={styles.container}>
      {toast && (
        <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A', color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A' }}>
          {toast.message}
        </div>
      )}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}>
            <Crown size={13} color="#6B0F2A" />
            <span>SUPER ADMIN GOVERNANCE • ACCESS CONTROL</span>
          </div>
          <h1 style={styles.title}>Admin &amp; User Management</h1>
          <p style={styles.subtitle}>
            Create administrator accounts, assign RBAC roles, monitor login activity, reset passwords, and control account status
          </p>
        </div>

        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadUsers}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button style={styles.btnGold} onClick={() => openModal()}>
            <UserPlus size={16} />
            <span>Create Admin / User</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={styles.kpiGrid}>
        {[
          { label: 'TOTAL SYSTEM USERS', value: stats.total_users, color: '#6B0F2A' },
          { label: 'ACTIVE ACCOUNTS', value: stats.active_users, color: '#15803D' },
          { label: 'ADMIN ACCOUNTS', value: stats.admin_accounts, color: '#6D28D9' },
          { label: 'ACTIVE SUPER ADMINS', value: stats.active_super_admins, color: '#831434' },
        ].map((k) => (
          <div key={k.label} style={styles.kpiCard}>
            <div style={styles.kpiLabel}>{k.label}</div>
            <div style={{ ...styles.kpiVal, color: k.color }}>{k.value ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={styles.filterBar}>
        <div style={styles.searchBox}>
          <Search size={15} color="#6E5860" />
          <input
            style={styles.searchInput}
            placeholder="Search by full name, email, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <select
          style={styles.input}
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">All Roles</option>
          {Object.keys(ROLE_META).map((r) => (
            <option key={r} value={r}>{ROLE_META[r].label}</option>
          ))}
        </select>
        <select
          style={styles.input}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Directory Table */}
      <div style={styles.card}>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>USER / ADMINISTRATOR</th>
                <th style={styles.th}>ROLE</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>CREATED</th>
                <th style={styles.th}>LAST LOGIN</th>
                <th style={styles.th}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={styles.emptyTd}>Loading administrator directory...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} style={styles.emptyTd}>No matching accounts found.</td></tr>
              ) : (
                users.map((u) => {
                  const rm = ROLE_META[u.role] || ROLE_META.STAFF
                  const isSelf = Number(currentUser?.id) === Number(u.id)
                  return (
                    <tr key={u.id} style={styles.tr}>
                      <td style={styles.td}>
                        <div style={{ fontWeight: '800', color: '#6B0F2A' }}>
                          {u.full_name} {isSelf && <span style={styles.selfTag}>(YOU)</span>}
                        </div>
                        <div style={{ fontSize: '12px', color: '#6E5860' }}>
                          {u.email} {u.phone ? `• ${u.phone}` : ''}
                        </div>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.roleBadge,
                            backgroundColor: rm.bg,
                            borderColor: rm.border,
                            color: rm.color,
                          }}
                        >
                          {rm.label}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.statusBadge,
                            backgroundColor: u.status === 'active' ? 'rgba(21,128,61,0.10)' : 'rgba(185,28,28,0.10)',
                            color: u.status === 'active' ? '#15803D' : '#B91C1C',
                          }}
                        >
                          {String(u.status).toUpperCase()}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div>{u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '-'}</div>
                        {u.created_by_name && <div style={{ fontSize: '11px', color: '#7C656D' }}>by {u.created_by_name}</div>}
                      </td>
                      <td style={styles.td}>
                        <div>{u.last_login_at ? new Date(u.last_login_at).toLocaleString('en-IN') : 'Never'}</div>
                        {u.last_login_ip && <div style={{ fontSize: '11px', color: '#7C656D' }}>IP: {u.last_login_ip}</div>}
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button title="Edit Account & Role" style={styles.iconBtn} onClick={() => openModal(u)}>
                            <Edit2 size={14} />
                          </button>
                          <button
                            title="Reset Password"
                            style={styles.iconBtnBlue}
                            onClick={() => {
                              setResetModalUser(u)
                              setNewPassword('')
                            }}
                          >
                            <KeyRound size={14} />
                          </button>
                          <button
                            title={u.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
                            style={u.status === 'active' ? styles.iconBtnRed : styles.iconBtnGreen}
                            disabled={isSelf}
                            onClick={() => handleToggleStatus(u)}
                          >
                            {u.status === 'active' ? <UserX size={14} /> : <UserCheck size={14} />}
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
        <div style={styles.paginationRow}>
          <span style={{ fontSize: '12.5px', color: '#6E5860' }}>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} accounts)
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button style={styles.pageBtn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={15} />
            </button>
            <button style={styles.pageBtn} disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                <Shield size={18} color="#6B0F2A" />
                <span>{editing ? `Edit Account: ${editing.email}` : 'Create Privileged / Staff Account'}</span>
              </h2>
              <button style={styles.closeBtn} onClick={() => setModalOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSaveUser} style={styles.modalForm}>
              <div style={styles.field}>
                <label style={styles.label}>Full Name *</label>
                <input style={styles.input} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
              </div>
              {!editing && (
                <>
                  <div style={styles.field}>
                    <label style={styles.label}>Email Address *</label>
                    <input type="email" style={styles.input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                  </div>
                  <div style={styles.field}>
                    <label style={styles.label}>Initial Password (min 6 chars) *</label>
                    <input type="password" minLength={6} style={styles.input} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                  </div>
                </>
              )}
              <div style={styles.formGrid}>
                <div style={styles.field}>
                  <label style={styles.label}>Phone</label>
                  <input style={styles.input} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Assigned Role *</label>
                  <select
                    style={styles.input}
                    value={form.role}
                    disabled={editing && Number(editing.id) === Number(currentUser?.id)}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    {Object.keys(ROLE_META).map((r) => (
                      <option key={r} value={r}>{ROLE_META[r].label}</option>
                    ))}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Account Status</label>
                  <select
                    style={styles.input}
                    value={form.status}
                    disabled={editing && Number(editing.id) === Number(currentUser?.id)}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <div style={styles.modalFooter}>
                <button type="button" style={styles.btnSecondary} onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" style={styles.btnGold}>{editing ? 'Save Changes' : 'Create Account'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetModalUser && (
        <div style={styles.modalOverlay}>
          <div style={{ ...styles.modalBox, maxWidth: '440px' }}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                <KeyRound size={18} color="#6B0F2A" />
                <span>Reset Password</span>
              </h2>
              <button style={styles.closeBtn} onClick={() => setResetModalUser(null)}><X size={18} /></button>
            </div>
            <form onSubmit={handleResetPassword} style={styles.modalForm}>
              <p style={{ fontSize: '13px', color: '#4A353D', margin: 0 }}>
                Set a new password for <strong>{resetModalUser.email}</strong>. All existing active sessions for this user will be immediately invalidated.
              </p>
              <div style={styles.field}>
                <label style={styles.label}>New Password (min 6 chars) *</label>
                <input
                  type="password"
                  minLength={6}
                  style={styles.input}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div style={styles.modalFooter}>
                <button type="button" style={styles.btnSecondary} onClick={() => setResetModalUser(null)}>Cancel</button>
                <button type="submit" style={styles.btnGold}>Reset &amp; Revoke Sessions</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1440px', margin: '0 auto' },
  toast: { position: 'fixed', top: '24px', right: '24px', zIndex: 1000, padding: '12px 18px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #6B0F2A', color: '#6B0F2A', fontWeight: '700', fontSize: '13px', boxShadow: '0 10px 28px rgba(74, 9, 27, 0.16)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '18px' },
  badge: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)', border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A' },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  btnGold: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2', fontWeight: '800', fontSize: '13px', cursor: 'pointer' },
  btnSecondary: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF', color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer' },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '18px' },
  kpiCard: { backgroundColor: '#FFFFFF', borderRadius: '12px', padding: '14px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)' },
  kpiLabel: { fontSize: '10.5px', fontWeight: '800', color: '#6E5860', marginBottom: '6px' },
  kpiVal: { fontSize: '22px', fontWeight: '900' },
  filterBar: { display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '18px' },
  searchBox: { display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)', backgroundColor: '#FAF7F2' },
  searchInput: { background: 'transparent', border: 'none', color: '#231419', outline: 'none', width: '100%', fontSize: '13px', padding: '9px 0' },
  input: { padding: '9px 11px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)', backgroundColor: '#FAF7F2', color: '#231419', fontSize: '13px', width: '100%', boxSizing: 'border-box' },
  card: { backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '18px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)' },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '11px 12px', fontSize: '11px', fontWeight: '800', color: '#6B0F2A', backgroundColor: '#FAF7F2', borderBottom: '1px solid rgba(107, 15, 42, 0.18)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid rgba(107, 15, 42, 0.08)' },
  td: { padding: '11px 12px', fontSize: '13px', color: '#3D2830', whiteSpace: 'nowrap' },
  emptyTd: { textAlign: 'center', padding: '32px', color: '#6E5860' },
  selfTag: { fontSize: '10px', padding: '2px 6px', borderRadius: '6px', backgroundColor: 'rgba(107, 15, 42, 0.10)', color: '#6B0F2A', marginLeft: '6px' },
  roleBadge: { padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', border: '1px solid' },
  statusBadge: { padding: '4px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '800' },
  iconBtn: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(107, 15, 42, 0.28)', backgroundColor: '#FAF7F2', color: '#6B0F2A', cursor: 'pointer' },
  iconBtnBlue: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(29, 78, 216, 0.3)', backgroundColor: 'rgba(29, 78, 216, 0.08)', color: '#1D4ED8', cursor: 'pointer' },
  iconBtnGreen: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(21, 128, 61, 0.3)', backgroundColor: 'rgba(21, 128, 61, 0.08)', color: '#15803D', cursor: 'pointer' },
  iconBtnRed: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(185, 28, 28, 0.3)', backgroundColor: 'rgba(185, 28, 28, 0.08)', color: '#B91C1C', cursor: 'pointer' },
  paginationRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(107, 15, 42, 0.10)' },
  pageBtn: { padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FAF7F2', color: '#6B0F2A', cursor: 'pointer' },
  modalOverlay: { position: 'fixed', inset: 0, backgroundColor: 'rgba(35, 20, 25, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' },
  modalBox: { width: '100%', maxWidth: '580px', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid rgba(107, 15, 42, 0.25)', boxShadow: '0 24px 50px rgba(74, 9, 27, 0.2)', padding: '22px', color: '#231419' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  modalTitle: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  closeBtn: { background: 'transparent', border: 'none', color: '#6E5860', cursor: 'pointer' },
  modalForm: { display: 'flex', flexDirection: 'column', gap: '12px' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  modalFooter: { display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' },
}
