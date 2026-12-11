import { useState, useEffect, useCallback } from 'react'
import {
  Activity,
  Search,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Crown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { adminAPI } from '../services/api'
import { exportToPDF, exportTableToExcel } from '../utils/exportUtils'

export default function ActivityLogs() {
  const [logs, setLogs] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [search, setSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await adminAPI.getActivityLogs({
        search: search || undefined,
        module: moduleFilter !== 'all' ? moduleFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 25,
      })
      if (res?.success && res.data) {
        setLogs(res.data.logs || [])
        if (res.data.pagination) setPagination(res.data.pagination)
      }
    } catch (err) {
      setError(err?.message || 'Failed to load activity logs.')
    } finally {
      setLoading(false)
    }
  }, [search, moduleFilter, startDate, endDate, page])

  useEffect(() => {
    const id = setTimeout(() => { loadLogs() }, 0)
    return () => clearTimeout(id)
  }, [loadLogs])

  const exportCols = [
    { header: 'Timestamp', accessor: (l) => new Date(l.created_at).toLocaleString('en-IN') },
    { header: 'Actor', accessor: (l) => l.actor_email || 'System' },
    { header: 'Role', accessor: (l) => l.actor_role || '-' },
    { header: 'Module', key: 'module' },
    { header: 'Action', key: 'action' },
    { header: 'Description', key: 'description' },
    { header: 'IP Address', accessor: (l) => l.ip_address || '-' },
  ]

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <div style={styles.badge}><Crown size={13} color="#6B0F2A" /><span>SECURITY &amp; COMPLIANCE AUDIT TRAIL</span></div>
          <h1 style={styles.title}>Admin Activity Logs</h1>
          <p style={styles.subtitle}>
            Immutable audit trail for logins, logouts, account creation, role/permission updates, financial actions, and settings changes
          </p>
        </div>

        <div style={styles.actions}>
          <button style={styles.btnSecondary} onClick={loadLogs}><RefreshCw size={15} /><span>Refresh</span></button>
          <button style={styles.btnExcel} onClick={() => exportTableToExcel({ sheetName: 'Activity Logs', columns: exportCols, rows: logs, filename: 'GitaDevi-Activity-Logs.xlsx' })}>
            <FileSpreadsheet size={15} /><span>Excel</span>
          </button>
          <button style={styles.btnGold} onClick={() => exportToPDF({ title: 'ADMIN & SECURITY ACTIVITY LOGS', columns: exportCols, rows: logs, filename: 'GitaDevi-Activity-Logs.pdf' })}>
            <FileText size={15} /><span>PDF</span>
          </button>
        </div>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}

      <div style={styles.filterBar}>
        <div style={styles.searchBox}>
          <Search size={15} color="#6E5860" />
          <input
            style={styles.searchInput}
            placeholder="Search actor email, action, or description..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <select
          style={styles.input}
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="all">All Modules</option>
          {[
            'auth', 'admin_management', 'system_settings', 'rooms', 'guests',
            'reservations', 'check_in_out', 'payments', 'billing', 'expenses',
            'inventory', 'staff', 'attendance', 'payroll', 'digital_registers',
            'housekeeping', 'maintenance',
          ].map((m) => (
            <option key={m} value={m}>{m.replace(/_/g, ' ').toUpperCase()}</option>
          ))}
        </select>
        <input type="date" style={styles.input} value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} />
        <input type="date" style={styles.input} value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} />
      </div>

      <div style={styles.card}>
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>TIMESTAMP</th>
                <th style={styles.th}>ACTOR</th>
                <th style={styles.th}>MODULE</th>
                <th style={styles.th}>ACTION</th>
                <th style={styles.th}>DESCRIPTION</th>
                <th style={styles.th}>IP ADDRESS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={styles.emptyTd}>Loading audit trail...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} style={styles.emptyTd}>No activity logs match the filters.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} style={styles.tr}>
                    <td style={styles.td}>{new Date(l.created_at).toLocaleString('en-IN')}</td>
                    <td style={styles.td}>
                      <div style={{ fontWeight: '700', color: '#6B0F2A' }}>{l.actor_name || l.actor_email || 'System'}</div>
                      <div style={{ fontSize: '11px', color: '#6E5860' }}>
                        {l.actor_email || '-'} {l.actor_role ? `• ${l.actor_role}` : ''}
                      </div>
                    </td>
                    <td style={styles.td}><span style={styles.modPill}>{String(l.module).toUpperCase()}</span></td>
                    <td style={styles.td}><span style={styles.actPill}>{l.action}</span></td>
                    <td style={{ ...styles.td, whiteSpace: 'normal', minWidth: '240px' }}>{l.description}</td>
                    <td style={styles.td}>{l.ip_address || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div style={styles.paginationRow}>
          <span style={{ fontSize: '12.5px', color: '#6E5860' }}>
            <Activity size={13} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button style={styles.pageBtn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={15} /></button>
            <button style={styles.pageBtn} disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={15} /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

const styles = {
  container: { padding: '24px', color: '#231419', maxWidth: '1440px', margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '18px' },
  badge: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', backgroundColor: 'rgba(107, 15, 42, 0.08)', border: '1px solid rgba(107, 15, 42, 0.25)', fontSize: '11px', fontWeight: '700', color: '#6B0F2A' },
  title: { fontSize: '28px', fontWeight: '900', color: '#6B0F2A', margin: '8px 0 4px' },
  subtitle: { fontSize: '13.5px', color: '#6E5860', margin: 0 },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  btnGold: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)', color: '#FAF7F2', fontWeight: '800', fontSize: '13px', cursor: 'pointer' },
  btnExcel: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(21,128,61,0.35)', backgroundColor: 'rgba(21,128,61,0.10)', color: '#15803D', fontWeight: '700', fontSize: '13px', cursor: 'pointer' },
  btnSecondary: { display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(107, 15, 42, 0.25)', backgroundColor: '#FFFFFF', color: '#6B0F2A', fontWeight: '600', fontSize: '13px', cursor: 'pointer' },
  errorBox: { padding: '12px 16px', borderRadius: '10px', backgroundColor: 'rgba(185,28,28,0.08)', border: '1px solid rgba(185,28,28,0.3)', color: '#B91C1C', marginBottom: '14px' },
  filterBar: { display: 'grid', gridTemplateColumns: '2fr 1.2fr 0.9fr 0.9fr', gap: '10px', padding: '14px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(107, 15, 42, 0.16)', boxShadow: '0 4px 14px rgba(74, 9, 27, 0.05)', marginBottom: '18px' },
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
  modPill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(107,15,42,0.10)', color: '#6B0F2A' },
  actPill: { padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', backgroundColor: 'rgba(29,78,216,0.10)', color: '#1D4ED8' },
  paginationRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(107,15,42,0.10)' },
  pageBtn: { padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(107,15,42,0.25)', backgroundColor: '#FAF7F2', color: '#6B0F2A', cursor: 'pointer' },
}
