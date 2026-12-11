import axios from 'axios'

// Centralized Axios instance
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

// Request Interceptor: Attach JWT Token if available
apiClient.interceptors.request.use(
  (config) => {
    try {
      const token = localStorage.getItem('token')
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    } catch {
      // Handle environments where localStorage might be restricted
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

// Response Interceptor: Centralized error handling & token expiry detection
apiClient.interceptors.response.use(
  (response) => {
    return response.data
  },
  (error) => {
    const errorResponse = {
      message: 'An unexpected error occurred. Please try again.',
      status: error.response ? error.response.status : null,
      errors: error.response?.data?.errors || null,
      raw: error,
    }

    if (error.response) {
      // Backend sent custom error message
      errorResponse.message =
        error.response.data?.message ||
        `Request failed with status ${error.response.status}`

      // Handle 401 Unauthorized (token expired or invalid)
      if (error.response.status === 401) {
        try {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
        } catch {
          // Ignore storage errors
        }
      }
    } else if (error.request) {
      // Network error or server unreachable
      errorResponse.message =
        'Cannot connect to server. Please check your network connection.'
    } else {
      errorResponse.message = error.message
    }

    return Promise.reject(errorResponse)
  },
)

// Export Modular API Services
export const authAPI = {
  login: (credentials) => apiClient.post('/auth/login', credentials),
  register: (userData) => apiClient.post('/auth/register', userData),
  getProfile: () => apiClient.get('/auth/me'),
  updateProfile: (data) => apiClient.put('/auth/profile', data),
  changePassword: (data) => apiClient.post('/auth/change-password', data),
  getAllUsers: () => apiClient.get('/auth/users'),
  logout: async () => {
    try {
      const token = localStorage.getItem('token')
      if (token) {
        await apiClient.post('/auth/logout').catch(() => {})
      }
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    } catch {
      // Ignore storage errors
    }
  },
}

export const roomAPI = {
  getRooms: (params) => apiClient.get('/rooms', { params }),
  getRoomTypes: () => apiClient.get('/rooms/types'),
  getRoomById: (id) => apiClient.get(`/rooms/${id}`),
  createRoom: (data) => apiClient.post('/rooms', data),
  updateRoom: (id, data) => apiClient.put(`/rooms/${id}`, data),
  deleteRoom: (id) => apiClient.delete(`/rooms/${id}`),
}

export const reservationAPI = {
  getReservations: (params) => apiClient.get('/reservations', { params }),
  getReservationById: (id) => apiClient.get(`/reservations/${id}`),
  getAvailableRooms: (params) => apiClient.get('/reservations/available-rooms', { params }),
  createReservation: (data) => apiClient.post('/reservations', data),
  updateReservation: (id, data) => apiClient.put(`/reservations/${id}`, data),
  updateStatus: (id, status) =>
    apiClient.patch(`/reservations/${id}/status`, { status }),
  deleteReservation: (id) => apiClient.delete(`/reservations/${id}`),
}

export const guestAPI = {
  getGuests: (params) => apiClient.get('/guests', { params }),
  getGuestById: (id) => apiClient.get(`/guests/${id}`),
  getGuestHistory: (id) => apiClient.get(`/guests/${id}/history`),
  createGuest: (data) => apiClient.post('/guests', data),
  updateGuest: (id, data) => apiClient.put(`/guests/${id}`, data),
  deleteGuest: (id) => apiClient.delete(`/guests/${id}`),
}

export const checkInOutAPI = {
  checkIn: (data) => apiClient.post('/check-in-out/check-in', data),
  walkInCheckIn: (data) => apiClient.post('/check-in-out/walk-in', data),
  checkOut: (data) => apiClient.post('/check-in-out/check-out', data),
  getFolio: (reservationId) => apiClient.get(`/check-in-out/folio/${reservationId}`),
  getStatus: (reservationId) => apiClient.get(`/check-in-out/${reservationId}`),
  getActiveStays: (params) => apiClient.get('/check-in-out/active', { params }),
  getEligible: (params) => apiClient.get('/check-in-out/eligible', { params }),
  getHistory: (params) => apiClient.get('/check-in-out/history', { params }),
  getSummary: () => apiClient.get('/check-in-out/summary'),
}

export const paymentAPI = {
  getAllPayments: (params) => apiClient.get('/payments', { params }),
  getPaymentStats: () => apiClient.get('/payments/stats'),
  getPendingReservations: (params) => apiClient.get('/payments/pending-reservations', { params }),
  getPaymentById: (id) => apiClient.get(`/payments/${id}`),
  createPayment: (data) => apiClient.post('/payments', data),
  processRefund: (id, data) => apiClient.post(`/payments/${id}/refund`, data),
  getPaymentsByReservation: (reservationId) =>
    apiClient.get(`/payments/reservation/${reservationId}`),
}

export const invoiceAPI = {
  getAllInvoices: (params) => apiClient.get('/invoices', { params }),
  getInvoiceStats: () => apiClient.get('/invoices/stats'),
  getEligibleReservations: (params) =>
    apiClient.get('/invoices/eligible-reservations', { params }),
  getInvoiceById: (id) => apiClient.get(`/invoices/${id}`),
  generateInvoice: (data) => apiClient.post('/invoices/generate', data),
  getInvoiceByReservation: (reservationId) =>
    apiClient.get(`/invoices/reservation/${reservationId}`),
  updateStatus: (id, paymentStatus) =>
    apiClient.patch(`/invoices/${id}/status`, { paymentStatus }),
}

export const expenseAPI = {
  getExpenses: (params) => apiClient.get('/expenses', { params }),
  getStats: () => apiClient.get('/expenses/stats'),
  getReports: (params) => apiClient.get('/expenses/reports', { params }),
  getExpenseById: (id) => apiClient.get(`/expenses/${id}`),
  createExpense: (data) => apiClient.post('/expenses', data),
  updateExpense: (id, data) => apiClient.put(`/expenses/${id}`, data),
  deleteExpense: (id) => apiClient.delete(`/expenses/${id}`),
  getSummary: () => apiClient.get('/expenses/summary'),
}

export const staffAPI = {
  getStaff: (params) => apiClient.get('/staff', { params }),
  getStats: () => apiClient.get('/staff/stats'),
  getStaffById: (id) => apiClient.get(`/staff/${id}`),
  createStaff: (data) => apiClient.post('/staff', data),
  updateStaff: (id, data) => apiClient.put(`/staff/${id}`, data),
  toggleStatus: (id) => apiClient.patch(`/staff/${id}/status`),
  deleteStaff: (id) => apiClient.delete(`/staff/${id}`),
}

export const attendanceAPI = {
  getStats: (params) => apiClient.get('/attendance/stats', { params }),
  getDailySheet: (params) => apiClient.get('/attendance/daily', { params }),
  getDirectory: (params) => apiClient.get('/attendance', { params }),
  getById: (id) => apiClient.get(`/attendance/${id}`),
  getStaffHistory: (staffId, params) => apiClient.get(`/attendance/staff/${staffId}`, { params }),
  createAttendance: (data) => apiClient.post('/attendance', data),
  batchMarkAttendance: (data) => apiClient.post('/attendance/batch', data),
  updateAttendance: (id, data) => apiClient.put(`/attendance/${id}`, data),
  deleteAttendance: (id) => apiClient.delete(`/attendance/${id}`),
  getReports: (params) => apiClient.get('/attendance/reports', { params }),
}

export const payrollAPI = {
  getStats: (params) => apiClient.get('/payroll/stats', { params }),
  getPreview: (params) => apiClient.get('/payroll/preview', { params }),
  generatePayroll: (data) => apiClient.post('/payroll/generate', data),
  approvePayroll: (id) => apiClient.post(`/payroll/${id}/approve`),
  batchApprovePayroll: (data) => apiClient.post('/payroll/batch-approve', data),
  recordPayment: (id, data) => apiClient.post(`/payroll/${id}/pay`, data),
  addAdjustment: (id, data) => apiClient.post(`/payroll/${id}/adjust`, data),
  getDirectory: (params) => apiClient.get('/payroll', { params }),
  getById: (id) => apiClient.get(`/payroll/${id}`),
  getStaffHistory: (staffId) => apiClient.get(`/payroll/staff/${staffId}`),
  getSalarySlip: (id) => apiClient.get(`/payroll/${id}/slip`),
  deletePayroll: (id) => apiClient.delete(`/payroll/${id}`),
}

export const inventoryAPI = {
  getStats: () => apiClient.get('/inventory/stats'),
  getLowStockAlerts: () => apiClient.get('/inventory/low-stock'),
  getBillableCatalog: () => apiClient.get('/inventory/billable-catalog'),
  getCategories: (params) => apiClient.get('/inventory/categories', { params }),
  getCategoryById: (id) => apiClient.get(`/inventory/categories/${id}`),
  createCategory: (data) => apiClient.post('/inventory/categories', data),
  updateCategory: (id, data) => apiClient.put(`/inventory/categories/${id}`, data),
  deleteCategory: (id) => apiClient.delete(`/inventory/categories/${id}`),
  getItems: (params) => apiClient.get('/inventory/items', { params }),
  getItemById: (id) => apiClient.get(`/inventory/items/${id}`),
  createItem: (data) => apiClient.post('/inventory/items', data),
  updateItem: (id, data) => apiClient.put(`/inventory/items/${id}`, data),
  deleteItem: (id) => apiClient.delete(`/inventory/items/${id}`),
  getServices: (params) => apiClient.get('/inventory/services', { params }),
  getServiceById: (id) => apiClient.get(`/inventory/services/${id}`),
  createService: (data) => apiClient.post('/inventory/services', data),
  updateService: (id, data) => apiClient.put(`/inventory/services/${id}`, data),
  deleteService: (id) => apiClient.delete(`/inventory/services/${id}`),
  stockIn: (data) => apiClient.post('/inventory/stock-in', data),
  stockOut: (data) => apiClient.post('/inventory/stock-out', data),
  stockAdjust: (data) => apiClient.post('/inventory/adjust', data),
  getMovements: (params) => apiClient.get('/inventory/movements', { params }),
  addItemToInvoice: (invoiceId, data) => apiClient.post(`/inventory/invoices/${invoiceId}/items`, data),
  getInvoiceItems: (invoiceId) => apiClient.get(`/inventory/invoices/${invoiceId}/items`),
}

export const reportsAPI = {
  getOverview: (params) => apiClient.get('/reports/overview', { params }),
  getBookings: (params) => apiClient.get('/reports/bookings', { params }),
}

export const settingsAPI = {
  getSettings: () => apiClient.get('/settings'),
  updateSettings: (data) => apiClient.put('/settings', data),
}

export const digitalRegisterAPI = {
  getStats: () => apiClient.get('/digital-register/stats'),
  getEntries: (params) => apiClient.get('/digital-register', { params }),
  getById: (id) => apiClient.get(`/digital-register/${id}`),
  createEntry: (data) => apiClient.post('/digital-register', data),
  updateEntry: (id, data) => apiClient.put(`/digital-register/${id}`, data),
  deleteEntry: (id) => apiClient.delete(`/digital-register/${id}`),
}

export const housekeepingAPI = {
  getStats: () => apiClient.get('/housekeeping/stats'),
  getTasks: (params) => apiClient.get('/housekeeping', { params }),
  getById: (id) => apiClient.get(`/housekeeping/${id}`),
  createTask: (data) => apiClient.post('/housekeeping', data),
  updateTask: (id, data) => apiClient.put(`/housekeeping/${id}`, data),
  deleteTask: (id) => apiClient.delete(`/housekeeping/${id}`),
}

export const maintenanceAPI = {
  getStats: () => apiClient.get('/maintenance/stats'),
  getRequests: (params) => apiClient.get('/maintenance', { params }),
  getById: (id) => apiClient.get(`/maintenance/${id}`),
  createRequest: (data) => apiClient.post('/maintenance', data),
  updateRequest: (id, data) => apiClient.put(`/maintenance/${id}`, data),
  deleteRequest: (id) => apiClient.delete(`/maintenance/${id}`),
}

export const adminAPI = {
  getUsers: (params) => apiClient.get('/admin/users', { params }),
  createUser: (data) => apiClient.post('/admin/users', data),
  updateUser: (id, data) => apiClient.put(`/admin/users/${id}`, data),
  toggleUserStatus: (id, status) => apiClient.patch(`/admin/users/${id}/status`, { status }),
  resetPassword: (id, newPassword) => apiClient.post(`/admin/users/${id}/reset-password`, { newPassword }),
  getRoles: () => apiClient.get('/admin/roles'),
  getPermissions: () => apiClient.get('/admin/permissions'),
  updateRolePermissions: (roleId, permissionCodes) =>
    apiClient.put(`/admin/roles/${roleId}/permissions`, { permissionCodes }),
  getActivityLogs: (params) => apiClient.get('/admin/activity-logs', { params }),
  getSecuritySettings: () => apiClient.get('/admin/security-settings'),
  updateSecuritySettings: (data) => apiClient.put('/admin/security-settings', data),
}

export const healthAPI = {
  checkHealth: () => apiClient.get('/health'),
}

export default apiClient
