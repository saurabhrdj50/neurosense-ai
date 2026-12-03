import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  AlertCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useTheme } from '../../providers/ThemeProvider'
import BrainCanvas from './components/BrainCanvas'
import Button from '../../shared/components/ui/Button'
import { authApi } from './api/authApi'

export default function VerifyEmailPage() {
  const navigate = useNavigate()
  const { isDark } = useTheme()
  const [searchParams] = useSearchParams()

  const token = (searchParams.get('token') || '').trim()
  const initialEmail = (searchParams.get('email') || '').trim()

  // 'link-verifying' | 'otp' | 'success' | 'link-error'
  const [view, setView] = useState(token ? 'link-verifying' : 'otp')
  const [statusMessage, setStatusMessage] = useState(
    token ? 'Verifying your email address...' : ''
  )
  const [email, setEmail] = useState(initialEmail)
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [errorMsg, setErrorMsg] = useState('')
  const inputRefs = useRef([])

  // Auto-verify when opened via ?token=...
  useEffect(() => {
    if (!token) return
    let active = true
    setView('link-verifying')
    authApi
      .verifyEmail(token)
      .then((res) => {
        if (!active) return
        if (res?.success) {
          setView('success')
          setStatusMessage(res.message || 'Your email has been verified. You can now sign in.')
        } else {
          setView('link-error')
          setStatusMessage(res?.message || 'This verification link is invalid or has expired.')
        }
      })
      .catch((err) => {
        if (!active) return
        setView('link-error')
        setStatusMessage(err?.message || 'This verification link is invalid or has expired.')
      })
    return () => {
      active = false
    }
  }, [token])

  // Cooldown timer for resend button
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const otpCode = digits.join('')

  const handleDigitChange = (idx, rawVal) => {
    const clean = rawVal.replace(/\D/g, '')
    if (!clean) {
      const next = [...digits]
      next[idx] = ''
      setDigits(next)
      return
    }
    // Support pasting or typing multiple digits
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('')
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < pasted.length; i += 1) next[i] = pasted[i]
      setDigits(next)
      const focusIdx = Math.min(pasted.length, 5)
      inputRefs.current[focusIdx]?.focus()
      return
    }
    const next = [...digits]
    next[idx] = clean
    setDigits(next)
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus()
    }
  }

  const handleDigitKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowRight' && idx < 5) {
      inputRefs.current[idx + 1]?.focus()
    } else if (e.key === 'Enter' && otpCode.length === 6) {
      e.preventDefault()
      handleVerifyOtp(e)
    }
  }

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setErrorMsg('Please enter your registered email address.')
      return
    }
    if (otpCode.length !== 6) {
      setErrorMsg('Please enter all 6 digits from your verification email.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    try {
      const res = await authApi.verifyOtp(cleanEmail, otpCode)
      if (res?.success) {
        toast.success('Email verified! You can now sign in.')
        setView('success')
        setStatusMessage(res.message || 'Your email has been verified. You can now sign in.')
      } else {
        setErrorMsg(res?.message || 'Invalid verification code.')
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Invalid or expired verification code.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResend = async () => {
    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setErrorMsg('Enter your registered email address first.')
      return
    }
    setResending(true)
    setErrorMsg('')
    try {
      const res = await authApi.resendVerification(cleanEmail)
      toast.success(res?.message || 'New verification link & code sent!')
      setCooldown(30)
      setDigits(['', '', '', '', '', ''])
      if (view === 'link-error') {
        setView('otp')
      }
      inputRefs.current[0]?.focus()
    } catch (err) {
      setErrorMsg(err?.message || 'Could not resend verification email.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row relative overflow-hidden font-sans bg-background text-foreground">
      {/* Top Header Navigation */}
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

      {/* ── LEFT HERO PANEL (matches LoginPage) ── */}
      <div className="hidden lg:flex lg:w-[50%] relative p-12 lg:p-16 flex-col justify-between overflow-hidden border-r border-border bg-gradient-to-br from-surface-secondary via-primary-soft to-surface-secondary">
        <BrainCanvas isDark={isDark} />

        <div className="relative z-10 flex items-center gap-3 mt-12 cursor-pointer" onClick={() => navigate('/')}>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs bg-primary text-primary-foreground">
            <Brain className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-heading">
              NeuroSense AI
            </h1>
            <p className="text-xs font-medium text-muted">
              Clinical Neuroimaging Workstation
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-md my-auto space-y-4">
          <div className="absolute -inset-x-10 -inset-y-8 -z-10 bg-gradient-to-r from-background/85 via-background/60 to-transparent blur-md rounded-3xl" aria-hidden="true" />
          <h2 className="text-4xl font-extrabold tracking-tight text-foreground leading-tight font-heading">
            Clinician Account Verification
          </h2>
          <p className="text-base text-muted leading-relaxed">
            Verify your email using the 1-click link or the 6-digit security code sent to your inbox to activate clinical access.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 border-t border-border pt-4 text-xs font-medium text-muted">
          <LockKeyhole size={15} className="text-emerald-500 dark:text-emerald-400" />
          <span>Protected Clinical Authentication</span>
        </div>
      </div>

      {/* ── RIGHT VERIFICATION CARD ── */}
      <div className="w-full lg:w-[50%] flex items-center justify-center p-6 sm:p-12 relative z-10 overflow-y-auto pt-20 lg:pt-12">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Logo */}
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
            {view === 'link-verifying' && (
              <div className="text-center py-6 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <Loader2 size={28} className="animate-spin" />
                </div>
                <h2 className="text-xl font-extrabold text-foreground font-heading">
                  Verifying Your Email
                </h2>
                <p className="text-xs text-muted leading-relaxed">{statusMessage}</p>
              </div>
            )}

            {view === 'success' && (
              <div className="text-center py-4 space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={30} />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-extrabold text-foreground font-heading">
                    Email Verified
                  </h2>
                  <p className="text-xs text-muted leading-relaxed">{statusMessage}</p>
                </div>
                <Button
                  type="button"
                  onClick={() => navigate('/login', { replace: true })}
                  className="w-full btn-sheen"
                >
                  Sign In to NeuroSense AI <ArrowRight size={15} />
                </Button>
              </div>
            )}

            {(view === 'otp' || view === 'link-error') && (
              <>
                <div className="space-y-1.5">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mb-3">
                    <KeyRound size={20} />
                  </div>
                  <h2 className="text-xl font-extrabold text-foreground font-heading">
                    {view === 'link-error' ? 'Link Expired or Invalid' : 'Verify Your Email'}
                  </h2>
                  <p className="text-xs text-muted leading-relaxed">
                    {view === 'link-error'
                      ? `${statusMessage} You can enter your 6-digit code or request a new email below.`
                      : 'Enter the 6-digit verification code sent to your email address (valid for 15 minutes).'}
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  {/* Email field */}
                  <div>
                    <label htmlFor="verify-email-input" className="block text-xs font-semibold text-muted mb-1.5 ml-0.5">
                      Clinician Email
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-muted pointer-events-none">
                        <Mail size={16} />
                      </span>
                      <input
                        id="verify-email-input"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="doctor@hospital.org"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-foreground placeholder:text-muted/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* 6-digit OTP boxes */}
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-2 ml-0.5">
                      6-Digit Verification Code
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {digits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => { inputRefs.current[idx] = el }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          aria-label={`Verification digit ${idx + 1}`}
                          value={digit}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                          className="h-12 text-center text-lg font-mono font-extrabold rounded-xl border border-border bg-surface text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                        />
                      ))}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    loading={submitting}
                    disabled={otpCode.length !== 6}
                    className="w-full btn-sheen"
                  >
                    Verify Email
                  </Button>
                </form>

                <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted">Didn&apos;t receive the email?</span>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending || cooldown > 0}
                    className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={resending ? 'animate-spin' : ''} />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend Code & Link'}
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
