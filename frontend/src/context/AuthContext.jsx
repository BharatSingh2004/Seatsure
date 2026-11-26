import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // On page load, ask the API who we are (the cookie decides).
  useEffect(() => {
    api('/auth/me')
      .then((r) => setUser(r.data))
      .catch(async () => {
        // Access token may have expired: try the refresh cookie once.
        try { setUser((await api('/auth/refresh', { method: 'POST' })).data) } catch { setUser(null) }
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } })
    setUser(r.data)
    return r.data
  }
  const register = async (data) => {
    const r = await api('/auth/register', { method: 'POST', body: data })
    setUser(r.data)
    return r.data
  }
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
