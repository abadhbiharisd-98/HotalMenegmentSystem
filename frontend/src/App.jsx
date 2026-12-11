import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/layout/ProtectedRoute'
import Layout from './components/layout/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Rooms from './pages/Rooms'
import Guests from './pages/Guests'
import Reservations from './pages/Reservations'
import CheckInOut from './pages/CheckInOut'
import Payments from './pages/Payments'
import Invoices from './pages/Invoices'
import Expenses from './pages/Expenses'
import Staff from './pages/Staff'
import Attendance from './pages/Attendance'
import Payroll from './pages/Payroll'
import Inventory from './pages/Inventory'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import DigitalRegister from './pages/DigitalRegister'
import Housekeeping from './pages/Housekeeping'
import Maintenance from './pages/Maintenance'
import AdminManagement from './pages/AdminManagement'
import RolesPermissions from './pages/RolesPermissions'
import ActivityLogs from './pages/ActivityLogs'
import SecuritySettings from './pages/SecuritySettings'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Auth Route */}
          <Route path="/login" element={<Login />} />

          {/* Protected Authenticated Routes with RBAC Enforcement */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />

              <Route path="/rooms" element={<ProtectedRoute requiredPermission="rooms.VIEW"><Rooms /></ProtectedRoute>} />
              <Route path="/guests" element={<ProtectedRoute requiredPermission="guests.VIEW"><Guests /></ProtectedRoute>} />
              <Route path="/reservations" element={<ProtectedRoute requiredPermission="reservations.VIEW"><Reservations /></ProtectedRoute>} />
              <Route path="/check-in-out" element={<ProtectedRoute requiredPermission="check_in_out.VIEW"><CheckInOut /></ProtectedRoute>} />
              <Route path="/payments" element={<ProtectedRoute requiredPermission="payments.VIEW"><Payments /></ProtectedRoute>} />
              <Route path="/invoices" element={<ProtectedRoute requiredPermission="billing.VIEW"><Invoices /></ProtectedRoute>} />
              <Route path="/expenses" element={<ProtectedRoute requiredPermission="expenses.VIEW"><Expenses /></ProtectedRoute>} />
              <Route path="/staff" element={<ProtectedRoute requiredPermission="staff.VIEW"><Staff /></ProtectedRoute>} />
              <Route path="/attendance" element={<ProtectedRoute requiredPermission="attendance.VIEW"><Attendance /></ProtectedRoute>} />
              <Route path="/payroll" element={<ProtectedRoute requiredPermission="payroll.VIEW"><Payroll /></ProtectedRoute>} />
              <Route path="/inventory" element={<ProtectedRoute requiredPermission="inventory.VIEW"><Inventory /></ProtectedRoute>} />
              <Route path="/digital-register" element={<ProtectedRoute requiredPermission="digital_registers.VIEW"><DigitalRegister /></ProtectedRoute>} />
              <Route path="/housekeeping" element={<ProtectedRoute requiredPermission="housekeeping.VIEW"><Housekeeping /></ProtectedRoute>} />
              <Route path="/maintenance" element={<ProtectedRoute requiredPermission="maintenance.VIEW"><Maintenance /></ProtectedRoute>} />
              <Route path="/reports" element={<ProtectedRoute requiredPermission="reports.VIEW"><Reports /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute requiredPermission="system_settings.VIEW"><Settings /></ProtectedRoute>} />

              {/* Super Admin Governance Control Panel */}
              <Route path="/admin/users" element={<ProtectedRoute requiredRoles={['SUPER_ADMIN']}><AdminManagement /></ProtectedRoute>} />
              <Route path="/admin/roles" element={<ProtectedRoute requiredRoles={['SUPER_ADMIN']}><RolesPermissions /></ProtectedRoute>} />
              <Route path="/admin/logs" element={<ProtectedRoute requiredRoles={['SUPER_ADMIN']}><ActivityLogs /></ProtectedRoute>} />
              <Route path="/admin/security" element={<ProtectedRoute requiredRoles={['SUPER_ADMIN']}><SecuritySettings /></ProtectedRoute>} />
            </Route>
          </Route>

          {/* Catch-all redirection */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
