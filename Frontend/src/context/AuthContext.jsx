import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiError, requestJson } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Restores the current session from the backend when the app starts or refreshes.
  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const current = await requestJson('/api/auth/me')
      setUser(current)
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) setUser(null)
      else setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Sends the chosen role with credentials; backend authorization remains authoritative.
  const login = useCallback(async (email, password, selectedRole) => {
    setError('')
    const current = await requestJson('/api/auth/login', { method: 'POST', body: { email, password, selectedRole } })
    if (!current.roles?.includes(selectedRole)) {
      throw new ApiError(403, 'This account is not assigned to the selected role. Choose an assigned role or contact an administrator.')
    }
    setUser(current)
    return current
  }, [])

  const logout = useCallback(async () => {
    setError('')
    await requestJson('/api/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, error, login, logout, refresh }), [user, loading, error, login, logout, refresh])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() { return useContext(AuthContext) }
