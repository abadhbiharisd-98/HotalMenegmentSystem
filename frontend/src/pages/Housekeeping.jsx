import { useState, useEffect, useCallback } from 'react'
import {
  Sparkles,
  Plus,
  Search,
  Play,
  CheckCircle2,
  Edit2,
  Trash2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  X,
  Crown,
} from 'lucide-react'
import { housekeepingAPI, roomAPI, staffAPI } from '../services/api'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

const TASK_TYPES = [
  { value: 'daily_cleaning', label: 'Daily Cleaning' },
  { value: 'checkout_cleaning', label: 'Checkout Turnover' },
  { value: 'deep_cleaning', label: 'Deep Cleaning' },
  { value: 'turndown_service', label: 'Turndown Service' },
  { value: 'linen_change', label: 'Linen Change' },
  { value: 'inspection', label: 'Quality Inspection' },
]

export default function Housekeeping() {
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState({ total_tasks: 0, pending_tasks: 0, in_progress_tasks: 0, completed_tasks: 0, urgent_open_tasks: 0, rooms: {} })
  const [rooms, setRooms] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    room_id: '',
    task_type: 'daily_cleaning',
    priority: 'normal',
    status: 'pending',
    assigned_to: '',
    scheduled_date: new Date().toISOString().split('T')[0],
    notes: '',
    sync_room_status: true,
  })

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [tRes, sRes, rRes, stfRes] = await Promise.all([
        housekeepingAPI.getTasks({
          search: search || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        }),
        housekeepingAPI.getStats(),
        roomAPI.getRooms(),
        staffAPI.getStaff(),
      ])
      if (tRes?.success) setTasks(Array.isArray(tRes.data) ? tRes.data : [])
      if (sRes?.success && sRes.data) setStats(sRes.data)
      if (rRes?.success && Array.isArray(rRes.data)) setRooms(rRes.data)
      if (stfRes?.success && Array.isArray(stfRes.data)) setStaffList(stfRes.data)
    } catch (err) {
      showToast(err?.message || 'Failed to load housekeeping data.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, priorityFilter])

  useEffect(() => {
    const id = setTimeout(() => { loadData() }, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const openModal = (task = null) => {
    if (task) {
      setEditing(task)
      setForm({
        room_id: task.room_id,
        task_type: task.task_type,
        priority: task.priority,
        status: task.status,
        assigned_to: task.assigned_to || '',
        scheduled_date: String(task.scheduled_date).split('T')[0],
        notes: task.notes || '',
        sync_room_status: task.sync_room_status ?? true,
      })
    } else {
      setEditing(null)
      setForm({
        room_id: rooms[0]?.id || '',
        task_type: 'daily_cleaning',
        priority: 'normal',
        status: 'pending',
        assigned_to: '',
        scheduled_date: new Date().toISOString().split('T')[0],
        notes: '',
        sync_room_status: true,
      })
    }
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.room_id) {
      showToast('Please select a room.', 'error')
      return
    }
    try {
      const payload = { ...form, assigned_to: form.assigned_to || null }
      if (editing) {
        await housekeepingAPI.updateTask(editing.id, payload)
        showToast('Housekeeping task updated.')
      } else {
        await housekeepingAPI.createTask(payload)
        showToast('Housekeeping task assigned.')
      }
      setModalOpen(false)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to save housekeeping task.', 'error')
    }
  }

  const handleQuickStatus = async (task, status) => {
    try {
      await housekeepingAPI.updateTask(task.id, { status })
      showToast(`Room ${task.room_number} task marked ${status.replace('_', ' ')}.`)
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to update task status.', 'error')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this housekeeping task?')) return
    try {
      await housekeepingAPI.deleteTask(id)
      showToast('Housekeeping task deleted.')
      loadData()
    } catch (err) {
      showToast(err?.message || 'Failed to delete task.', 'error')
    }
  }

  const exportCols = [
    { header: 'ID', key: 'id' },
    { header: 'Date', accessor: (t) => String(t.scheduled_date).split('T')[0] },
    { header: 'Room', accessor: (t) => `${t.room_number} (${t.room_type})` },
    { header: 'Task Type', accessor: (t) => String(t.task_type).replace('_', ' ').toUpperCase() },
    { header: 'Assigned Staff', accessor: (t) => t.staff_name || 'Unassigned' },
    { header: 'Priority', accessor: (t) => String(t.priority).toUpperCase() },
    { header: 'Status', accessor: (t) => String(t.status).replace('_', ' ').toUpperCase() },
    { header: 'Notes', accessor: (t) => t.notes || '-' },
  ]

  return (
    <div style={styles.container}>
      {toast && <div style={{ ...styles.toast, borderColor: toast.type === 'error' ? '#B91C1C' : '#6B0F2A', color: toast.type === 'error' ? '#B91C1C' : '#6B0F2A' }}>{toast.message}</div>}

      <div style={styles.header}>
        <div>
          <div style={styles.badge}>
            <Crown size={13} color="#6B0F2A" />
            <span>ROOM TURNOVER &amp; SANITATION TRACKING</span>
          </div>
          <h1 style={styles.title}>Housekeeping Operations</h1>
          <p style={styles.subtitle}>
            Assign room cleaning tasks to staff, track live room readiness, and auto-sync room status
          </p>
        </div>

        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadData}><RefreshCw size={15} /><span>Refresh</span></button>
          <button style={styles.btnExcel} onClick={() => exportTableToExcel({ sheetName: 'Housekeeping', columns: exportCols, rows: tasks, filename: 'GitaDevi-Housekeeping.xlsx' })}>
            <FileSpreadsheet size={15} /><span>Excel</span>
          </button>
          <button style={styles.btnSecondary} onClick={() => exportToPDF({ title: 'HOUSEKEEPING TASK REPORT', columns: exportCols, rows: tasks, filename: 'GitaDevi-Housekeeping.pdf' })}>
            <FileText size={15} /><span>PDF</span>
          </button>
          <button style={styles.btnGold} onClick={() => openModal()}>
            <Plus size={16} /><span>Assign Task</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div style={styles.kpiGrid}>
        {[
          { label: 'TOTAL TASKS', value: stats.total_tasks, color: '#6B0F2A' },
          { label: 'PENDING', value: stats.pending_tasks, color: '#B45309' },
          { label: 'IN PROGRESS', value: stats.in_progress_tasks, color: '#1D4ED8' },
          { label: 'COMPLETED / VERIFIED', value: stats.completed_tasks, color: '#15803D' },
          { label: 'ROOMS CLEANING NOW', value: stats.rooms?.cleaning_rooms || 0, color: '#1D4ED8' },
          { label: 'ROOMS AVAILABLE', value: stats.rooms?.available_rooms || 0, color: '#15803D' },
        ].map((k) => (
          <div key={k.label} style={styles.kpiCard}>
            <div style={styles.kpiLabel}>{k.label}</div>
            <div style={{ ...styles.kpiVal, color: k.color }}>{k.value ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Live Room Status Strip */}
      <div style={styles.card}>
        <h3 style={styles.cardTitle}>Live Room Housekeeping Board</h3>
        <div style={styles.roomChips}>
          {rooms.map((r) => {
            const colorMap = {
              available: { bg: 'rgba(21,128,61,0.10)', border: 'rgba(21,128,61,0.35)', text: '#15803D' },
              occupied: { bg: 'rgba(107,15,42,0.10)', border: 'rgba(107,15,42,0.35)', text: '#6B0F2A' },
              cleaning: { bg: 'rgba(29,78,216,0.10)', border: 'rgba(29,78,216,0.35)', text: '#1D4ED8' },
              maintenance: { bg: 'rgba(185,28,28,0.10)', border: 'rgba(185,28,28,0.35)', text: '#B91C1C' },
            }
            const c = colorMap[r.status] || colorMap.available
            return (
              <div key={r.id} style={{ ...styles.roomChip, backgroundColor: c.bg, borderColor: c.border }}>
                <div style={{ fontWeight: '800', color: '#231419', fontSize: '13px' }}>Room {r.room_number}</div>
                <div style={{ fontSize: '10.5px', fontWeight: '700', color: c.text }}>{String(r.status).toUpperCase()}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Filters */}
      <div style={styles.filterBar}>
        <div style={styles.searchBox}>
          <Search size={15} color="#6E5860" />
          <input style={styles.searchInput} placeholder="Search room number, staff name, notes..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select style={styles.input} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="verified">Verified</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select style={styles.input} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
      </div>

      {/* Tasks Table */}
      <div style={styles.card}>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>DATE</th>
                <th style={styles.th}>ROOM</th>
                <th style={styles.th}>TASK TYPE</th>
                <th style={styles.th}>ASSIGNED STAFF</th>
                <th style={styles.th}>PRIORITY</th>
                <th style={styles.th}>STATUS</th>
                <th style={styles.th}>NOTES</th>
                <th style={styles.th}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={styles.emptyTd}>Loading housekeeping tasks...</td></tr>
              ) : tasks.length === 0 ? (
                <tr><td colSpan={8} style={styles.emptyTd}>No housekeeping tasks found.</td></tr>
              ) : (
                tasks.map((t) => (
                  <tr key={t.id} style={styles.tr}>
                    <td style={styles.td}>{String(t.scheduled_date).split('T')[0]}</td>
                    <td style={styles.td}>
                      <div style={{ fontWeight: '800', color: '#6B0F2A' }}>Room {t.room_number}</div>
                      <div style={{ fontSize: '11px', color: '#6E5860' }}>{t.room_type} • {t.room_status}</div>
                    </td>
                    <td style={styles.td}>{String(t.task_type).replace('_', ' ').toUpperCase()}</td>
                    <td style={styles.td}>{t.staff_name || <span style={{ color: '#7C656D' }}>Unassigned</span>}</td>
                    <td style={styles.td}>
                      <span style={{
                        ...styles.pill,
                        color: t.priority === 'urgent' || t.priority === 'high' ? '#B91C1C' : '#6B0F2A',
                        backgroundColor: t.priority === 'urgent' || t.priority === 'high' ? 'rgba(185,28,28,0.10)' : 'rgba(107,15,42,0.10)',
                      }}>
                        {String(t.priority).toUpperCase()}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.pill}>{String(t.status).replace('_', ' ').toUpperCase()}</span>
                    </td>
                    <td style={{ ...styles.td, whiteSpace: 'normal', maxWidth: '220px' }}>{t.notes || '-'}</td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {t.status === 'pending' && (
                          <button title="Start Cleaning" style={styles.iconBtnBlue} onClick={() => handleQuickStatus(t, 'in_progress')}><Play size={14} /></button>
                        )}
                        {(t.status === 'pending' || t.status === 'in_progress') && (
                          <button title="Mark Completed" style={styles.iconBtnGreen} onClick={() => handleQuickStatus(t, 'completed')}><CheckCircle2 size={14} /></button>
                        )}
                        <button title="Edit" style={styles.iconBtn} onClick={() => openModal(t)}><Edit2 size={14} /></button>
                        <button title="Delete" style={styles.iconBtnRed} onClick={() => handleDelete(t.id)}><Trash2 size={14} /></button>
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
              <h2 style={styles.modalTitle}><Sparkles size={18} color="#6B0F2A" /><span>{editing ? 'Edit Housekeeping Task' : 'Assign Housekeeping Task'}</span></h2>
              <button style={styles.closeBtn} onClick={() => setModalOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave} style={styles.modalForm}>
              <div style={styles.formGrid}>
                <div style={styles.field}>
                  <label style={styles.label}>Room *</label>
                  <select style={styles.input} value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })} required disabled={Boolean(editing)}>
                    <option value="">Select Room...</option>
                    {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number} ({r.room_type} - {r.status})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Task Type</label>
                  <select style={styles.input} value={form.task_type} onChange={(e) => setForm({ ...form, task_type: e.target.value })}>
                    {TASK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Assign Staff Member</label>
                  <select style={styles.input} value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
                    <option value="">Unassigned</option>
                    {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.department})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Scheduled Date</label>
                  <input type="date" style={styles.input} value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Priority</label>
                  <select style={styles.input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Status</label>
                  <select style={styles.input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="verified">Verified</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#231419' }}>
                <input type="checkbox" checked={Boolean(form.sync_room_status)} onChange={(e) => setForm({ ...form, sync_room_status: e.target.checked })} />
                <span>Auto-sync Room Status (Cleaning when In Progress → Available when Completed)</span>
              </label>
              <div style={styles.field}>
                <label style={styles.label}>Instructions / Notes</label>
                <textarea rows={2} style={styles.input} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div style={styles.modalFooter}>
                <button type="button" style={styles.btnSecondary} onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" style={styles.btnGold}>{editing ? 'Save Changes' : 'Create Task'}</button>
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
  card: { backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '18px', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 6px 20px rgba(74, 9, 27, 0.06)', marginBottom: '18px' },
  cardTitle: { fontSize: '15px', fontWeight: '800', color: '#6B0F2A', margin: '0 0 12px' },
  roomChips: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  roomChip: { padding: '8px 14px', borderRadius: '10px', border: '1px solid', minWidth: '105px' },
  filterBar: { display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '18px' },
  searchBox: { display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)', backgroundColor: '#FAF7F2' },
  searchInput: { background: 'transparent', border: 'none', color: '#231419', outline: 'none', width: '100%', fontSize: '13px', padding: '9px 0' },
  input: { padding: '9px 11px', borderRadius: '9px', border: '1px solid rgba(107, 15, 42, 0.24)', backgroundColor: '#FAF7F2', color: '#231419', fontSize: '13px', width: '100%', boxSizing: 'border-box' },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '11px 12px', fontSize: '11px', fontWeight: '800', color: '#6B0F2A', backgroundColor: '#FAF7F2', borderBottom: '1px solid rgba(107, 15, 42, 0.18)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid rgba(107, 15, 42, 0.08)' },
  td: { padding: '11px 12px', fontSize: '13px', color: '#3D2830', whiteSpace: 'nowrap' },
  emptyTd: { textAlign: 'center', padding: '32px', color: '#6E5860' },
  pill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(107,15,42,0.10)', color: '#6B0F2A' },
  iconBtn: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(107,15,42,0.28)', backgroundColor: '#FAF7F2', color: '#6B0F2A', cursor: 'pointer' },
  iconBtnBlue: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(29,78,216,0.3)', backgroundColor: 'rgba(29,78,216,0.08)', color: '#1D4ED8', cursor: 'pointer' },
  iconBtnGreen: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(21,128,61,0.3)', backgroundColor: 'rgba(21,128,61,0.08)', color: '#15803D', cursor: 'pointer' },
  iconBtnRed: { padding: '6px', borderRadius: '7px', border: '1px solid rgba(185,28,28,0.3)', backgroundColor: 'rgba(185,28,28,0.08)', color: '#B91C1C', cursor: 'pointer' },
  modalOverlay: { position: 'fixed', inset: 0, backgroundColor: 'rgba(35,20,25,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' },
  modalBox: { width: '100%', maxWidth: '660px', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid rgba(107,15,42,0.25)', boxShadow: '0 24px 50px rgba(74,9,27,0.2)', padding: '22px', color: '#231419', maxHeight: '90vh', overflowY: 'auto' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  modalTitle: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: '800', color: '#6B0F2A', margin: 0 },
  closeBtn: { background: 'transparent', border: 'none', color: '#6E5860', cursor: 'pointer' },
  modalForm: { display: 'flex', flexDirection: 'column', gap: '12px' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' },
  field: { display: 'flex', flexDirection: 'column', gap: '5px' },
  label: { fontSize: '12px', fontWeight: '700', color: '#4A353D' },
  modalFooter: { display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' },
}
