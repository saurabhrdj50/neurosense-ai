import React, { useEffect, useState } from 'react'
import { motion, useScroll, useSpring, useTransform, useMotionValue } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Brain, ShieldCheck, Shield, Activity, LogIn, ArrowRight, Mic, ClipboardList,
  Stethoscope, ScanLine, ScanEye, UserRound, Users, Building2, FlaskConical, Cpu, KeyRound,
  DatabaseZap, UserCog, ScrollText, CheckCircle2, Menu, X,
  FileCheck, UserPlus, Gauge
} from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Table as AstryxTable } from '@astryxdesign/core/Table'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { TabList as AstryxTabList, Tab as AstryxTab } from '@astryxdesign/core/TabList'
import Button from '../../shared/components/ui/Button'
import GlassCard from '../../shared/components/ui/GlassCard'
import ThemeToggle from '../../shared/components/ThemeToggle'
import { useAuth } from '../../providers/AuthProvider'
import { CountUp, Magnetic, useReducedMotionPref } from '../../shared/motion'

/* ─── Scroll-reveal wrapper (collapses to static when motion is reduced) ── */
function Reveal({ children, delay = 0, className = '', y = 22 }) {
  const reduced = useReducedMotionPref()
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-70px' }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* ─── Section eyebrow + heading ──────────────────────────────────────────── */
function SectionHeading({ eyebrow, eyebrowClass = 'text-accent', title, className = '' }) {
  return (
    <Reveal className={`text-center max-w-2xl mx-auto mb-14 ${className}`}>
      <span className={`text-xs font-bold uppercase tracking-widest ${eyebrowClass}`}>{eyebrow}</span>
      <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-2 tracking-tight font-heading">{title}</h2>
    </Reveal>
  )
}

/* ─── Hero product illustration: the analysis console ───────────────────── */
function ConsoleMock() {
  const reduced = useReducedMotionPref()
  const bars = [
    { label: 'MRI Classifier', value: 87, color: '#006a61' },
    { label: 'Cognitive Battery', value: 72, color: '#10B981' },
    { label: 'Speech Acoustics', value: 64, color: '#0284C7' },
    { label: 'Risk Factors', value: 41, color: '#D97706' },
  ]

  /* Pointer-driven tilt: ±4° toward the cursor, spring-damped. */
  const tiltX = useMotionValue(0)
  const tiltY = useMotionValue(0)
  const rotateX = useSpring(useTransform(tiltY, [-0.5, 0.5], [4, -4]), { stiffness: 180, damping: 22 })
  const rotateY = useSpring(useTransform(tiltX, [-0.5, 0.5], [-5, 5]), { stiffness: 180, damping: 22 })
  const handleTilt = (e) => {
    if (reduced) return
    const rect = e.currentTarget.getBoundingClientRect()
    tiltX.set((e.clientX - rect.left) / rect.width - 0.5)
    tiltY.set((e.clientY - rect.top) / rect.height - 0.5)
  }
  const resetTilt = () => { tiltX.set(0); tiltY.set(0) }

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 24, rotateX: 6 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: 0.7, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full"
      style={{ perspective: 1000 }}
    >
      <motion.div
        onMouseMove={handleTilt}
        onMouseLeave={resetTilt}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative rounded-2xl border border-slate-800 bg-[#090d16] text-slate-100 shadow-2xl overflow-hidden text-left"
      >
        {/* window chrome */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 bg-[#0d131f]">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 text-[11px] font-mono font-semibold text-slate-400">NeuroSense AI · Multi-Modal Assessment</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-teal-300 bg-teal-500/15 px-2 py-0.5 rounded-full border border-teal-400/30">
            SAMPLE
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-5 p-5">
          {/* MRI tile with scanning sweep */}
          <div className="relative rounded-xl overflow-hidden border border-border bg-slate-950 aspect-square max-h-[190px]">
            {/* neon brain render (same asset as the login hero) */}
            <img
              src="/images/clinical_mri_axial.jpg"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 m-auto h-[84%] w-auto object-contain opacity-95"
            />
            {/* scan sweep */}
            {!reduced && (
              <motion.div
                className="absolute left-0 right-0 h-8 bg-gradient-to-b from-transparent via-teal-400/25 to-transparent"
                animate={{ top: ['-15%', '100%'] }}
                transition={{ duration: 3.0, repeat: Infinity, ease: 'linear', repeatDelay: 1.5 }}
                aria-hidden="true"
              />
            )}
            <div className="absolute top-2 left-2 text-[9px] font-mono font-bold text-teal-300/90">MRI · T1w</div>
            <div className="absolute bottom-2 left-2 text-[9px] font-mono font-bold text-slate-300/90">Hippocampal ROI</div>
          </div>

          {/* modality bars */}
          <div className="flex flex-col justify-center gap-3.5 min-w-0">
            {bars.map((b, i) => (
              <div key={b.label}>
                <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                  <span className="text-slate-300">{b.label}</span>
                  <motion.span
                    className="font-mono font-bold text-white"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1 + i * 0.25 }}
                  >
                    <CountUp value={b.value} suffix="%" duration={1.2} />
                  </motion.span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: `linear-gradient(90deg, ${b.color}88, ${b.color})` }}
                    initial={reduced ? false : { width: '0%' }}
                    animate={{ width: `${b.value}%` }}
                    transition={{ duration: reduced ? 0 : 1.1, delay: reduced ? 0 : 0.9 + i * 0.25, ease: [0.16, 1, 0.3, 1] }}
                  />
                </div>
              </div>
            ))}

            {/* fused verdict chip */}
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.2, duration: 0.25 }}
              className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-teal-400/30 bg-teal-500/15 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Brain size={15} className="text-teal-300 shrink-0" />
                <span className="text-[11px] font-bold text-white truncate">Fused Assessment · for clinician review</span>
              </div>
              <span className="text-[10px] font-mono font-bold text-primary shrink-0">FN 0.31</span>
            </motion.div>
          </div>
        </div>
      </motion.div>

      <p className="text-center text-[10px] text-subtle mt-3">Product illustration — scores shown are placeholders, not real outputs.</p>
    </motion.div>
  )
}

