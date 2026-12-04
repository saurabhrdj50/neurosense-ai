import React, { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockKeyhole,
  Mail,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useTheme } from '../../providers/ThemeProvider'
import BrainCanvas from './components/BrainCanvas'
import Button from '../../shared/components/ui/Button'
import { authApi } from './api/authApi'

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const { isDark } = useTheme()
  const [searchParams] = useSearchParams()

  const token = (searchParams.get('token') || '').trim()
  const initialEmail = (searchParams.get('email') || '').trim()

  const [email, setEmail] = useState(initialEmail)
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const inputRefs = useRef([])

  const otpCode = digits.join('')
  const usingToken = Boolean(token)

  const handleDigitChange = (idx, rawVal) => {
    const clean = rawVal.replace(/\D/g, '')
    if (!clean) {
      const next = [...digits]
      next[idx] = ''
      setDigits(next)
      return
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('')
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < pasted.length; i += 1) next[i] = pasted[i]
      setDigits(next)
      inputRefs.current[Math.min(pasted.length, 5)]?.focus()
      return
    }
    const next = [...digits]
    next[idx] = clean
    setDigits(next)
    if (idx < 5) inputRefs.current[idx + 1]?.focus()
  }

  const handleDigitKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowRight' && idx < 5) {
      inputRefs.current[idx + 1]?.focus()
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!usingToken) {
      if (!email.trim()) {
        setErrorMsg('Please enter your registered email address.')
        return
      }
      if (otpCode.length !== 6) {
        setErrorMsg('Please enter the 6-digit reset code from your email.')
        return
      }
    }

    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const payload = usingToken
        ? { token, new_password: newPassword }
        : { email: email.trim(), otp: otpCode, new_password: newPassword }
      const res = await authApi.resetPasswordPayload(payload)
      if (res?.success) {
        toast.success('Password reset successfully! You can now sign in.')
        setDone(true)
      } else {
        setErrorMsg(res?.message || 'Could not reset password.')
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Invalid or expired reset link/code.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row relative overflow-hidden font-sans bg-background text-foreground">
      <div className="absolute top-5 left-6 right-6 z-30 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="pointer-events-auto px-4 py-2 rounded-xl backdrop-blur-md border border-border bg-card/80 text-muted hover:text-foreground shadow-xs hover:border-primary/50 flex items-center gap-2 text-xs font-semibold transition-all group"
        >
          <ArrowLeft size={15} className="group-hover:-translate-x-1 transition-transform" />
          <span>Back to Sign In</span>
        </button>
      </div>

      {/* Left Hero Panel */}
      <div className="hidden lg:flex lg:w-[50%] relative p-12 lg:p-16 flex-col justify-between overflow-hidden border-r border-border bg-gradient-to-br from-surface-secondary via-primary-soft to-surface-secondary">
        <BrainCanvas isDark={isDark} />

        <div className="relative z-10 flex items-center gap-3 mt-12 cursor-pointer" onClick={() => navigate('/')}>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs bg-primary text-primary-foreground">
            <Brain className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-heading">NeuroSense AI</h1>
            <p className="text-xs font-medium text-muted">Clinical Neuroimaging Workstation</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md my-auto space-y-4">
          <div className="absolute -inset-x-10 -inset-y-8 -z-10 bg-gradient-to-r from-background/85 via-background/60 to-transparent blur-md rounded-3xl" aria-hidden="true" />
          <h2 className="text-4xl font-extrabold tracking-tight text-foreground leading-tight font-heading">
            Reset Clinician Password
          </h2>
          <p className="text-base text-muted leading-relaxed">
            Use the reset link or 6-digit security code sent to your inbox to set a new password.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 border-t border-border pt-4 text-xs font-medium text-muted">
          <LockKeyhole size={15} className="text-emerald-500 dark:text-emerald-400" />
          <span>Protected Clinical Authentication</span>
        </div>
      </div>

      {/* Right Card */}
      <div className="w-full lg:w-[50%] flex items-center justify-center p-6 sm:p-12 relative z-10 overflow-y-auto pt-20 lg:pt-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden text-center mb-4 cursor-pointer" onClick={() => navigate('/')}>
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto shadow-xs mb-2 bg-primary text-primary-foreground">
              <Brain className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold text-foreground font-heading">NeuroSense AI</h1>
            <p className="text-xs text-muted">Clinical Neuroimaging Workstation</p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="rounded-2xl border border-border bg-card shadow-lg p-7 sm:p-8 space-y-6"
          >
            {done ? (
              <div className="text-center py-4 space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={30} />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-extrabold text-foreground font-heading">Password Updated</h2>
                  <p className="text-xs text-muted leading-relaxed">
                    Your password has been reset. You can now sign in with your new credentials.
                  </p>
                </div>
                <Button type="button" onClick={() => navigate('/login', { replace: true })} className="w-full btn-sheen">
                  Sign In to NeuroSense AI <ArrowRight size={15} />
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mb-3">
                    <KeyRound size={20} />
                  </div>
                  <h2 className="text-xl font-extrabold text-foreground font-heading">Choose a New Password</h2>
                  <p className="text-xs text-muted leading-relaxed">
                    {usingToken
                      ? 'Enter and confirm your new password below.'
                      : 'Enter the 6-digit reset code from your email and choose a new password.'}
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {!usingToken && (
                    <>
                      <div>
                        <label htmlFor="reset-email-input" className="block text-xs font-semibold text-muted mb-1.5 ml-0.5">
                          Clinician Email
                        </label>
                        <div className="relative flex items-center">
                          <span className="absolute left-3.5 text-muted pointer-events-none">
                            <Mail size={16} />
                          </span>
                          <input
                            id="reset-email-input"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="doctor@hospital.org"
                            required
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-foreground placeholder:text-muted/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-muted mb-2 ml-0.5">
                          6-Digit Reset Code
                        </label>
                        <div className="grid grid-cols-6 gap-2">
                          {digits.map((digit, idx) => (
                            <input
                              key={idx}
                              ref={(el) => { inputRefs.current[idx] = el }}
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              aria-label={`Reset digit ${idx + 1}`}
                              value={digit}
                              onChange={(e) => handleDigitChange(idx, e.target.value)}
                              onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                              className="h-12 text-center text-lg font-mono font-extrabold rounded-xl border border-border bg-surface text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="reset-new-pw" className="block text-xs font-semibold text-muted mb-1.5 ml-0.5">
                      New Password
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-muted pointer-events-none">
                        <Lock size={16} />
                      </span>
                      <input
                        id="reset-new-pw"
                        type={showPw ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="8+ chars, uppercase, number & symbol"
                        required
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-border bg-surface text-foreground placeholder:text-muted/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((s) => !s)}
                        className="absolute right-3 text-muted hover:text-foreground"
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reset-confirm-pw" className="block text-xs font-semibold text-muted mb-1.5 ml-0.5">
                      Confirm New Password
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-muted pointer-events-none">
                        <Lock size={16} />
                      </span>
                      <input
                        id="reset-confirm-pw"
                        type={showPw ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-foreground placeholder:text-muted/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
                      />
                    </div>
                  </div>

                  <Button type="submit" loading={submitting} className="w-full btn-sheen">
                    Reset Password
                  </Button>
                </form>

                <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted">Code or link expired?</span>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="font-bold text-primary hover:underline"
                  >
                    Request a new reset
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  )
}

