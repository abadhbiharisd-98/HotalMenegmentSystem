import { useState, useEffect, useCallback, useMemo } from 'react'
import { Key, Save, RefreshCw, Crown, CheckSquare, Square } from 'lucide-react'
import { adminAPI } from '../services/api'

const ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT', 'MANAGE']

export default function RolesPermissions() {
  const [roles, setRoles] = useState([])
  const [allPermissions, setAllPermissions] = useState([])
  const [selectedRoleId, setSelectedRoleId] = useState(null)
  const [selectedCodes, setSelectedCodes] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [rolesRes, permsRes] = await Promise.all([adminAPI.getRoles(), adminAPI.getPermissions()])
      if (rolesRes?.success && Array.isArray(rolesRes.data)) {
        setRoles(rolesRes.data)
        const initial = rolesRes.data.find((r) => r.id === selectedRoleId) || rolesRes.data[0]
        if (initial) {
          setSelectedRoleId(initial.id)
          setSelectedCodes(new Set(initial.permissionCodes || []))
        }
      }
      if (permsRes?.success && Array.isArray(permsRes.data)) {
        setAllPermissions(permsRes.data)
      }
    } catch (err) {
      showToast(err?.message || 'Failed to load RBAC matrix.', 'error')
    } finally {
      setLoading(false)
    }
  }, [selectedRoleId])

  useEffect(() => {
    const id = setTimeout(() => { loadData() }, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const selectedRole = useMemo(() => roles.find((r) => r.id === selectedRoleId) || null, [roles, selectedRoleId])

  const modulesList = useMemo(() => {
    const set = new Set(allPermissions.map((p) => p.module))
    return Array.from(set)
  }, [allPermissions])

  const selectRole = (role) => {
    setSelectedRoleId(role.id)
    setSelectedCodes(new Set(role.permissionCodes || []))
  }

  const togglePermission = (code) => {
    if (selectedRole?.code === 'SUPER_ADMIN' && (code.startsWith('admin_management.') || code.startsWith('system_settings.'))) {
      showToast('Super Admin governance permissions cannot be revoked.', 'error')
      return
    }
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  const toggleModuleRow = (mod) => {
    const rowCodes = ACTIONS.map((a) => `${mod}.${a}`)
    const allChecked = rowCodes.every((c) => selectedCodes.has(c))
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      rowCodes.forEach((c) => {
        if (allChecked) {
          if (!(selectedRole?.code === 'SUPER_ADMIN' && (mod === 'admin_management' || mod === 'system_settings'))) {
            next.delete(c)
          }
        } else {
          next.add(c)
        }
      })
      return next
    })
  }

  const handleSavePermissions = async () => {
    if (!selectedRole) return
    try {
      setSaving(true)
      const res = await adminAPI.updateRolePermissions(selectedRole.id, Array.from(selectedCodes))
      if (res?.success) {
        showToast(`Saved ${res.data.permissionCodes.length} permissions for ${selectedRole.name}.`)
        loadData()
      }
    } catch (err) {
      showToast(err?.message || 'Failed to save role permissions.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={styles.container}>
      {toast && <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A', color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A' }}>{toast.message}</div>}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}><Crown size={13} color="#6B0F2A" /><span>RBAC PERMISSION MATRIX • LEAST PRIVILEGE</span></div>
          <h1 style={styles.title}>Roles &amp; Permissions</h1>
          <p style={styles.subtitle}>Configure granular module permissions (VIEW, CREATE, EDIT, DELETE, APPROVE, EXPORT, MANAGE) per role</p>
        </div>
        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadData}><RefreshCw size={15} /><span>Reload</span></button>
          <button style={styles.btnGold} onClick={handleSavePermissions} disabled={saving || !selectedRole}>
            <Save size={15} /><span>{saving ? 'Saving...' : 'Save Role Permissions'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div style={styles.card}>Loading roles and permissions matrix...</div>
      ) : (
        <div style={styles.layout}>
          {/* Role List Sidebar */}
          <div style={styles.roleCol}>
            {roles.map((r) => {
              const active = r.id === selectedRoleId
              return (
                <button key={r.id} style={active ? styles.roleCardActive : styles.roleCard} onClick={() => selectRole(r)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span style={{ fontWeight: '800', color: active ? '#FAF7F2' : '#231419', fontSize: '14px' }}>{r.name}</span>
                    <span style={{ ...styles.countPill, ...(active ? { backgroundColor: 'rgba(250,247,242,0.18)', color: '#FAF7F2' } : {}) }}>{r.user_count} users</span>
                  </div>
                  <div style={{ fontSize: '11px', color: active ? '#F3E5D0' : '#6B0F2A', fontWeight: '700', marginTop: '3px' }}>{r.code} • Level {r.hierarchy_level}</div>
                  <div style={{ fontSize: '12px', color: active ? '#E8D5CB' : '#6E5860', marginTop: '6px', textAlign: 'left', lineHeight: 1.4 }}>{r.description}</div>
                  <div style={{ fontSize: '11px', color: active ? '#D1FAE5' : '#15803D', marginTop: '8px', fontWeight: '700' }}>
                    {r.permissionCodes?.length || 0} active permissions
                  </div>
                </button>
              )
            })}
          </div>

          {/* Matrix Grid */}
          <div style={styles.card}>
            <div style={styles.matrixHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Key size={18} color="#6B0F2A" />
                <h2 style={styles.matrixTitle}>
                  {selectedRole ? `${selectedRole.name} (${selectedCodes.size} selected)` : 'Select a Role'}
                </h2>
              </div>
            </div>
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>MODULE</th>
                    {ACTIONS.map((a) => <th key={a} style={{ ...styles.th, textAlign: 'center' }}>{a}</th>)}
                    <th style={{ ...styles.th, textAlign: 'center' }}>ALL</th>
                  </tr>
                </thead>
                <tbody>
                  {modulesList.map((mod) => {
                    const rowCodes = ACTIONS.map((a) => `${mod}.${a}`)
                    const allChecked = rowCodes.every((c) => selectedCodes.has(c))
                    return (
                      <tr key={mod} style={styles.tr}>
                        <td style={{ ...styles.td, fontWeight: '700', color: '#6B0F2A' }}>
                          {mod.replace(/_/g, ' ').toUpperCase()}
                        </td>
                        {ACTIONS.map((act) => {
                          const code = `${mod}.${act}`
                          const checked = selectedCodes.has(code)
                          return (
                            <td key={act} style={{ ...styles.td, textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => togglePermission(code)}
                                style={styles.checkBtn}
                                title={code}
                              >
                                {checked ? <CheckSquare size={18} color="#6B0F2A" /> : <Square size={18} color="#9E8B92" />}
                              </button>
                            </td>
                          )
                        })}
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <button type="button" style={styles.rowToggleBtn} onClick={() => toggleModuleRow(mod)}>
                            {allChecked ? 'Clear' : 'All'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1480px', margin: '0 auto' },
  toast: { position: 'fixed', top: '24px', right: '24px', zIndex: 1000, padding: '12px 18px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #6B0F2A', color: '#6B0F2A', fontWeight: '700', fontSize: '13px', boxShadow: '0 10px 28px rgba(74, 9, 27, 0.16)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' },
  badge: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)', border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A' },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  btnGold: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2', fontWeight: '800', fontSize: '13px', cursor: 'pointer' },
  btnSecondary: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF', color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer' },
  layout: { display: 'grid', gridTemplateColumns: 'minmax(260px, 320px) 1fr', gap: '18px', alignItems: 'start' },
  roleCol: { display: 'flex', flexDirection: 'column', gap: '10px' },
  roleCard: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '14px', borderRadius: '14px', border: '1px solid rgba(107, 15, 42, 0.16)', backgroundColor: '#FFFFFF', cursor: 'pointer', boxShadow: '0 4px 12px rgba(74, 9, 27, 0.05)' },
  roleCardActive: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '14px', borderRadius: '14px', border: '1px solid #6B0F2A', background: 'linear-gradient(135deg, #7B1130 0%, #4A091B 100%)', cursor: 'pointer', boxShadow: '0 8px 20px rgba(74, 9, 27, 0.22)' },
  countPill: { padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(107, 15, 42, 0.10)', color: '#6B0F2A' },
  card: { backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '18px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)' },
  matrixHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' },
  matrixTitle: { fontSize: '17px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '10px', fontSize: '11px', fontWeight: '800', color: '#6B0F2A', backgroundColor: '#FAF7F2', borderBottom: '1px solid rgba(107, 15, 42, 0.18)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid rgba(107, 15, 42, 0.08)' },
  td: { padding: '9px 10px', fontSize: '12.5px', color: '#3D2830', whiteSpace: 'nowrap' },
  checkBtn: { background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', display: 'inline-flex' },
  rowToggleBtn: { padding: '4px 9px', borderRadius: '6px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FAF7F2', color: '#6B0F2A', fontSize: '11px', fontWeight: '700', cursor: 'pointer' },
}
