import { useState, useEffect, useCallback } from 'react'
import { Settings as SettingsIcon, Building2, Percent, FileText, Bell, Save, RefreshCw, Crown } from 'lucide-react'
import { settingsAPI } from '../services/api'

export default function Settings() {
  const [form, setForm] = useState({
    hotel_name: 'GITA DEVI HOTEL',
    tagline: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    pincode: '',
    gst_number: '',
    pan_number: '',
    default_room_gst_rate: 12,
    default_service_gst_rate: 18,
    default_item_gst_rate: 18,
    currency_code: 'INR',
    currency_symbol: '₹',
    check_in_time: '14:00',
    check_out_time: '11:00',
    invoice_prefix: 'INV-',
    invoice_terms: '',
    invoice_footer_note: '',
    low_stock_alert_threshold: 5,
    enable_auto_gst: true,
    enable_low_stock_alerts: true,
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
      const res = await settingsAPI.getSettings()
      if (res?.success && res.data) {
        setForm((prev) => ({ ...prev, ...res.data }))
      }
    } catch (err) {
      showToast(err?.message || 'Failed to load hotel settings.', 'error')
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
    if (!form.hotel_name.trim()) {
      showToast('Hotel Name is required.', 'error')
      return
    }
    try {
      setSaving(true)
      const res = await settingsAPI.updateSettings({
        ...form,
        default_room_gst_rate: Number(form.default_room_gst_rate),
        default_service_gst_rate: Number(form.default_service_gst_rate),
        default_item_gst_rate: Number(form.default_item_gst_rate),
        low_stock_alert_threshold: Number(form.low_stock_alert_threshold),
      })
      if (res?.success && res.data) {
        setForm((prev) => ({ ...prev, ...res.data }))
        showToast('Hotel configuration saved to PostgreSQL successfully.')
      }
    } catch (err) {
      showToast(err?.message || 'Failed to save settings.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const updateField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }))

  return (
    <div style={styles.container}>
      {toast && (
        <div
          style={{
            ...styles.toast,
            borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A',
            color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A',
          }}
        >
          {toast.message}
        </div>
      )}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}>
            <Crown size={13} color="#6B0F2A" />
            <span>PROPERTY &amp; SYSTEM CONFIGURATION</span>
          </div>
          <h1 style={styles.title}>Hotel Settings</h1>
          <p style={styles.subtitle}>
            Configure hotel profile, GST/tax defaults, invoice formatting, check-in/out timings, and alert rules
          </p>
        </div>

        <button style={styles.btnSecondary} onClick={loadSettings} disabled={loading}>
          <RefreshCw size={15} />
          <span>Reload</span>
        </button>
      </div>

      {loading ? (
        <div style={styles.loadingCard}>
          <SettingsIcon size={28} color="#6B0F2A" />
          <p style={{ color: '#4A353D', marginTop: '10px' }}>Loading hotel configuration...</p>
        </div>
      ) : (
        <form onSubmit={handleSave} style={styles.formStack}>
          {/* 1. Hotel Profile */}
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <Building2 size={18} color="#6B0F2A" />
              <h2 style={styles.sectionTitle}>Hotel Profile &amp; Contact</h2>
            </div>
            <div style={styles.grid}>
              <div style={styles.field}>
                <label style={styles.label}>Hotel Name *</label>
                <input
                  style={styles.input}
                  value={form.hotel_name || ''}
                  onChange={(e) => updateField('hotel_name', e.target.value)}
                  required
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Tagline</label>
                <input
                  style={styles.input}
                  value={form.tagline || ''}
                  onChange={(e) => updateField('tagline', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Official Email</label>
                <input
                  type="email"
                  style={styles.input}
                  value={form.email || ''}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Phone Number</label>
                <input
                  style={styles.input}
                  value={form.phone || ''}
                  onChange={(e) => updateField('phone', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Website</label>
                <input
                  style={styles.input}
                  value={form.website || ''}
                  onChange={(e) => updateField('website', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>City / State / Pincode</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr', gap: '8px' }}>
                  <input
                    style={styles.input}
                    placeholder="City"
                    value={form.city || ''}
                    onChange={(e) => updateField('city', e.target.value)}
                  />
                  <input
                    style={styles.input}
                    placeholder="State"
                    value={form.state || ''}
                    onChange={(e) => updateField('state', e.target.value)}
                  />
                  <input
                    style={styles.input}
                    placeholder="PIN"
                    value={form.pincode || ''}
                    onChange={(e) => updateField('pincode', e.target.value)}
                  />
                </div>
              </div>
              <div style={{ ...styles.field, gridColumn: '1 / -1' }}>
                <label style={styles.label}>Property Street Address</label>
                <input
                  style={styles.input}
                  value={form.address || ''}
                  onChange={(e) => updateField('address', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* 2. Tax & GST Settings */}
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <Percent size={18} color="#6B0F2A" />
              <h2 style={styles.sectionTitle}>GST, Tax &amp; Currency Preferences</h2>
            </div>
            <div style={styles.grid}>
              <div style={styles.field}>
                <label style={styles.label}>GSTIN Number</label>
                <input
                  style={styles.input}
                  placeholder="e.g. 08AABCU9603R1ZM"
                  value={form.gst_number || ''}
                  onChange={(e) => updateField('gst_number', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>PAN Number</label>
                <input
                  style={styles.input}
                  placeholder="e.g. AABCU9603R"
                  value={form.pan_number || ''}
                  onChange={(e) => updateField('pan_number', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Default Room GST Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  style={styles.input}
                  value={form.default_room_gst_rate}
                  onChange={(e) => updateField('default_room_gst_rate', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Default Service GST Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  style={styles.input}
                  value={form.default_service_gst_rate}
                  onChange={(e) => updateField('default_service_gst_rate', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Default Item GST Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  style={styles.input}
                  value={form.default_item_gst_rate}
                  onChange={(e) => updateField('default_item_gst_rate', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Currency &amp; Symbol</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input
                    style={styles.input}
                    value={form.currency_code || 'INR'}
                    onChange={(e) => updateField('currency_code', e.target.value)}
                  />
                  <input
                    style={styles.input}
                    value={form.currency_symbol || '₹'}
                    onChange={(e) => updateField('currency_symbol', e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Invoice & Operations */}
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <FileText size={18} color="#6B0F2A" />
              <h2 style={styles.sectionTitle}>Invoice &amp; Front-Desk Timings</h2>
            </div>
            <div style={styles.grid}>
              <div style={styles.field}>
                <label style={styles.label}>Invoice Prefix</label>
                <input
                  style={styles.input}
                  value={form.invoice_prefix || 'INV-'}
                  onChange={(e) => updateField('invoice_prefix', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Standard Check-In Time</label>
                <input
                  type="time"
                  style={styles.input}
                  value={form.check_in_time || '14:00'}
                  onChange={(e) => updateField('check_in_time', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Standard Check-Out Time</label>
                <input
                  type="time"
                  style={styles.input}
                  value={form.check_out_time || '11:00'}
                  onChange={(e) => updateField('check_out_time', e.target.value)}
                />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Invoice Footer Note</label>
                <input
                  style={styles.input}
                  value={form.invoice_footer_note || ''}
                  onChange={(e) => updateField('invoice_footer_note', e.target.value)}
                />
              </div>
              <div style={{ ...styles.field, gridColumn: '1 / -1' }}>
                <label style={styles.label}>Invoice Terms &amp; Conditions</label>
                <textarea
                  rows={3}
                  style={{ ...styles.input, resize: 'vertical' }}
                  value={form.invoice_terms || ''}
                  onChange={(e) => updateField('invoice_terms', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* 4. System Rules & Alerts */}
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <Bell size={18} color="#6B0F2A" />
              <h2 style={styles.sectionTitle}>System Rules &amp; Alerts</h2>
            </div>
            <div style={styles.grid}>
              <div style={styles.field}>
                <label style={styles.label}>Default Low-Stock Alert Threshold</label>
                <input
                  type="number"
                  min="0"
                  style={styles.input}
                  value={form.low_stock_alert_threshold}
                  onChange={(e) => updateField('low_stock_alert_threshold', e.target.value)}
                />
              </div>
              <div style={styles.toggleBox}>
                <label style={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={Boolean(form.enable_auto_gst)}
                    onChange={(e) => updateField('enable_auto_gst', e.target.checked)}
                  />
                  <span>Enable Automatic GST Calculation on Invoices</span>
                </label>
                <label style={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={Boolean(form.enable_low_stock_alerts)}
                    onChange={(e) => updateField('enable_low_stock_alerts', e.target.checked)}
                  />
                  <span>Enable Inventory Low-Stock Dashboard Alerts</span>
                </label>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" style={styles.btnGold} disabled={saving}>
              <Save size={16} />
              <span>{saving ? 'Saving Configuration...' : 'Save All Settings'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1240px', margin: '0 auto', position: 'relative' },
  toast: {
    position: 'fixed', top: '24px', right: '24px', zIndex: 1000, padding: '12px 18px',
    borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #6B0F2A',
    fontWeight: '700', fontSize: '13px', boxShadow: '0 10px 28px rgba(74, 9, 27, 0.16)',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    flexWrap: 'wrap', gap: '16px', marginBottom: '20px',
  },
  badge: {
    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px',
    borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)',
    border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A',
  },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  btnSecondary: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px',
    border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF',
    color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer',
  },
  btnGold: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 22px', borderRadius: '10px',
    border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2',
    fontWeight: '800', fontSize: '14px', cursor: 'pointer',
  },
  formStack: { display: 'flex', flexDirection: 'column', gap: '18px' },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px',
    border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)',
  },
  sectionHeader: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' },
  sectionTitle: { fontSize: '17px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' },
  field: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  input: {
    padding: '10px 12px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)',
    backgroundColor: '#FAF7F2', color: '#231419', fontSize: '13.5px', width: '100%', boxSizing: 'border-box',
  },
  toggleBox: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '10px' },
  checkboxLabel: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#231419', cursor: 'pointer' },
  loadingCard: {
    backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '50px', textAlign: 'center',
    border: '1px solid rgba(107, 15, 42, 0.16)',
  },
}
