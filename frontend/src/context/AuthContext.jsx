import { useState, useEffect, useCallback } from 'react'
import { authAPI } from '../services/api'
import { AuthContext } from './authContextDef'

function normalizeRole(role) {
  if (!role) return 'STAFF'
  const r = String(role).trim().toLowerCase()
  if (r === 'admin' || r === 'super_admin') return 'SUPER_ADMIN'
  if (r === 'hotel_admin') return 'HOTEL_ADMIN'
  if (r === 'manager') return 'MANAGER'
  if (r === 'receptionist') return 'RECEPTIONIST'
  if (r === 'accountant') return 'ACCOUNTANT'
  if (r === 'staff') return 'STAFF'
  return String(role).trim().toUpperCase()
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('user')
      return savedUser ? JSON.parse(savedUser) : null
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem('token') || null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)

  // Verify stored token & refresh live RBAC permissions on mount
  useEffect(() => {
    let isMounted = true
    const verifyAuth = async () => {
      const savedToken = localStorage.getItem('token')
      if (!savedToken) {
        if (isMounted) setLoading(false)
        return
      }

      try {
        const response = await authAPI.getProfile()
        if (isMounted && response?.data) {
          setUser(response.data)
          localStorage.setItem('user', JSON.stringify(response.data))
        }
      } catch {
        if (isMounted) {
          setUser(null)
          setToken(null)
          localStorage.removeItem('token')
          localStorage.removeItem('user')
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    verifyAuth()
    return () => {
      isMounted = false
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const response = await authAPI.login({ email, password })
    if (response?.data?.token) {
      const { user: userData, token: userToken } = response.data
      setToken(userToken)
      setUser(userData)
      localStorage.setItem('token', userToken)
      localStorage.setItem('user', JSON.stringify(userData))
      return userData
    }
    throw new Error('Authentication failed. No token received.')
  }, [])

  const logout = useCallback(async () => {
    await authAPI.logout()
    setUser(null)
    setToken(null)
  }, [])

  const updateUserSession = useCallback((updatedUser, newToken = null) => {
    if (updatedUser) {
      setUser(updatedUser)
      try {
        localStorage.setItem('user', JSON.stringify(updatedUser))
      } catch {
        // Ignore storage errors
      }
    }
    if (newToken) {
      setToken(newToken)
      try {
        localStorage.setItem('token', newToken)
      } catch {
        // Ignore storage errors
      }
    }
  }, [])

  const hasRole = useCallback(
    (...roles) => {
      if (!user) return false
      const userRole = normalizeRole(user.role)
      return roles.map(normalizeRole).includes(userRole)
    },
    [user],
  )

  const hasPermission = useCallback(
    (moduleName, actionName = 'VIEW') => {
      if (!user) return false
      const userRole = normalizeRole(user.role)
      if (userRole === 'SUPER_ADMIN') return true
      if (!moduleName) return true
      const perms = Array.isArray(user.permissions) ? user.permissions : []
      return perms.includes(`${moduleName}.${String(actionName).toUpperCase()}`)
    },
    [user],
  )

  const value = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    loading,
    login,
    logout,
    updateUserSession,
    hasRole,
    hasPermission,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
