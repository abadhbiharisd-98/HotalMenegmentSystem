import { useState, useEffect, useCallback } from 'react'
import { ShieldCheck, Lock, Save, RefreshCw, Crown, CheckCircle2 } from 'lucide-react'
import { adminAPI } from '../services/api'

export default function SecuritySettings() {
  const [form, setForm] = useState({
    session_timeout_hours: 24,
    max_login_attempts: 5,
    lockout_minutes: 15,
    enforce_strong_passwords: true,
    enable_activity_audit_logs: true,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true)
      const res = await adminAPI.getSecuritySettings()
      if (res?.success && res.data) {
        setForm((prev) => ({ ...prev, ...res.data }))
      }
    } catch (err) {
      showToast(err?.message || 'Failed to load security policies.', 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const id = setTimeout(() => { loadSettings() }, 0)
    return () => clearTimeout(id)
  }, [loadSettings])

  const handleSave = async (e) => {
    e.preventDefault()
    try {
      setSaving(true)
      const res = await adminAPI.updateSecuritySettings(form)
      if (res?.success && res.data) {
        setForm((prev) => ({ ...prev, ...res.data }))
        showToast('Security policies updated in PostgreSQL.')
      }
    } catch (err) {
      showToast(err?.message || 'Failed to save security policies.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={styles.container}>
      {toast && <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A', color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A' }}>{toast.message}</div>}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}><Crown size={13} color="#6B0F2A" /><span>ENTERPRISE SECURITY POLICIES</span></div>
          <h1 style={styles.title}>Security Settings</h1>
          <p style={styles.subtitle}>Manage login rate limiting, lockout windows, session expiration, and audit trail enforcement</p>
        </div>
        <button style={styles.btnSecondary} onClick={loadSettings}><RefreshCw size={15} /><span>Reload</span></button>
      </div>

      {loading ? (
        <div style={styles.card}>Loading security configuration...</div>
      ) : (
        <div style={styles.grid}>
          <form onSubmit={handleSave} style={styles.card}>
            <div style={styles.sectionHeader}>
              <Lock size={18} color="#6B0F2A" />
              <h2 style={styles.sectionTitle}>Authentication &amp; Lockout Controls</h2>
            </div>
            <div style={styles.fieldStack}>
              <div style={styles.field}>
                <label style={styles.label}>Session Timeout (Hours)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  style={styles.input}
                  value={form.session_timeout_hours}
                  onChange={(e) => setForm({ ...form, session_timeout_hours: Number(e.target.value) })}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Max Failed Login Attempts Before Lockout</label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  style={styles.input}
                  value={form.max_login_attempts}
                  onChange={(e) => setForm({ ...form, max_login_attempts: Number(e.target.value) })}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Account / IP Lockout Window (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  style={styles.input}
                  value={form.lockout_minutes}
                  onChange={(e) => setForm({ ...form, lockout_minutes: Number(e.target.value) })}
                />
              </div>
              <label style={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Boolean(form.enforce_strong_passwords)}
                  onChange={(e) => setForm({ ...form, enforce_strong_passwords: e.target.checked })}
                />
                <span>Enforce Minimum Password Complexity Rules</span>
              </label>
              <label style={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={Boolean(form.enable_activity_audit_logs)}
                  onChange={(e) => setForm({ ...form, enable_activity_audit_logs: e.target.checked })}
                />
                <span>Record Full Admin &amp; Module Activity Audit Logs</span>
              </label>
              <button type="submit" style={styles.btnGold} disabled={saving}>
                <Save size={15} /><span>{saving ? 'Saving...' : 'Save Security Policies'}</span>
              </button>
            </div>
          </form>

          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <ShieldCheck size={18} color="#15803D" />
              <h2 style={styles.sectionTitle}>Active Hardening Safeguards</h2>
            </div>
            <div style={styles.checkList}>
              {[
                'Bcrypt Salted Password Hashing (10 rounds)',
                'Database-Backed Token Revocation on Logout',
                'Instant Session Invalidation on Account Deactivation / Password Reset',
                'Public Admin Registration Strictly Blocked (HTTP 403)',
                'Last Active SUPER_ADMIN Protected from Deletion or Downgrade',
                'Self-Role & Self-Permission Modification Prevented',
                'Per-Endpoint Backend RBAC Permission Enforcement',
                'Parameterized PostgreSQL Queries (SQL Injection Protected)',
              ].map((item) => (
                <div key={item} style={styles.checkItem}>
                  <CheckCircle2 size={16} color="#15803D" style={{ flexShrink: 0 }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1240px', margin: '0 auto' },
  toast: { position: 'fixed', top: '24px', right: '24px', zIndex: 1000, padding: '12px 18px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #6B0F2A', color: '#6B0F2A', fontWeight: '700', fontSize: '13px', boxShadow: '0 10px 28px rgba(74, 9, 27, 0.16)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' },
  badge: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)', border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A' },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  btnGold: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', padding: '11px 18px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2', fontWeight: '800', fontSize: '13.5px', cursor: 'pointer', marginTop: '6px' },
  btnSecondary: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF', color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px' },
  card: { backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)' },
  sectionHeader: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' },
  sectionTitle: { fontSize: '17px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  fieldStack: { display: 'flex', flexDirection: 'column', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  input: { padding: '10px 12px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)', backgroundColor: '#FAF7F2', color: '#231419', fontSize: '13.5px', width: '100%', boxSizing: 'border-box' },
  checkboxLabel: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#231419', cursor: 'pointer' },
  checkList: { display: 'flex', flexDirection: 'column', gap: '11px' },
  checkItem: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', backgroundColor: '#FAF7F2', fontSize: '13px', color: '#3D2830', border: '1px solid rgba(107, 15, 42, 0.12)' },
}
