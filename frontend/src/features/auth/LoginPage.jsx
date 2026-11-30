import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Brain, Mail, Lock, User, Shield, Stethoscope, ArrowLeft,
  LockKeyhole, Eye, EyeOff, CalendarDays, CheckCircle2,
  AtSign, Hospital
} from 'lucide-react';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge';
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Divider } from '@astryxdesign/core/Divider';
import { useAuth } from '../../providers/AuthProvider';
import { useReducedMotionPref } from '../../shared/motion';
import API_URL from '../../config/api';

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies entrance choreography. */
const MotionVStack = motion.create(VStack);

const EASE = [0.16, 1, 0.3, 1];

/** Immediate entrance for above-the-fold auth elements. */
function Enter({ children, delay = 0, className = '', y = 12 }) {
  const reduced = useReducedMotionPref();
  return (
    <MotionVStack
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.5, delay: reduced ? 0 : delay, ease: EASE }}
      gap={0}
    >
      {children}
    </MotionVStack>
  );
}

/** Tokenized, accessible input with icon, error state, and password reveal. */
function AuthInput({ label, labelHint, id, icon: Icon, type = 'text', value, onChange, placeholder, error, required, ...props }) {
  const generatedId = React.useId();
  const inputId = id || (label ? `auth-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : generatedId);
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <VStack gap={1}>
      {label && (
        <HStack gap={2} justify="between" vAlign="center">
          <Text
            as="label"
            htmlFor={inputId}
            type="label"
            weight="semibold"
            className="cursor-pointer font-mono uppercase tracking-widest text-muted"
          >
            {label}
          </Text>
          {labelHint && (
            <Text type="supporting" className="text-subtle">
              {labelHint}
            </Text>
          )}
        </HStack>
      )}
      <HStack
        gap={0}
        vAlign="center"
        className={`relative h-11 rounded-xl border bg-surface/60 transition-all duration-200 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 focus-within:bg-card ${
          error ? 'border-danger/80 ring-2 ring-danger/10' : 'border-border hover:border-border-strong'
        }`}
      >
        {Icon && (
          <HStack gap={0} className="pl-3.5 pr-2.5 text-subtle">
            <Icon size={18} aria-hidden="true" />
          </HStack>
        )}
        <input
          id={inputId}
          type={inputType}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          aria-invalid={!!error}
          className="h-full w-full flex-1 bg-transparent px-2.5 text-sm font-medium text-foreground placeholder:text-subtle placeholder:opacity-70 focus:outline-none"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="flex h-full shrink-0 items-center px-3 text-subtle transition-colors hover:text-foreground focus:outline-none"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </HStack>
      {error && (
        <Text as="p" type="supporting" className="text-danger">
          {error}
        </Text>
      )}
    </VStack>
  );
}

/** Shared password rules — kept identical to the backend strength policy. */
const PASSWORD_RULES = [
  { label: '8+ characters', test: (pw) => pw.length >= 8 },
  { label: 'Uppercase letter', test: (pw) => /[A-Z]/.test(pw) },
  { label: 'Number', test: (pw) => /[0-9]/.test(pw) },
  { label: 'Symbol', test: (pw) => /[^a-zA-Z0-9]/.test(pw) }
];

const isStrongPassword = (pw) => PASSWORD_RULES.every((rule) => rule.test(pw));

/** Backend validation errors can arrive as Python dict strings — never show those raw. */
const readableAuthError = (message, fallback) => {
  if (typeof message !== 'string' || !message.trim() || message.trim().startsWith('{')) return fallback;
  return message;
};

/** Live checklist shared by registration and password reset. */
function PasswordChecklist({ password }) {
  return (
    <Grid columns={2} gap={1}>
      {PASSWORD_RULES.map(({ label, test }) => {
        const met = test(password);
        return (
          <HStack key={label} gap={1} align="center">
            <CheckCircle2
              size={13}
              className={met ? 'text-accent' : 'text-subtle opacity-60'}
              aria-hidden="true"
            />
            <Text type="supporting" color={met ? 'accent' : 'secondary'}>
              {label}
            </Text>
          </HStack>
        );
      })}
    </Grid>
  );
}

export default function LoginPage() {
  const { user, isAdmin, login, register, verifyIdentity, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reduced = useReducedMotionPref();

  const [selectedRole, setSelectedRole] = useState('doctor'); // 'doctor' | 'admin'
  const [mode, setMode] = useState(() => (
    searchParams.get('mode') === 'register' ? 'register' : 'login'
  )); // 'login' | 'register'
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [healthRetry, setHealthRetry] = useState(0);

  React.useEffect(() => {
    let isMounted = true;
    let attempts = 0;

    const checkBackendHealth = async () => {
      try {
        const res = await fetch(`${API_URL}/api/health`, { method: 'GET' });
        if (res.ok && isMounted) {
          setServerStatus('online');
          return;
        }
      } catch {
        // Render server cold start warmup in progress
      }

      if (isMounted) {
        attempts++;
        if (attempts < 12) {
          setTimeout(checkBackendHealth, 3000);
        } else {
          setServerStatus('offline');
        }
      }
    };

    checkBackendHealth();
    return () => { isMounted = false; };
  }, [healthRetry]);

  // Form states — registration captures the clinician identity: full name,
  // username (login ID), email, hospital, date of birth (the forgot-password
  // identity factor), and password. The backend hardcodes role='doctor'.
  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    full_name: '',
    date_of_birth: '',
    hospital: '',
    acceptTerms: false
  });

  // Forgot password form states
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotDob, setForgotDob] = useState('');
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotConfirmPw, setForgotConfirmPw] = useState('');

  const setField = (k) => (e) => {
    const val = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setForm(f => ({ ...f, [k]: val }));
    if (errors[k]) setErrors(er => ({ ...er, [k]: null }));
  };

  const validate = () => {
    const newErrors = {};

    if (mode === 'login') {
      if (!form.username.trim()) newErrors.username = 'Please enter your email or username';
      if (!form.password) newErrors.password = 'Please enter your password';
    } else if (mode === 'register' && selectedRole === 'doctor') {
      if (!form.full_name.trim()) newErrors.full_name = 'Full Name is required';

      const username = form.username.trim();
      if (!username) {
        newErrors.username = 'Username is required';
      } else if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
        newErrors.username = 'Username must be 3–30 characters — letters, numbers, underscores, dots, or hyphens only';
      }

      if (!form.email.trim()) {
        newErrors.email = 'Email is required';
      } else if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(form.email.trim())) {
        newErrors.email = 'Please enter a valid email address';
      }

      if (!form.hospital.trim()) {
        newErrors.hospital = 'Hospital / institution is required';
      }

      if (!form.date_of_birth) {
        newErrors.date_of_birth = 'Date of birth is required';
      } else {
        const dob = new Date(form.date_of_birth);
        if (Number.isNaN(dob.getTime()) || dob >= new Date()) {
          newErrors.date_of_birth = 'Date of birth must be a valid past date (YYYY-MM-DD)';
        }
      }

      // Mirror the backend strength rule exactly so users never hit a vague
      // server-side rejection after passing client validation.
      if (!form.password) {
        newErrors.password = 'Password is required';
      } else if (form.password.length < 8 || !/[A-Z]/.test(form.password) || !/[0-9]/.test(form.password) || !/[^a-zA-Z0-9]/.test(form.password)) {
        newErrors.password = 'Password needs 8+ characters with an uppercase letter, a number, and a symbol';
      }

      if (!form.acceptTerms) newErrors.acceptTerms = 'You must agree to the terms';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setErrors({});

    try {
      if (mode === 'login') {
        const result = await login(form.username, form.password);
        if (result.success) {
          // Navigate strictly by the role the backend returned — never by the
          // selected tab, so a doctor choosing the Admin tab is not sent to an
          // admin route they would just be bounced from.
          if (result.role === 'admin') {
            navigate('/admin/dashboard', { replace: true });
          } else {
            navigate('/dashboard', { replace: true });
          }
        } else {
          setErrors({ general: 'Incorrect username or password. Please try again.' });
        }
      } else {
        // The backend username rules forbid '@' and enforce 3–30 chars — the
        // same regex as the client validation above, so a validated form
        // always passes. The hospital field is stored on the clinician
        // profile and shown in the user dictionary.
        const payload = {
          username: form.username.trim(),
          email: form.email,
          password: form.password,
          full_name: form.full_name,
          date_of_birth: form.date_of_birth,
          hospital: form.hospital.trim()
        };
        const res = await register(payload);
        const isSuccess = typeof res === 'boolean' ? res : res?.success;
        if (isSuccess) {
          setMode('login');
          setForm(f => ({ ...f, username: form.username.trim() }));
          setErrors({});
        } else {
          setErrors({ general: readableAuthError(res?.message, 'Could not create account. Please check your details.') });
        }
      }
    } catch (err) {
      setErrors({ general: readableAuthError(err.message, 'An error occurred during sign in.') });
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setErrors({});

    if (forgotStep === 1) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
        setErrors({ forgot: 'Enter a valid clinical email address.' });
        return;
      }
      if (!forgotDob) {
        setErrors({ forgot: 'Enter your date of birth.' });
        return;
      }
    } else {
      if (!isStrongPassword(forgotNewPw)) {
        setErrors({ forgot: 'Password needs 8+ characters with an uppercase letter, a number, and a symbol' });
        return;
      }
      if (forgotNewPw !== forgotConfirmPw) {
        setErrors({ forgot: 'Passwords do not match' });
        return;
      }
    }

    setLoading(true);
    try {
      if (forgotStep === 1) {
        const res = await verifyIdentity(forgotEmail.trim(), forgotDob);
        if (res.success) {
          setErrors({});
          setForgotStep(2);
        } else {
          setErrors({ forgot: readableAuthError(res.message, 'Could not verify those details. Please check your email and date of birth.') });
        }
      } else {
        const res = await resetPassword(forgotEmail.trim(), forgotNewPw, forgotDob);
        if (res.success) {
          setForgotMode(false);
          setForgotStep(1);
          setForgotEmail('');
          setForgotDob('');
          setForgotNewPw('');
          setForgotConfirmPw('');
          setErrors({});
        } else {
          setErrors({ forgot: readableAuthError(res.message, 'Could not reset your password. Please try again.') });
        }
      }
    } catch (err) {
      setErrors({ forgot: readableAuthError(err.message, 'Password reset failed') });
    } finally {
      setLoading(false);
    }
  };

  // One password field definition, reused by both the registration grid and
  // the plain sign-in form so their behavior cannot drift apart.
  const passwordField = (
    <AuthInput
      label="Password"
      labelHint={mode === 'register' && selectedRole === 'doctor' ? '8+ chars, upper, num, symbol' : undefined}
      icon={Lock}
      type="password"
      placeholder="••••••••"
      value={form.password}
      onChange={setField('password')}
      error={errors.password}
    />
  );

  const stepMotion = () => ({
    initial: reduced ? false : { opacity: 0, x: 12 },
    animate: { opacity: 1, x: 0 },
    exit: reduced ? { opacity: 0 } : { opacity: 0, x: -12 },
    transition: { duration: reduced ? 0 : 0.25, ease: EASE },
  });

  return (
    <VStack
      gap={0}
      className="relative flex min-h-screen overflow-hidden bg-background font-sans text-foreground"
    >
      {/* Quiet top navigation */}
      <HStack
        as="header"
        gap={0}
        justify="between"
        vAlign="center"
        className="pointer-events-none absolute inset-x-6 top-5 z-30"
      >
        <AstryxButton
          variant="secondary"
          size="sm"
          label="Home"
          icon={<ArrowLeft size={14} />}
          onClick={() => navigate('/')}
          className="pointer-events-auto"
        />
        {user && (
          <AstryxButton
            variant="primary"
            size="sm"
            label={isAdmin ? 'Open Admin Console' : 'Open Workspace'}
            onClick={() => navigate(isAdmin ? '/admin/dashboard' : '/dashboard')}
            className="pointer-events-auto"
          />
        )}
      </HStack>

      {/* ── Editorial cover ─────────────────────────────────────────────── */}
      <MotionVStack
        as="section"
        gap={0}
        className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-foreground px-12 py-16 text-background lg:flex lg:w-1/2 xl:px-16"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.6, ease: EASE }}
      >
        <Enter delay={0.05}>
          <HStack
            gap={3}
            vAlign="center"
            className="cursor-pointer"
            onClick={() => navigate('/')}
          >
            <VStack
              gap={0}
              className="h-12 w-12 items-center justify-center border border-background/25"
            >
              <Brain size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0}>
              <Heading level={1} className="font-editorial text-2xl tracking-tight text-background">
                NeuroSense AI
              </Heading>
              <Text type="label" className="font-mono uppercase tracking-widest text-background/60">
                Clinical Decision Support
              </Text>
            </VStack>
          </HStack>
        </Enter>

        <Enter delay={0.12} className="my-auto" y={16}>
          <VStack gap={6} maxWidth={460}>
            <Text type="label" className="font-mono uppercase tracking-widest text-background/60">
              Investigational · Research use
            </Text>
            <Divider className="w-10 border-background/40" />
            <Heading
              level={2}
              className="font-editorial text-4xl leading-tight text-background xl:text-5xl"
              textWrap="balance"
            >
              A quieter way to review cognitive evidence.
            </Heading>
            <Text type="body" className="max-w-md leading-relaxed text-background/70">
              MRI attributions, cognitive screening, speech markers, and clinical risk — assembled for review,
              never presented without a clinician in the loop.
            </Text>
            <VStack gap={3}>
              {['MRI attribution', 'Cognitive battery', 'Speech biomarkers'].map((item) => (
                <HStack key={item} gap={3} vAlign="center">
                  <VStack gap={0} className="h-px w-6 bg-background/40" />
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-background/70">
                    {item}
                  </Text>
                </HStack>
              ))}
            </VStack>
          </VStack>
        </Enter>

        <Enter delay={0.2}>
          <VStack gap={4}>
            <Divider className="border-background/20" />
            <HStack gap={3} vAlign="center">
              <LockKeyhole size={15} aria-hidden="true" />
              <Text type="supporting" className="text-background/70">
                Signed sessions · Role-scoped access · Audit trail
              </Text>
            </HStack>
          </VStack>
        </Enter>
      </MotionVStack>

      {/* ── Authentication form ─────────────────────────────────────────── */}
      <VStack
        gap={0}
        className="relative z-10 flex w-full items-center justify-center overflow-y-auto px-6 pb-10 pt-24 sm:px-12 lg:w-1/2 lg:px-16 lg:pt-12"
      >
        <VStack gap={8} maxWidth={448} className="w-full">
          {/* Mobile cover mark */}
          <Enter className="text-center lg:hidden" y={8}>
            <VStack
              as="button"
              type="button"
              gap={2}
              align="center"
              className="cursor-pointer"
              onClick={() => navigate('/')}
            >
              <VStack
                gap={0}
                className="h-12 w-12 items-center justify-center bg-primary text-primary-foreground"
              >
                <Brain size={26} aria-hidden="true" />
              </VStack>
              <Heading level={1} className="font-editorial text-2xl tracking-tight text-foreground">
                NeuroSense AI
              </Heading>
              <Text type="supporting" color="secondary">Clinical Decision Support</Text>
            </VStack>
          </Enter>

          {/* Auth card */}
          <MotionVStack
            gap={0}
            className="overflow-hidden rounded-2xl border border-border bg-card"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : 0.08, ease: EASE }}
          >
            <VStack gap={0} className="h-px w-full bg-accent" />
            <VStack gap={6} padding={8}>

              {/* Card title and mode controls */}
              <VStack gap={4}>
                <HStack gap={3} justify="between" vAlign="start">
                  <VStack gap={1}>
                    <Heading level={2} className="font-editorial text-3xl tracking-tight text-foreground">
                      {forgotMode
                        ? 'Reset Password'
                        : mode === 'login'
                        ? 'Sign In'
                        : 'Create Account'}
                    </Heading>
                    <Text type="supporting" color="secondary">
                      {forgotMode
                        ? 'Enter your clinical email and date of birth to verify your identity.'
                        : mode === 'login'
                        ? 'Enter your credentials to access your workstation.'
                        : 'Register a new clinical doctor account.'}
                    </Text>
                  </VStack>

                  {!forgotMode && serverStatus === 'online' && (
                    <AstryxBadge variant="success" label="Connected" />
                  )}
                  {!forgotMode && serverStatus === 'checking' && (
                    <AstryxBadge variant="warning" label="Connecting" />
                  )}
                </HStack>

                {/* Role switcher */}
                {!forgotMode && (
                  <SegmentedControl
                    value={selectedRole}
                    onChange={(newRole) => {
                      setSelectedRole(newRole);
                      if (newRole === 'admin') setMode('login');
                      setErrors({});
                    }}
                    label="Select workspace role"
                    layout="fill"
                    size="sm"
                  >
                    <SegmentedControlItem
                      value="doctor"
                      label="Doctor"
                      icon={<Stethoscope size={14} />}
                    />
                    <SegmentedControlItem
                      value="admin"
                      label="Admin"
                      icon={<Shield size={14} />}
                    />
                  </SegmentedControl>
                )}

                {/* Mode switcher */}
                {!forgotMode && selectedRole === 'doctor' && (
                  <SegmentedControl
                    value={mode}
                    onChange={(m) => {
                      setMode(m);
                      setErrors({});
                    }}
                    label="Select authentication mode"
                    layout="fill"
                    size="md"
                  >
                    <SegmentedControlItem value="login" label="Sign In" />
                    <SegmentedControlItem value="register" label="Create Account" />
                  </SegmentedControl>
                )}

                {!forgotMode && selectedRole === 'admin' && (
                  <AstryxBanner
                    status="info"
                    title="Administrator Access"
                    description="Admin accounts use institutional credentials. Self-service registration is disabled."
                  />
                )}

                {!forgotMode && serverStatus === 'offline' && (
                  <AstryxBanner
                    status="warning"
                    title="Backend Unreachable"
                    description="The API server is offline or still warming up."
                    endContent={
                      <AstryxButton
                        size="sm"
                        variant="secondary"
                        label="Retry"
                        onClick={() => {
                          setServerStatus('checking');
                          setHealthRetry((n) => n + 1);
                        }}
                      />
                    }
                  />
                )}
              </VStack>

              {/* Error banner */}
              <AnimatePresence>
                {errors.general && (
                  <MotionVStack
                    gap={0}
                    initial={reduced ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={{ duration: reduced ? 0 : 0.2, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <AstryxBanner status="error" title={errors.general} />
                  </MotionVStack>
                )}
              </AnimatePresence>

              {/* Forgot password */}
              {forgotMode ? (
                <VStack as="form" onSubmit={handleForgotSubmit} gap={4}>
                  <Grid columns={2} gap={1} className="rounded-xl border border-border bg-canvas/60 p-1">
                    <VStack
                      gap={0}
                      className={`rounded-lg px-2 py-2 transition-all ${
                        forgotStep === 1 ? 'bg-card shadow-sm' : ''
                      }`}
                    >
                      <HStack gap={2} justify="center" vAlign="center">
                        <VStack
                          gap={0}
                          className={`h-5 w-5 items-center justify-center rounded-full ${
                            forgotStep === 1
                              ? 'bg-accent text-primary-foreground'
                              : 'bg-surface-hover text-subtle'
                          }`}
                        >
                          <Text type="label" weight="bold">
                            {forgotStep > 1 ? '✓' : '1'}
                          </Text>
                        </VStack>
                        <Text
                          type="label"
                          weight="semibold"
                          className={forgotStep === 1 ? 'text-foreground' : 'text-muted'}
                        >
                          Verify Identity
                        </Text>
                      </HStack>
                    </VStack>
                    <VStack
                      gap={0}
                      className={`rounded-lg px-2 py-2 transition-all ${
                        forgotStep === 2 ? 'bg-card shadow-sm' : ''
                      }`}
                    >
                      <HStack gap={2} justify="center" vAlign="center">
                        <VStack
                          gap={0}
                          className={`h-5 w-5 items-center justify-center rounded-full ${
                            forgotStep === 2
                              ? 'bg-accent text-primary-foreground'
                              : 'bg-surface-hover text-subtle'
                          }`}
                        >
                          <Text type="label" weight="bold">2</Text>
                        </VStack>
                        <Text
                          type="label"
                          weight="semibold"
                          className={forgotStep === 2 ? 'text-foreground' : 'text-muted'}
                        >
                          Reset Password
                        </Text>
                      </HStack>
                    </VStack>
                  </Grid>

                  {errors.forgot && (
                    <AstryxBanner status="error" title={errors.forgot} />
                  )}

                  <AnimatePresence mode="wait">
                    {forgotStep === 1 ? (
                      <MotionVStack key="forgot-step-1" {...stepMotion()} gap={4}>
                        <AuthInput
                          label="Email Address"
                          icon={Mail}
                          type="email"
                          placeholder="doctor@hospital.org"
                          value={forgotEmail}
                          onChange={e => setForgotEmail(e.target.value)}
                          required
                        />
                        <AuthInput
                          label="Date of Birth"
                          icon={CalendarDays}
                          type="date"
                          placeholder="YYYY-MM-DD"
                          value={forgotDob}
                          onChange={e => setForgotDob(e.target.value)}
                          required
                        />
                        <AstryxButton
                          type="submit"
                          variant="primary"
                          size="lg"
                          width="100%"
                          isLoading={loading}
                          label="Verify & Continue"
                        />
                      </MotionVStack>
                    ) : (
                      <MotionVStack key="forgot-step-2" {...stepMotion()} gap={4}>
                        <AstryxBanner
                          status="success"
                          title="Identity Verified"
                          description={forgotEmail}
                        />
                        <AuthInput
                          label="New Password"
                          labelHint="8+ chars, upper, num, symbol"
                          icon={Lock}
                          type="password"
                          placeholder="Enter new password"
                          value={forgotNewPw}
                          onChange={e => setForgotNewPw(e.target.value)}
                          required
                        />
                        <PasswordChecklist password={forgotNewPw} />
                        <AuthInput
                          label="Confirm New Password"
                          icon={Lock}
                          type="password"
                          placeholder="Confirm new password"
                          value={forgotConfirmPw}
                          onChange={e => setForgotConfirmPw(e.target.value)}
                          required
                        />
                        <AstryxButton
                          type="submit"
                          variant="primary"
                          size="lg"
                          width="100%"
                          isLoading={loading}
                          label="Reset Password"
                        />
                      </MotionVStack>
                    )}
                  </AnimatePresence>

                  <HStack gap={2} justify="center" wrap="wrap">
                    {forgotStep === 2 && (
                      <AstryxButton
                        variant="ghost"
                        size="sm"
                        label="Edit Email / DOB"
                        icon={<ArrowLeft size={14} />}
                        onClick={() => { setForgotStep(1); setErrors({}); }}
                      />
                    )}
                    <AstryxButton
                      variant="ghost"
                      size="sm"
                      label="Back to Sign In"
                      icon={<ArrowLeft size={14} />}
                      onClick={() => {
                        setForgotMode(false);
                        setForgotStep(1);
                        setForgotNewPw('');
                        setForgotConfirmPw('');
                        setErrors({});
                      }}
                    />
                  </HStack>
                </VStack>
              ) : (
                /* Main authentication form */
                <VStack as="form" onSubmit={handleSubmit} gap={4}>
                  {mode === 'register' && selectedRole === 'doctor' ? (
                    <VStack gap={4}>
                      <Grid columns={{ minWidth: 150, max: 2 }} gap={4}>
                        <AuthInput
                          label="Full Name"
                          icon={User}
                          placeholder="Dr. Sarah Jenkins"
                          value={form.full_name}
                          onChange={setField('full_name')}
                          error={errors.full_name}
                        />
                        <AuthInput
                          label="Username"
                          labelHint="3–30 chars"
                          icon={AtSign}
                          placeholder="dr_sarah"
                          value={form.username}
                          onChange={setField('username')}
                          error={errors.username}
                        />
                      </Grid>
                      <Grid columns={{ minWidth: 150, max: 2 }} gap={4}>
                        <AuthInput
                          label="Clinical Email"
                          icon={Mail}
                          type="email"
                          placeholder="sarah@hospital.org"
                          value={form.email}
                          onChange={setField('email')}
                          error={errors.email}
                        />
                        <AuthInput
                          label="Hospital / Institution"
                          icon={Hospital}
                          placeholder="City General Hospital"
                          value={form.hospital}
                          onChange={setField('hospital')}
                          error={errors.hospital}
                        />
                      </Grid>
                      <Grid columns={{ minWidth: 150, max: 2 }} gap={4}>
                        <AuthInput
                          label="Date of Birth"
                          icon={CalendarDays}
                          type="date"
                          placeholder="YYYY-MM-DD"
                          value={form.date_of_birth}
                          onChange={setField('date_of_birth')}
                          error={errors.date_of_birth}
                        />
                        {passwordField}
                      </Grid>
                      <PasswordChecklist password={form.password} />
                      <Text type="supporting" color="secondary">
                        Date of birth is only used to verify your identity if you forget your password.
                      </Text>
                    </VStack>
                  ) : (
                    <VStack gap={4}>
                      {mode === 'login' && (
                        <AuthInput
                          label={selectedRole === 'admin' ? 'Admin Username' : 'Email or Username'}
                          icon={User}
                          placeholder={selectedRole === 'admin' ? 'admin' : 'dr_sarah'}
                          value={form.username}
                          onChange={setField('username')}
                          error={errors.username}
                        />
                      )}
                      {passwordField}
                    </VStack>
                  )}

                  {mode === 'login' && selectedRole === 'doctor' && (
                    <HStack gap={2} justify="end">
                      <button
                        type="button"
                        onClick={() => { setForgotMode(true); setForgotStep(1); setErrors({}); }}
                        className="text-xs font-semibold text-accent transition-colors hover:text-foreground hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </HStack>
                  )}

                  {mode === 'register' && selectedRole === 'doctor' && (
                    <CheckboxInput
                      label="I agree to the Terms of Service & Privacy Policy"
                      size="sm"
                      value={form.acceptTerms}
                      onChange={(checked) => {
                        setForm(f => ({ ...f, acceptTerms: checked }));
                        if (errors.acceptTerms) setErrors(er => ({ ...er, acceptTerms: null }));
                      }}
                      status={errors.acceptTerms ? { type: 'error', message: errors.acceptTerms } : undefined}
                    />
                  )}

                  <VStack gap={3} paddingBlockStart={2}>
                    <AstryxButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      width="100%"
                      isLoading={loading}
                      label={mode === 'login' ? 'Sign In' : 'Create Account'}
                    />
                    {mode === 'register' && selectedRole === 'doctor' && (
                      <HStack gap={2} justify="center">
                        <button
                          type="button"
                          onClick={() => { setMode('login'); setErrors({}); }}
                          className="text-xs font-medium text-accent transition-colors hover:text-foreground hover:underline"
                        >
                          Already have an account? Sign In
                        </button>
                      </HStack>
                    )}
                  </VStack>
                </VStack>
              )}

              <VStack gap={0} className="border-t border-border pt-2">
                <Text type="supporting" color="secondary" justify="center">
                  Research use only. Not certified as a primary diagnostic device.
                </Text>
              </VStack>

            </VStack>
          </MotionVStack>
        </VStack>
      </VStack>
    </VStack>
  );
}
