import { useState, useEffect, useCallback } from 'react'
import {
  BookOpen,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  X,
  Crown,
} from 'lucide-react'
import { digitalRegisterAPI, roomAPI } from '../services/api'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

const REGISTER_TYPES = [
  { value: 'visitor', label: 'Visitor Log' },
  { value: 'guest_entry', label: 'Guest Entry' },
  { value: 'parcel_delivery', label: 'Parcel / Delivery' },
  { value: 'vehicle', label: 'Vehicle Log' },
  { value: 'lost_found', label: 'Lost & Found' },
  { value: 'key_log', label: 'Master Key Log' },
  { value: 'shift_handover', label: 'Shift Handover' },
  { value: 'incident', label: 'Incident Log' },
]

export default function DigitalRegister() {
  const [entries, setEntries] = useState([])
  const [stats, setStats] = useState({ total_entries: 0, today_entries: 0, active_entries: 0, active_visitors: 0, open_lost_found: 0, open_incidents: 0 })
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    register_type: 'visitor',
    entry_date: new Date().toISOString().split('T')[0],
    person_name: '',
    phone: '',
    id_proof_type: 'Aadhar Card',
    id_proof_number: '',
    room_id: '',
    purpose: '',
    reference_number: '',
    vehicle_number: '',
    status: 'active',
    remarks: '',
  })

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [entRes, stRes, rmRes] = await Promise.all([
        digitalRegisterAPI.getEntries({
          search: search || undefined,
          registerType: typeFilter !== 'all' ? typeFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        digitalRegisterAPI.getStats(),
        roomAPI.getRooms(),
      ])
      if (entRes?.success) setEntries(Array.isArray(entRes.data) ? entRes.data : [])
      if (stRes?.success && stRes.data) setStats(stRes.data)
      if (rmRes?.success && Array.isArray(rmRes.data)) setRooms(rmRes.data)
    } catch (err) {
      showToast(err?.message || 'Failed to load digital register.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, statusFilter, startDate, endDate])

  useEffect(() => {
    const id = setTimeout(() => { loadData() }, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const openModal = (entry = null) => {
    if (entry) {
      setEditing(entry)
      setForm({
        register_type: entry.register_type,
        entry_date: String(entry.entry_date).split('T')[0],
        person_name: entry.person_name || '',
        phone: entry.phone || '',
        id_proof_type: entry.id_proof_type || 'Aadhar Card',
        id_proof_number: entry.id_proof_number || '',
        room_id: entry.room_id || '',
        purpose: entry.purpose || '',
        reference_number: entry.reference_number || '',
        vehicle_number: entry.vehicle_number || '',
        status: entry.status || 'active',
        remarks: entry.remarks || '',
      })
    } else {
      setEditing(null)
      setForm({
        register_type: 'visitor',
        entry_date: new Date().toISOString().split('T')[0],
        person_name: '',
        phone: '',
        id_proof_type: 'Aadhar Card',
        id_proof_number: '',
        room_id: '',
        purpose: '',
        reference_number: '',
        vehicle_number: '',
        status: 'active',
        remarks: '',
      })
    }
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.person_name.trim() || !form.purpose.trim()) {
      showToast('Person Name and Purpose/Details are required.', 'error')
      return
    }
    try {
      const payload = { ...form, room_id: form.room_id || null }
      if (editing) {
        await digitalRegisterAPI.updateEntry(editing.id, payload)
        showToast('Register entry updated successfully.')
      } else {
        await digitalRegisterAPI.createEntry(payload)
        showToast('Register entry recorded successfully.')
      }
      setModalOpen(false)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to save register entry.', 'error')
    }
  }

  const handleQuickCheckout = async (entry) => {
    try {
      const nextStatus = entry.register_type === 'lost_found' || entry.register_type === 'incident' ? 'resolved' : 'checked_out'
      await digitalRegisterAPI.updateEntry(entry.id, { status: nextStatus, out_time: new Date().toISOString() })
      showToast(`Entry marked as ${nextStatus.replace('_', ' ')}.`)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to update status.', 'error')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this digital register entry permanently?')) return
    try {
      await digitalRegisterAPI.deleteEntry(id)
      showToast('Register entry deleted.')
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to delete entry.', 'error')
    }
  }

  const exportCols = [
    { header: 'ID', key: 'id' },
    { header: 'Date', accessor: (r) => String(r.entry_date).split('T')[0] },
    { header: 'Type', accessor: (r) => String(r.register_type).replace('_', ' ').toUpperCase() },
    { header: 'Person / Entity', key: 'person_name' },
    { header: 'Phone', accessor: (r) => r.phone || '-' },
    { header: 'Room', accessor: (r) => r.room_number || '-' },
    { header: 'Purpose / Details', key: 'purpose' },
    { header: 'Vehicle / Ref', accessor: (r) => r.vehicle_number || r.reference_number || '-' },
    { header: 'Status', accessor: (r) => String(r.status).toUpperCase() },
  ]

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
            <span>FRONT-DESK &amp; SECURITY LOGBOOK</span>
          </div>
          <h1 style={styles.title}>Digital Register Management</h1>
          <p style={styles.subtitle}>
            Searchable operational registers for Visitors, Parcels, Vehicles, Master Keys, Lost &amp; Found, and Incidents
          </p>
        </div>

        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadData}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button
            style={styles.btnExcel}
            onClick={() => exportTableToExcel({ sheetName: 'Digital Register', columns: exportCols, rows: entries, filename: 'GitaDevi-Digital-Register.xlsx' })}
          >
            <FileSpreadsheet size={15} />
            <span>Excel</span>
          </button>
          <button
            style={styles.btnSecondary}
            onClick={() => exportToPDF({ title: 'DIGITAL REGISTER LOGBOOK', columns: exportCols, rows: entries, filename: 'GitaDevi-Digital-Register.pdf' })}
          >
            <FileText size={15} />
            <span>PDF</span>
          </button>
          <button style={styles.btnGold} onClick={() => openModal()}>
            <Plus size={16} />
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={styles.kpiGrid}>
        {[
          { label: 'TOTAL LOG ENTRIES', value: stats.total_entries, color: '#6B0F2A' },
          { label: 'TODAY ENTRIES', value: stats.today_entries, color: '#1D4ED8' },
          { label: 'ACTIVE / OPEN', value: stats.active_entries, color: '#15803D' },
          { label: 'ACTIVE VISITORS', value: stats.active_visitors, color: '#831434' },
          { label: 'OPEN LOST & FOUND', value: stats.open_lost_found, color: '#B45309' },
          { label: 'OPEN INCIDENTS', value: stats.open_incidents, color: '#B91C1C' },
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
            placeholder="Search name, phone, purpose, vehicle, room..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select style={styles.input} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Register Types</option>
          {REGISTER_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <select style={styles.input} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="checked_out">Checked Out</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <input type="date" style={styles.input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <input type="date" style={styles.input} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </div>

      {/* Table */}
      <div style={styles.card}>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>DATE &amp; IN TIME</th>
                <th style={styles.th}>REGISTER TYPE</th>
                <th style={styles.th}>PERSON / ENTITY</th>
                <th style={styles.th}>ROOM</th>
                <th style={styles.th}>PURPOSE / DETAILS</th>
                <th style={styles.th}>ID / VEHICLE / REF</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={styles.emptyTd}>Loading register records...</td></tr>
              ) : entries.length === 0 ? (
                <tr><td colSpan={8} style={styles.emptyTd}>No register entries match the filters.</td></tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} style={styles.tr}>
                    <td style={styles.td}>
                      <div style={{ fontWeight: '700', color: '#231419' }}>{String(entry.entry_date).split('T')[0]}</div>
                      <div style={{ fontSize: '11px', color: '#6E5860' }}>
                        In: {entry.in_time ? new Date(entry.in_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-'}
                        {entry.out_time ? ` | Out: ${new Date(entry.out_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                      </div>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.typePill}>{String(entry.register_type).replace('_', ' ').toUpperCase()}</span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ fontWeight: '700', color: '#6B0F2A' }}>{entry.person_name}</div>
                      <div style={{ fontSize: '11px', color: '#6E5860' }}>{entry.phone || 'No phone'}</div>
                    </td>
                    <td style={styles.td}>{entry.room_number ? `Room ${entry.room_number}` : '-'}</td>
                    <td style={{ ...styles.td, whiteSpace: 'normal', minWidth: '180px' }}>{entry.purpose}</td>
                    <td style={styles.td}>
                      <div style={{ fontSize: '12px' }}>{entry.vehicle_number || entry.reference_number || '-'}</div>
                      {entry.id_proof_number && <div style={{ fontSize: '11px', color: '#6E5860' }}>{entry.id_proof_type}: {entry.id_proof_number}</div>}
                    </td>
                    <td style={styles.td}>
                      <span style={{
                        ...styles.statusPill,
                        backgroundColor: entry.status === 'active' ? 'rgba(21,128,61,0.10)' : 'rgba(110,88,96,0.12)',
                        color: entry.status === 'active' ? '#15803D' : '#4A353D',
                      }}>
                        {String(entry.status).replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {entry.status === 'active' && (
                          <button title="Mark Out / Resolved" style={styles.iconBtnGreen} onClick={() => handleQuickCheckout(entry)}>
                            <CheckCircle2 size={14} />
                          </button>
                        )}
                        <button title="Edit" style={styles.iconBtn} onClick={() => openModal(entry)}>
                          <Edit2 size={14} />
                        </button>
                        <button title="Delete" style={styles.iconBtnRed} onClick={() => handleDelete(entry.id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalBox}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                <BookOpen size={18} color="#6B0F2A" />
                <span>{editing ? 'Edit Register Entry' : 'New Digital Register Entry'}</span>
              </h2>
              <button style={styles.closeBtn} onClick={() => setModalOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave} style={styles.modalForm}>
              <div style={styles.formGrid}>
                <div style={styles.field}>
                  <label style={styles.label}>Register Type *</label>
                  <select style={styles.input} value={form.register_type} onChange={(e) => setForm({ ...form, register_type: e.target.value })}>
                    {REGISTER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Entry Date *</label>
                  <input type="date" style={styles.input} value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} required />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Person / Entity Name *</label>
                  <input style={styles.input} value={form.person_name} onChange={(e) => setForm({ ...form, person_name: e.target.value })} required />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Phone Number</label>
                  <input style={styles.input} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Related Room (Optional)</label>
                  <select style={styles.input} value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })}>
                    <option value="">None / General Desk</option>
                    {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number} ({r.room_type})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Status</label>
                  <select style={styles.input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="checked_out">Checked Out</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Vehicle / Reference Number</label>
                  <input style={styles.input} placeholder="e.g. RJ14-XX-0001 or AWB#" value={form.vehicle_number || form.reference_number} onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })} />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>ID Proof Number</label>
                  <input style={styles.input} value={form.id_proof_number} onChange={(e) => setForm({ ...form, id_proof_number: e.target.value })} />
                </div>
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Purpose / Operational Details *</label>
                <textarea rows={2} style={styles.input} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Remarks</label>
                <input style={styles.input} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
              </div>
              <div style={styles.modalFooter}>
                <button type="button" style={styles.btnSecondary} onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" style={styles.btnGold}>{editing ? 'Save Changes' : 'Record Entry'}</button>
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
  btnExcel: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(21,128,61,0.35)', backgroundColor: 'rgba(21,128,61,0.10)', color: '#15803D', fontWeight: '700', fontSize: '13px', cursor: 'pointer' },
  btnSecondary: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF', color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer' },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' },
  kpiCard: { backgroundColor: '#FFFFFF', borderRadius: '12px', padding: '14px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)' },
  kpiLabel: { fontSize: '10.5px', fontWeight: '800', color: '#6E5860', marginBottom: '6px' },
  kpiVal: { fontSize: '22px', fontWeight: '900' },
  filterBar: { display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 0.9fr 0.9fr', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '18px' },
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
  typePill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(107,15,42,0.10)', color: '#6B0F2A' },
  statusPill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700' },
  iconBtn: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(107,15,42,0.28)', backgroundColor: '#FAF7F2', color: '#6B0F2A', cursor: 'pointer' },
  iconBtnGreen: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(21,128,61,0.3)', backgroundColor: 'rgba(21,128,61,0.08)', color: '#15803D', cursor: 'pointer' },
  iconBtnRed: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(185,28,28,0.3)', backgroundColor: 'rgba(185,28,28,0.08)', color: '#B91C1C', cursor: 'pointer' },
  modalOverlay: { position: 'fixed', inset: 0, backgroundColor: 'rgba(35,20,25,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' },
  modalBox: { width: '100%', maxWidth: '680px', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid rgba(107,15,42,0.25)', boxShadow: '0 24px 50px rgba(74,9,27,0.2)', padding: '22px', color: '#231419', maxHeight: '90vh', overflowY: 'auto' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  modalTitle: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  closeBtn: { background: 'transparent', border: 'none', color: '#6E5860', cursor: 'pointer' },
  modalForm: { display: 'flex', flexDirection: 'column', gap: '12px' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  modalFooter: { display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' },
}