/* ─── Feature data ───────────────────────────────────────────────────────── */
const FEATURES = [
  { icon: Stethoscope, title: 'Dual-Lens Reporting', desc: 'Instantly toggle between empathetic Patient & Family summaries and precision Clinician diagnostic telemetry with printable visit checklists.', tile: 'from-blue-500 to-indigo-600', glow: 'group-hover:shadow-blue-500/25' },
  { icon: Brain, title: 'MRI Deep Neuroimaging', desc: 'ResNet classifier (CN / MCI / AD) over MRI slices with interactive Grad-CAM cortical activation overlays.', tile: 'from-indigo-500 to-indigo-700', glow: 'group-hover:shadow-indigo-500/25' },
  { icon: ClipboardList, title: 'Cognitive Screening Battery', desc: '15-question multi-domain assessment evaluating temporal orientation, memory recall, and executive calculation.', tile: 'from-emerald-500 to-teal-600', glow: 'group-hover:shadow-emerald-500/25' },
  { icon: Mic, title: 'Speech & Acoustic Biomarkers', desc: 'Multi-lingual audio recording with pause frequency, lexical density, and vocal jitter/shimmer extraction.', tile: 'from-sky-500 to-cyan-600', glow: 'group-hover:shadow-sky-500/25' },
  { icon: Activity, title: 'Clinical Risk Profiling', desc: 'Multivariate lifestyle, genetic, and cardiovascular risk factor evaluation correlated across demographic baselines.', tile: 'from-amber-500 to-orange-600', glow: 'group-hover:shadow-amber-500/25' },
  { icon: ScanEye, title: 'Explainable AI (XAI)', desc: 'Clear anatomical region guidance for the hippocampus, ventricles, and temporoparietal cortex behind model decisions.', tile: 'from-purple-500 to-fuchsia-600', glow: 'group-hover:shadow-purple-500/25' },
]

