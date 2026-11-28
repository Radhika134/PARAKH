import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getCurrentUser, signIn as apiSignIn, signUp as apiSignUp, logoutUser as apiLogout } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  const refreshAuth = useCallback(async () => {
    try {
      const res = await getCurrentUser()
      setUser(res?.authenticated ? res.user : null)
    } catch {
      setUser(null)
    } finally {
      setAuthLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshAuth()
  }, [refreshAuth])

  async function signUp(payload) {
    const res = await apiSignUp(payload)
    if (res?.success && res?.user) {
      setUser(res.user)
    }
    return res
  }

  async function signIn(payload) {
    const res = await apiSignIn(payload)
    if (res?.success && res?.user) {
      setUser(res.user)
    }
    return res
  }

  async function logout() {
    try {
      await apiLogout()
    } finally {
      setUser(null)
    }
  }

  return (
    <AuthContext.Provider value={{ user, authLoading, signUp, signIn, logout, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
