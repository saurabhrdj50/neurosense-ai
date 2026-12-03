/**
 * @fileoverview Authentication context providing login, registration, logout,
 * identity verification, and password reset for the entire app.
 */
import { createContext, useContext, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { authApi } from '../features/auth/api/authApi'
import { setAnalysisResults } from '../context/ResultsStore'
import { UNAUTHORIZED_EVENT } from '../services/apiClient'

const AuthContext = createContext(null)

/** localStorage prefix used for assessment drafts (generic + per-patient keys). */
const DRAFT_STORAGE_PREFIX = 'neurosense_analysis_draft'
const RESULTS_STORAGE_KEY = 'neurosense_latest_analysis_results'

/**
 * Removes locally cached patient PHI (assessment drafts and the latest
 * analysis results) from browser storage. Called on logout so no patient
 * data survives the session in sessionStorage/localStorage.
 */
function clearPhiCaches() {
  try {
    setAnalysisResults(null)
    sessionStorage.removeItem(RESULTS_STORAGE_KEY)
    const draftKeys = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(DRAFT_STORAGE_PREFIX)) draftKeys.push(key)
    }
    draftKeys.forEach((key) => localStorage.removeItem(key))
  } catch {
    // Storage may be unavailable (private browsing) — nothing else to do
  }
}

/**
 * Provides authentication state and actions to the entire component tree.
 *
 * On mount, it calls the `/api/auth/current-user` endpoint to restore any
 * existing server session before the first render.
 *
 * @param {object}          props
 * @param {React.ReactNode} props.children
 * @returns {JSX.Element}
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [role, setRole] = useState(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    authApi.getCurrentUser()
      .then(data => {
        if (data.authenticated) {
          setUser(data.user)
          setRole(data.role || data.user?.role)
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  /* Global session-expiry handling: apiClient dispatches UNAUTHORIZED_EVENT
   * when any non-auth endpoint answers 401. Clear auth state and return to
   * the login screen (never redirect when already there — avoids loops). */
  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
      setRole(null)
      if (window.location.pathname !== '/login') {
        toast.error('Your session has expired. Please sign in again.')
        navigate('/login', { replace: true })
      }
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [navigate])

  /**
   * Authenticates a user with username and password.
   *
   * @param {string} username  The user's username or email address.
   * @param {string} password  The user's plaintext password.
   * @returns {Promise<{success: boolean, role?: string}>}
   */
  const login = async (username, password) => {
    const data = await authApi.login(username, password)
    if (data.success) {
      setUser(data.user)
      setRole(data.role || data.user?.role)
      toast.success(`Welcome back, ${data.user?.full_name || username}!`)
      return { success: true, role: data.role || data.user?.role }
    }
    toast.error(data.message || 'Invalid credentials')
    return { success: false }
  }

  /**
   * Registers a new doctor account.
   *
   * @param {object} payload  Registration fields (username, email, password,
   *   full_name, institution, department, license_number).
   * @returns {Promise<boolean>} `true` on success, `false` on failure.
   */
  const register = async (payload) => {
    const data = await authApi.register({ ...payload, role: 'doctor' })
    if (data.success) {
      toast.success(
        data.requires_verification
          ? 'Account created! Please check your email to verify your address.'
          : 'Account created! Please log in.'
      )
    } else {
      toast.error(data.message || 'Registration failed')
    }
    return data
  }

  /**
   * Verifies a user's identity by email + date of birth as the first step
   * of the forgot-password flow.
   *
   * @param {string} email          The user's registered email address.
   * @param {string} dateOfBirth    The user's date of birth in YYYY-MM-DD.
   * @returns {Promise<{success: boolean, reset_token?: string, message?: string}>}
   */
  const verifyIdentity = async (email, dateOfBirth) => {
    const data = await authApi.forgotPassword(email, dateOfBirth)
    return data
  }

  /**
   * Resets the user's password.
   *
   * Accepts two calling conventions:
   * 1. `resetPassword(email, newPassword, dateOfBirth)` — verifies identity first
   *    via email + date of birth, then resets using the returned token.
   * 2. `resetPassword(token, newPassword)` — resets directly with a token.
   *
   * @param {string} emailOrToken
   * @param {string} newPassword
   * @param {string} [dateOfBirth]
   * @returns {Promise<{success: boolean, message?: string}>}
   */
  const resetPassword = async (emailOrToken, newPassword, dateOfBirth) => {
    let data;
    if (newPassword !== undefined) {
      const verifyRes = await authApi.forgotPassword(emailOrToken, dateOfBirth)
      if (!verifyRes.success || !verifyRes.reset_token) {
        toast.error(verifyRes.message || 'Identity verification failed')
        return verifyRes
      }
      data = await authApi.resetPassword(verifyRes.reset_token, newPassword)
    } else {
      data = await authApi.resetPassword(emailOrToken, newPassword)
    }
    if (data.success) toast.success('Password reset successfully! You can now sign in.')
    else toast.error(data.message || 'Password reset failed')
    return data
  }

  /**
   * Logs the current user out, clears local auth state, and removes cached
   * patient PHI (assessment drafts + latest analysis results) from storage.
   *
   * @returns {Promise<void>}
   */
  const logout = async () => {
    await authApi.logout()
    setUser(null)
    setRole(null)
    clearPhiCaches()
    toast.success('Logged out successfully')
  }

  return (
    <AuthContext.Provider value={{ user, role, loading, login, register, logout, verifyIdentity, resetPassword, isAdmin: role === 'admin', isDoctor: role === 'doctor' }}>
      {children}
    </AuthContext.Provider>
  )
}

/**
 * Convenience hook to consume the AuthContext.
 *
 * @returns {{ user: object|null, role: string|null, loading: boolean,
 *   login: function, register: function, logout: function,
 *   verifyIdentity: function, resetPassword: function,
 *   isAdmin: boolean, isDoctor: boolean }}
 */
export const useAuth = () => useContext(AuthContext)