const WORKFLOW = [
  { icon: UserPlus, step: '01', title: 'Patient Registration', desc: 'Enter demographic data and assign clinical IDs.' },
  { icon: ClipboardList, step: '02', title: 'Clinical Intake', desc: 'Gather cognitive tests, speech audio, and DICOM MRI.' },
  { icon: Cpu, step: '03', title: 'AI Fusion Engine', desc: 'Deep learning models process multi-modal signals.' },
  { icon: FileCheck, step: '04', title: 'Decision Support', desc: 'Review AI output, Grad-CAM overlays, and PDF report.' },
]

const ADMIN_WORKFLOW = [
  { icon: UserCog, step: '01', title: 'Clinician Onboarding', desc: 'Verify clinician credentials and provision role-scoped access.' },
  { icon: Users, step: '02', title: 'Roster Governance', desc: 'Monitor active patient registries and clinician assignments.' },
  { icon: ScrollText, step: '03', title: 'Cryptographic Audit', desc: 'Inspect immutable access logs and clinical export trails.' },
  { icon: Shield, step: '04', title: 'Model & System Health', desc: 'Track MRI inference uptime, latency, and database status.' },
]

const AUDIENCE = [
  { icon: Stethoscope, title: 'Neurologists', desc: 'Cross-verify subtle cognitive decline.' },
  { icon: ScanLine, title: 'Radiologists', desc: 'Accelerate MRI slice review workflows.' },
  { icon: FlaskConical, title: 'Researchers', desc: 'Analyze multimodal longitudinal trends.' },
  { icon: Building2, title: 'Hospital Admins', desc: 'Manage role permissions & compliance.' },
  { icon: Cpu, title: 'Clinical AI Teams', desc: 'Validate model certainty and metrics.' },
]

const SECURITY = [
  { icon: KeyRound, title: 'Secure Authentication', desc: 'Role-based access tokens & encrypted sessions.' },
  { icon: DatabaseZap, title: 'Encrypted Storage', desc: 'AES-256 encryption at rest and TLS 1.3 in transit.' },
  { icon: UserCog, title: 'Role-Based Access', desc: 'Doctor & System Administrator permissions.' },
  { icon: ScrollText, title: 'Audit Logging', desc: 'Complete access trail for institutional compliance.' },
]

const STATS = [
  { value: 3, suffix: '', label: 'MRI Classes', sub: 'CN · MCI · AD outputs' },
  { value: 4, suffix: '', label: 'Evidence Streams', sub: 'MRI · cognition · speech · risk' },
  { value: 15, suffix: '', label: 'Cognitive Questions', sub: 'Structured screening battery' },
  { value: 11, suffix: '', label: 'Clinical Domains', desc: 'Covered risk factors', sub: 'Demographics to lifestyle' },
  { value: 100, suffix: '%', label: 'Human Review', sub: 'AI assists, clinicians decide' },
]

const NAV_LINKS = [
  { href: '#overview', label: 'Platform Overview' },
  { href: '#features', label: 'Core Features' },
  { href: '#workflow', label: 'Clinical Workflow' },
  { href: '#who-uses-it', label: 'Who Uses It' },
  { href: '#security', label: 'Security & Compliance' },
]

const FUSION_ROWS = [
  {
    stream: 'MRI Neuroimaging',
    mod: 'T1w Structural Slice / NIfTI Volume (CN · MCI · AD)',
    role: 'Primary structural biomarker & Grad-CAM saliency',
    weight: '40%',
  },
  {
    stream: 'Cognitive Screening',
    mod: '15-Question Structured Battery (11 Clinical Domains)',
    role: 'Direct functional memory & executive baseline',
    weight: '25%',
  },
  {
    stream: 'Clinical Notes & Speech',
    mod: 'Intake Notes NLP + Acoustic Biomarkers (Displayed separately)',
    role: 'Linguistic & prosodic context weighting',
    weight: '20%',
  },
  {
    stream: 'Clinical Risk Profile',
    mod: '18 Vascular, Lifestyle, Family & Medication Factors',
    role: 'Longitudinal susceptibility adjustment',
    weight: '15%',
  },
]

