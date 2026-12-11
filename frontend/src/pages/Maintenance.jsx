import { useState, useEffect, useCallback } from 'react'
import {
  Wrench,
  Plus,
  Search,
  CheckCircle2,
  Edit2,
  Trash2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  X,
  Crown,
} from 'lucide-react'
import { maintenanceAPI, roomAPI, staffAPI } from '../services/api'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

const CATEGORIES = [
  { value: 'electrical', label: 'Electrical' },
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'hvac', label: 'HVAC / AC' },
  { value: 'carpentry', label: 'Carpentry / Furniture' },
  { value: 'appliance', label: 'Appliance / TV' },
  { value: 'it_wifi', label: 'IT / Wi-Fi / Locks' },
  { value: 'civil', label: 'Civil / Painting' },
  { value: 'other', label: 'Other' },
]

export default function Maintenance() {
  const [requests, setRequests] = useState([])
  const [stats, setStats] = useState({ total_tickets: 0, open_tickets: 0, in_progress_tickets: 0, resolved_tickets: 0, critical_open: 0, total_actual_cost: 0 })
  const [rooms, setRooms] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    room_id: '',
    location_area: '',
    category: 'electrical',
    title: '',
    description: '',
    priority: 'medium',
    status: 'open',
    assigned_to: '',
    estimated_cost: 0,
    actual_cost: 0,
    reported_date: new Date().toISOString().split('T')[0],
    resolution_notes: '',
    mark_room_maintenance: false,
  })

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [reqRes, stRes, rmRes, stfRes] = await Promise.all([
        maintenanceAPI.getRequests({
          search: search || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        }),
        maintenanceAPI.getStats(),
        roomAPI.getRooms(),
        staffAPI.getStaff(),
      ])
      if (reqRes?.success) setRequests(Array.isArray(reqRes.data) ? reqRes.data : [])
      if (stRes?.success && stRes.data) setStats(stRes.data)
      if (rmRes?.success && Array.isArray(rmRes.data)) setRooms(rmRes.data)
      if (stfRes?.success && Array.isArray(stfRes.data)) setStaffList(stfRes.data)
    } catch (err) {
      showToast(err?.message || 'Failed to load maintenance tickets.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, categoryFilter, priorityFilter])

  useEffect(() => {
    const id = setTimeout(() => { loadData() }, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const openModal = (ticket = null) => {
    if (ticket) {
      setEditing(ticket)
      setForm({
        room_id: ticket.room_id || '',
        location_area: ticket.location_area || '',
        category: ticket.category,
        title: ticket.title || '',
        description: ticket.description || '',
        priority: ticket.priority,
        status: ticket.status,
        assigned_to: ticket.assigned_to || '',
        estimated_cost: ticket.estimated_cost || 0,
        actual_cost: ticket.actual_cost || 0,
        reported_date: String(ticket.reported_date).split('T')[0],
        resolution_notes: ticket.resolution_notes || '',
        mark_room_maintenance: Boolean(ticket.mark_room_maintenance),
      })
    } else {
      setEditing(null)
      setForm({
        room_id: '',
        location_area: '',
        category: 'electrical',
        title: '',
        description: '',
        priority: 'medium',
        status: 'open',
        assigned_to: '',
        estimated_cost: 0,
        actual_cost: 0,
        reported_date: new Date().toISOString().split('T')[0],
        resolution_notes: '',
        mark_room_maintenance: false,
      })
    }
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      showToast('Issue title is required.', 'error')
      return
    }
    if (Number(form.estimated_cost) < 0 || Number(form.actual_cost) < 0) {
      showToast('Costs cannot be negative.', 'error')
      return
    }
    try {
      const payload = {
        ...form,
        room_id: form.room_id || null,
        assigned_to: form.assigned_to || null,
        estimated_cost: Number(form.estimated_cost) || 0,
        actual_cost: Number(form.actual_cost) || 0,
      }
      if (editing) {
        await maintenanceAPI.updateRequest(editing.id, payload)
        showToast('Maintenance ticket updated.')
      } else {
        await maintenanceAPI.createRequest(payload)
        showToast('Maintenance ticket created.')
      }
      setModalOpen(false)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to save maintenance ticket.', 'error')
    }
  }

  const handleQuickResolve = async (ticket) => {
    try {
      await maintenanceAPI.updateRequest(ticket.id, { status: 'resolved' })
      showToast(`Ticket ${ticket.ticket_number} marked resolved.`)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to resolve ticket.', 'error')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this maintenance record?')) return
    try {
      await maintenanceAPI.deleteRequest(id)
      showToast('Maintenance ticket deleted.')
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to delete ticket.', 'error')
    }
  }

  const exportCols = [
    { header: 'Ticket #', key: 'ticket_number' },
    { header: 'Date', accessor: (r) => String(r.reported_date).split('T')[0] },
    { header: 'Location / Room', accessor: (r) => r.room_number ? `Room ${r.room_number}` : r.location_area },
    { header: 'Category', accessor: (r) => String(r.category).toUpperCase() },
    { header: 'Issue Title', key: 'title' },
    { header: 'Assigned To', accessor: (r) => r.assigned_staff_name || 'Unassigned' },
    { header: 'Priority', accessor: (r) => String(r.priority).toUpperCase() },
    { header: 'Status', accessor: (r) => String(r.status).replace('_', ' ').toUpperCase() },
    { header: 'Actual Cost', accessor: (r) => `₹${Number(r.actual_cost || 0).toFixed(2)}` },
  ]

  return (
    <div style={styles.container}>
      {toast && <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A', color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A' }}>{toast.message}</div>}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}><Crown size={13} color="#6B0F2A" /><span>FACILITY ENGINEERING &amp; REPAIRS</span></div>
          <h1 style={styles.title}>Maintenance Management</h1>
          <p style={styles.subtitle}>Track facility &amp; room repair tickets, staff assignments, costs, and room maintenance status</p>
        </div>

        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadData}><RefreshCw size={15} /><span>Refresh</span></button>
          <button style={styles.btnExcel} onClick={() => exportTableToExcel({ sheetName: 'Maintenance', columns: exportCols, rows: requests, filename: 'GitaDevi-Maintenance.xlsx' })}>
            <FileSpreadsheet size={15} /><span>Excel</span>
          </button>
          <button style={styles.btnSecondary} onClick={() => exportToPDF({ title: 'MAINTENANCE & REPAIRS LOG', columns: exportCols, rows: requests, filename: 'GitaDevi-Maintenance.pdf' })}>
            <FileText size={15} /><span>PDF</span>
          </button>
          <button style={styles.btnGold} onClick={() => openModal()}><Plus size={16} /><span>Log Issue</span></button>
        </div>
      </div>

      {/* KPIs */}
      <div style={styles.kpiGrid}>
        {[
          { label: 'TOTAL TICKETS', value: stats.total_tickets, color: '#6B0F2A' },
          { label: 'OPEN', value: stats.open_tickets, color: '#B45309' },
          { label: 'IN PROGRESS', value: stats.in_progress_tickets, color: '#1D4ED8' },
          { label: 'CRITICAL / HIGH OPEN', value: stats.critical_open, color: '#B91C1C' },
          { label: 'RESOLVED / CLOSED', value: stats.resolved_tickets, color: '#15803D' },
          { label: 'TOTAL REPAIR COST', value: `₹${Number(stats.total_actual_cost || 0).toLocaleString('en-IN')}`, color: '#831434' },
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
          <input style={styles.searchInput} placeholder="Search ticket #, title, room, technician..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select style={styles.input} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="on_hold">On Hold</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select style={styles.input} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select style={styles.input} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      {/* Table */}
      <div style={styles.card}>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>TICKET &amp; DATE</th>
                <th style={styles.th}>LOCATION / ROOM</th>
                <th style={styles.th}>CATEGORY</th>
                <th style={styles.th}>ISSUE TITLE</th>
                <th style={styles.th}>TECHNICIAN</th>
                <th style={styles.th}>PRIORITY</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>COST (ACTUAL)</th>
                <th style={styles.th}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={styles.emptyTd}>Loading maintenance records...</td></tr>
              ) : requests.length === 0 ? (
                <tr><td colSpan={9} style={styles.emptyTd}>No maintenance tickets found.</td></tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} style={styles.tr}>
                    <td style={styles.td}>
                      <div style={{ fontWeight: '800', color: '#6B0F2A' }}>{r.ticket_number}</div>
                      <div style={{ fontSize: '11px', color: '#6E5860' }}>{String(r.reported_date).split('T')[0]}</div>
                    </td>
                    <td style={styles.td}>{r.room_number ? `Room ${r.room_number}` : r.location_area || 'General'}</td>
                    <td style={styles.td}>{String(r.category).replace('_', ' ').toUpperCase()}</td>
                    <td style={{ ...styles.td, whiteSpace: 'normal', minWidth: '180px' }}>
                      <div style={{ fontWeight: '700', color: '#231419' }}>{r.title}</div>
                      {r.description && <div style={{ fontSize: '11px', color: '#6E5860' }}>{r.description}</div>}
                    </td>
                    <td style={styles.td}>{r.assigned_staff_name || <span style={{ color: '#7C656D' }}>Unassigned</span>}</td>
                    <td style={styles.td}>
                      <span style={{
                        ...styles.pill,
                        color: r.priority === 'critical' || r.priority === 'high' ? '#B91C1C' : '#6B0F2A',
                        backgroundColor: r.priority === 'critical' || r.priority === 'high' ? 'rgba(185,28,28,0.10)' : 'rgba(107,15,42,0.10)',
                      }}>
                        {String(r.priority).toUpperCase()}
                      </span>
                    </td>
                    <td style={styles.td}><span style={styles.pill}>{String(r.status).replace('_', ' ').toUpperCase()}</span></td>
                    <td style={{ ...styles.td, color: '#6B0F2A', fontWeight: '700' }}>₹{Number(r.actual_cost || 0).toFixed(2)}</td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {!['resolved', 'closed'].includes(r.status) && (
                          <button title="Mark Resolved" style={styles.iconBtnGreen} onClick={() => handleQuickResolve(r)}><CheckCircle2 size={14} /></button>
                        )}
                        <button title="Edit" style={styles.iconBtn} onClick={() => openModal(r)}><Edit2 size={14} /></button>
                        <button title="Delete" style={styles.iconBtnRed} onClick={() => handleDelete(r.id)}><Trash2 size={14} /></button>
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
              <h2 style={styles.modalTitle}><Wrench size={18} color="#6B0F2A" /><span>{editing ? `Edit ${editing.ticket_number}` : 'Log Maintenance Ticket'}</span></h2>
              <button style={styles.closeBtn} onClick={() => setModalOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave} style={styles.modalForm}>
              <div style={styles.formGrid}>
                <div style={styles.field}>
                  <label style={styles.label}>Room (Optional)</label>
                  <select style={styles.input} value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })} disabled={Boolean(editing)}>
                    <option value="">Common Area / Non-Room</option>
                    {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number} ({r.status})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Location / Area</label>
                  <input style={styles.input} placeholder="e.g. Lobby, Kitchen, Pool, Room 201" value={form.location_area} onChange={(e) => setForm({ ...form, location_area: e.target.value })} />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Category</label>
                  <select style={styles.input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Issue Title *</label>
                  <input style={styles.input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Assign Technician / Staff</label>
                  <select style={styles.input} value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
                    <option value="">Unassigned</option>
                    {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.department})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Priority</label>
                  <select style={styles.input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Status</label>
                  <select style={styles.input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="on_hold">On Hold</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Estimated / Actual Cost (₹)</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <input type="number" min="0" step="0.01" style={styles.input} placeholder="Est." value={form.estimated_cost} onChange={(e) => setForm({ ...form, estimated_cost: e.target.value })} />
                    <input type="number" min="0" step="0.01" style={styles.input} placeholder="Actual" value={form.actual_cost} onChange={(e) => setForm({ ...form, actual_cost: e.target.value })} />
                  </div>
                </div>
              </div>
              {form.room_id && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#231419' }}>
                  <input type="checkbox" checked={Boolean(form.mark_room_maintenance)} onChange={(e) => setForm({ ...form, mark_room_maintenance: e.target.checked })} />
                  <span>Put Room into Maintenance Status while ticket is Open (restores Available when Resolved)</span>
                </label>
              )}
              <div style={styles.field}>
                <label style={styles.label}>Issue Description</label>
                <textarea rows={2} style={styles.input} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Resolution Notes</label>
                <input style={styles.input} value={form.resolution_notes} onChange={(e) => setForm({ ...form, resolution_notes: e.target.value })} />
              </div>
              <div style={styles.modalFooter}>
                <button type="button" style={styles.btnSecondary} onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" style={styles.btnGold}>{editing ? 'Save Changes' : 'Create Ticket'}</button>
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
  filterBar: { display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '18px' },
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
  pill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(107,15,42,0.10)', color: '#6B0F2A' },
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