const FUSION_COLUMNS = [
  {
    key: 'stream',
    header: 'Evidence Stream',
    renderCell: (row) => <span className="font-bold text-foreground whitespace-nowrap">{row.stream}</span>,
  },
  { key: 'mod', header: 'Input Modalities & Indicators' },
  { key: 'role', header: 'Role in Rule-Based Fusion' },
  {
    key: 'weight',
    header: 'Fusion Weight',
    align: 'end',
    renderCell: (row) => <AstryxBadge variant="info" label={row.weight} />,
  },
]

export default function LandingPage() {
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [workflowTab, setWorkflowTab] = useState('clinician')

  const workspacePath = isAdmin ? '/admin/dashboard' : '/dashboard'
  const primaryCtaPath = user ? workspacePath : '/login'
  const primaryCtaLabel = user
    ? (isAdmin ? 'Open Admin Console' : 'Open Workspace')
    : 'Clinician Sign In'

  const { scrollYProgress } = useScroll()
  const progressBar = useSpring(scrollYProgress, { stiffness: 120, damping: 28, restDelta: 0.001 })

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className="min-h-screen text-foreground font-sans bg-background scroll-smooth overflow-x-hidden">
      {/* ── Scroll progress hairline ─────────────────────────────────────── */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-0.5 origin-left bg-primary z-[60]"
        style={{ scaleX: progressBar }}
        aria-hidden="true"
      />

      {/* ── Sticky Top Header ────────────────────────────────────────────── */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl transition-all duration-200 border-b ${
        scrolled ? 'bg-surface/90 border-border shadow-xs' : 'bg-surface/60 border-transparent'
      }`}>
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <div className="w-9 h-9 rounded-lg bg-primary text-[#6bd8cb] flex items-center justify-center shadow-xs">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-foreground">NeuroSense AI</span>
              <span className="block text-[10px] uppercase tracking-widest text-accent font-mono font-semibold">
                Clinical Decision Support
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted">
            {NAV_LINKS.map(link => (
              <a key={link.href} href={link.href} className="hover:text-foreground transition-colors">{link.label}</a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="hidden sm:inline-flex">
              <AstryxButton
                variant="primary"
                size="sm"
                label={primaryCtaLabel}
                icon={<LogIn size={15} />}
                onClick={() => navigate(primaryCtaPath)}
              />
            </div>
            <button
              className="md:hidden p-2 rounded-lg border border-border bg-surface-secondary text-muted hover:text-foreground transition-colors"
              onClick={() => setMobileNavOpen(o => !o)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile nav dropdown */}
        <motion.nav
          initial={false}
          animate={mobileNavOpen ? { opacity: 1, height: 'auto' } : { opacity: 0, height: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="md:hidden overflow-hidden border-t border-border bg-surface/95 backdrop-blur-xl"
        >
          <div className="px-6 py-4 space-y-1">
            {NAV_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileNavOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
              >
                {link.label}
              </a>
            ))}
            <div className="pt-2">
              <AstryxButton
                variant="primary"
                size="md"
                width="100%"
                label={primaryCtaLabel}
                icon={<LogIn size={16} />}
                onClick={() => {
                  setMobileNavOpen(false)
                  navigate(primaryCtaPath)
                }}
              />
            </div>
          </div>
        </motion.nav>
      </header>

      {/* ── SECTION 1: HERO (Split Flagship Layout) ──────────────────────── */}
      <section className="relative pt-16 pb-24 lg:pt-24 lg:pb-28 overflow-hidden">
        <div className="absolute inset-0 grid-pattern opacity-60 pointer-events-none" aria-hidden="true" />

        <div className="max-w-7xl mx-auto px-6 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 text-center lg:text-left">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="mb-6 inline-flex"
            >
              <AstryxBadge
                variant="info"
                icon={<ShieldCheck size={13} />}
                label="Clinical Decision Support · Human-in-the-Loop"
              />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight text-foreground leading-[1.06]"
            >
              NeuroSense AI <br />
              <span className="text-accent">
                Clinical Decision Support System
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="mt-6 text-base sm:text-lg text-muted max-w-2xl mx-auto lg:mx-0 leading-relaxed"
            >
              Empowering neurologists with unified deep-learning analysis across MRI neuroimaging,
              cognitive questionnaires, acoustic speech summaries, clinical risk scoring, and
              Grad-CAM visual explanations — with a clinician always in the loop.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="mt-9 flex flex-wrap items-center justify-center lg:justify-start gap-3"
            >
              <Magnetic className="w-full sm:w-auto">
                <AstryxButton
                  size="lg"
                  variant="primary"
                  label={primaryCtaLabel}
                  icon={<LogIn size={16} />}
                  onClick={() => navigate(primaryCtaPath)}
                />
              </Magnetic>
              <Magnetic className="w-full sm:w-auto" strength={0.14}>
                <AstryxButton
                  size="lg"
                  variant="secondary"
                  label={user ? (isAdmin ? 'Admin Panel' : 'New Assessment') : 'Create Account'}
                  icon={user ? <Activity size={16} /> : <UserPlus size={16} />}
                  onClick={() => navigate(user ? (isAdmin ? '/admin/panel' : '/analysis') : '/login?mode=register')}
                />
              </Magnetic>
              <AstryxButton
                size="lg"
                variant="ghost"
                label="Explore Features"
                endContent={<ArrowRight size={15} />}
                onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
              />
            </motion.div>
          </div>

          <div className="lg:col-span-6">
            <ConsoleMock />
          </div>
        </div>
      </section>

      {/* ── SECTION 2: PLATFORM OVERVIEW (3 Core Pillars) ────────────────── */}
      <section id="overview" className="py-20 relative border-t border-border bg-shell/50">
        <div className="max-w-7xl mx-auto px-6">
          <Reveal className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-accent">Clinical Rationale &amp; Vision</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-1.5 tracking-tight">Why Early Alzheimer&apos;s Detection Matters</h2>
            <p className="text-sm text-muted mt-3 leading-relaxed">
              Timely clinical intervention hinges on recognizing subtle, multi-domain cognitive changes before irreversible neurodegeneration occurs.
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: UserRound, title: '1. Human-in-the-Loop AI', desc: 'Engineered strictly to support clinician judgment, never replace it. Clinician review required for all synthesized inferences.' },
              { icon: ScanEye, title: '2. Grad-CAM Visual Explanations', desc: 'MRI attention overlays showing which image regions most influenced the classifier output — transparent spatial context for radiology review.' },
              { icon: Brain, title: '3. Multimodal Fusion Engine', desc: 'Combines MRI, cognitive, and risk evidence with deterministic weights. Speech biomarkers are surfaced alongside for clinician review.' },
            ].map((item, idx) => (
              <Reveal key={item.title} delay={0.06 * idx}>
                <div className="p-6 bg-card border border-border rounded-lg shadow-2xs hover:border-border-strong transition-all h-full">
                  <div className="w-10 h-10 rounded bg-surface-secondary border border-border flex items-center justify-center text-accent mb-4">
                    <item.icon size={20} aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">{item.title}</h3>
                  <p className="text-xs text-muted leading-relaxed">{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 3: MULTIMODAL FUSION ARCHITECTURE & MATRIX ────────────── */}
      <section id="fusion-architecture" className="py-20 relative border-t border-border bg-surface">
        <div className="max-w-7xl mx-auto px-6">
          <Reveal className="max-w-3xl mb-8">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-accent">Technical Framework</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-1.5 tracking-tight">Multimodal Fusion Architecture &amp; Matrix</h2>
            <p className="text-sm text-muted mt-2 leading-relaxed">
              The core reasoning pipeline utilizes <strong className="text-foreground">rule-based weighted fusion</strong> combining distinct evidence streams into a structured, clinician-evaluable score.
            </p>
          </Reveal>

          <div className="mb-8">
            <AstryxBanner
              status="warning"
              title="Investigational Screening Support"
              description="Reported scores are uncalibrated and intended solely for investigational screening support alongside comprehensive clinical evaluation."
            />
          </div>

          <div className="border border-border rounded-lg overflow-hidden bg-card shadow-2xs">
            <AstryxTable
              data={FUSION_ROWS}
              columns={FUSION_COLUMNS}
              idKey="stream"
              hasHover
              dividers="rows"
              density="balanced"
            />
          </div>
        </div>
      </section>

      {/* ── SECTION 4: CORE DIAGNOSTIC CAPABILITIES ──────────────────────── */}
      <section id="features" className="py-20 relative border-t border-border">
        <div className="max-w-7xl mx-auto px-6">
          <div className="border-b border-border pb-4 mb-12">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-accent">Screening Modalities</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-1.5 tracking-tight">Core Diagnostic Capabilities</h2>
            <p className="text-sm text-muted mt-2 max-w-2xl">
              Six purpose-built clinical screening capabilities developed to support neurologists and memory care clinics.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={0.05 * (i % 3)}>
                <AstryxCard padding={5} elevation="low" height="100%">
                  <div className="flex flex-col justify-between h-full group">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="w-10 h-10 rounded bg-surface-secondary border border-border text-accent flex items-center justify-center">
                          <f.icon size={20} aria-hidden="true" />
                        </div>
                        <AstryxBadge variant="neutral" label={`Module 0${i + 1}`} />
                      </div>
                      <h3 className="text-base font-bold text-foreground mb-1.5 group-hover:text-accent transition-colors">{f.title}</h3>
                      <p className="text-xs text-muted leading-relaxed">{f.desc}</p>
                    </div>
                    <div className="mt-6 pt-3 border-t border-border/70 font-mono text-[11px] text-accent uppercase tracking-wider">
                      Clinician-Verified
                    </div>
                  </div>
                </AstryxCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 5: CLINICAL DECISION WORKFLOW ────────────────────────── */}
      <section id="workflow" className="py-20 relative border-t border-border bg-surface">
        <div className="max-w-7xl mx-auto px-6">
          <Reveal className="text-center max-w-3xl mx-auto mb-10">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-accent">Role-Based Flow</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-1.5 tracking-tight">Clinical &amp; Governance Workflows</h2>
            <p className="text-sm text-muted mt-2">
              Switch views to see how NeuroSense AI connects clinician assessments with institutional oversight.
            </p>
            <div className="mt-6 inline-flex justify-center">
              <AstryxTabList value={workflowTab} onChange={setWorkflowTab} hasDivider>
                <AstryxTab value="clinician" label="For Clinicians" icon={<Stethoscope size={15} />} />
                <AstryxTab value="admin" label="For Hospital Admins" icon={<Shield size={15} />} />
              </AstryxTabList>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {(workflowTab === 'clinician' ? WORKFLOW : ADMIN_WORKFLOW).map((w, i) => (
              <Reveal key={`${workflowTab}-${w.step}`} delay={0.06 * i}>
                <AstryxCard padding={5} elevation="low" height="100%">
                  <div className="flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center gap-3 mb-3">
                        <span className="w-7 h-7 rounded bg-primary text-primary-foreground text-xs font-mono font-bold flex items-center justify-center shrink-0">
                          {w.step}
                        </span>
                        <h4 className="text-sm font-bold text-foreground">{w.title}</h4>
                      </div>
                      <p className="text-xs text-muted leading-relaxed">{w.desc}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-border/70 flex items-center gap-2 text-[11px] font-mono text-accent">
                      <w.icon size={13} aria-hidden="true" />
                      <span>Stage {w.step}</span>
                    </div>
                  </div>
                </AstryxCard>
              </Reveal>
            ))}
          </div>

          <div className="mt-8 flex justify-center">
            <AstryxButton
              variant="primary"
              size="md"
              label={
                workflowTab === 'clinician'
                  ? (user ? 'Start New Assessment' : 'Sign In as Clinician')
                  : (isAdmin ? 'Open Admin Console' : 'Sign In as Admin')
              }
              endContent={<ArrowRight size={15} />}
              onClick={() =>
                navigate(
                  workflowTab === 'clinician'
                    ? (user ? '/analysis' : '/login')
                    : (isAdmin ? '/admin/dashboard' : '/login')
                )
              }
            />
          </div>
        </div>
      </section>

      {/* ── SECTION 6: NUMBERS ───────────────────────────────────────────── */}
      <section className="py-20 relative border-t border-border">
        <div className="max-w-7xl mx-auto px-6">
          <SectionHeading eyebrow="Project Capabilities" title="NeuroSense AI by the Numbers" />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {STATS.map((s, i) => (
              <Reveal key={s.label} delay={0.05 * i}>
                <div className="p-5 rounded-lg bg-card border border-border shadow-2xs text-center hover:border-border-strong transition-all h-full">
                  <p className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight text-foreground">
                    <CountUp value={s.value} suffix={s.suffix} duration={1.1} />
                  </p>
                  <p className="text-xs font-bold text-accent mt-1.5 uppercase tracking-wider">{s.label}</p>
                  <p className="text-[11px] text-muted mt-0.5">{s.sub}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 7: WHO USES IT ───────────────────────────────────────── */}
      <section id="who-uses-it" className="py-20 relative border-t border-border bg-shell/50">
        <div className="max-w-7xl mx-auto px-6">
          <SectionHeading eyebrow="User Ecosystem" title="Who Operates NeuroSense AI" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
            {AUDIENCE.map((u, i) => (
              <Reveal key={u.title} delay={0.05 * i}>
                <div className="p-5 rounded-lg bg-card border border-border shadow-2xs text-center h-full hover:border-border-strong transition-colors group">
                  <div className="w-10 h-10 mx-auto mb-3 rounded bg-surface-secondary border border-border text-accent flex items-center justify-center">
                    <u.icon size={19} aria-hidden="true" />
                  </div>
                  <h4 className="text-xs font-bold text-foreground mb-1">{u.title}</h4>
                  <p className="text-[11px] text-muted">{u.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 8: SECURITY & COMPLIANCE ──────────────────────────────── */}
      <section id="security" className="py-20 relative border-t border-border">
        <div className="max-w-7xl mx-auto px-6">
          <div className="border-b border-border pb-4 mb-12">
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-accent">Data Protection</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mt-1.5 tracking-tight">Security, Governance &amp; Compliance</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
            {SECURITY.map((sec, i) => (
              <Reveal key={sec.title} delay={0.05 * i}>
                <div className="p-5 rounded-lg bg-card border border-border shadow-2xs h-full hover:border-border-strong transition-colors">
                  <div className="flex items-center gap-2 text-foreground font-bold text-sm mb-2">
                    <sec.icon size={16} className="text-accent shrink-0" aria-hidden="true" />
                    <span>{sec.title}</span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{sec.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 8: CALL TO ACTION ────────────────────────────────────── */}
      <section className="py-20 relative border-t border-border bg-surface">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <Reveal>
            <div className="relative rounded-2xl border border-border-strong bg-card p-10 sm:p-14 shadow-sm overflow-hidden">
              <Gauge size={30} className="mx-auto text-primary mb-4" aria-hidden="true" />
              <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-4 tracking-tight font-heading">
                Ready to Start a Clinical Assessment?
              </h2>
              <p className="text-muted text-sm mb-8">Access the clinical workspace for unified multimodal neuroimaging and cognitive screening.</p>
              <Magnetic>
                <Button size="lg" variant="primary" icon={LogIn} onClick={() => navigate('/login')} className="px-8">
                  Access Login Portal
                </Button>
              </Magnetic>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── SECTION 9: FOOTER ────────────────────────────────────────────── */}
      <footer className="py-12 bg-background border-t border-border text-xs text-muted">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-center md:text-left">
            <span className="font-bold text-foreground text-sm block">NeuroSense AI</span>
            <span className="text-[11px] text-muted">Clinical Decision Support System v2.4.0 · Investigational — not a medical device</span>
          </div>
          <div className="flex items-center gap-6">
            {NAV_LINKS.slice(0, 3).map(l => (
              <a key={l.href} href={l.href} className="hover:text-foreground transition-colors">{l.label}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  )
}
