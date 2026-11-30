import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  Brain, ShieldCheck, Shield, Activity, LogIn, ArrowRight, Mic, ClipboardList,
  Stethoscope, ScanLine, UserRound, Users, Building2, FlaskConical, Cpu,
  KeyRound, DatabaseZap, UserCog, ScrollText, Menu, X, FileCheck, UserPlus,
  Gauge, ScanEye
} from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Table as AstryxTable } from '@astryxdesign/core/Table'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { TabList as AstryxTabList, Tab as AstryxTab } from '@astryxdesign/core/TabList'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import { Link as AstryxLink } from '@astryxdesign/core/Link'
import { AspectRatio } from '@astryxdesign/core/AspectRatio'
import ThemeToggle from '../../shared/components/ThemeToggle'
import { useAuth } from '../../providers/AuthProvider'
import { CountUp, Magnetic, useReducedMotionPref } from '../../shared/motion'

/* Motion wrappers around Astryx layout primitives: layout stays token-driven,
   motion only supplies entrance choreography. */
const MotionVStack = motion.create(VStack)
const MotionHStack = motion.create(HStack)

const EASE = [0.16, 1, 0.3, 1]

/* ─── Scroll-reveal wrapper (static when motion is reduced) ─────────────── */
function Reveal({ children, delay = 0, className = '', y = 16, gap = 0 }) {
  const reduced = useReducedMotionPref()
  return (
    <MotionVStack
      gap={gap}
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  )
}

/* ─── Immediate entrance for hero elements ─────────────────────────────── */
function Enter({ children, delay = 0, className = '', y = 16 }) {
  const reduced = useReducedMotionPref()
  return (
    <MotionVStack
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  )
}

/* ─── Editorial section intro ──────────────────────────────────────────── */
function SectionIntro({ eyebrow, title, description, align = 'start', className = '' }) {
  const centered = align === 'center'
  return (
    <Reveal
      className={`${centered ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'} ${className}`}
      gap={3}
    >
      <VStack gap={2}>
        <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-accent">
          {eyebrow}
        </Text>
        <VStack className="h-px w-10 bg-accent" />
      </VStack>
      <Heading
        level={2}
        className="font-editorial text-fluid-display tracking-tight text-foreground"
        textWrap="balance"
      >
        {title}
      </Heading>
      {description && (
        <Text type="body" color="secondary" className="max-w-2xl leading-relaxed">
          {description}
        </Text>
      )}
    </Reveal>
  )
}

/* ─── Hero case-sheet illustration ─────────────────────────────────────── */
function CaseSheet() {
  const reduced = useReducedMotionPref()
  const bars = [
    { label: 'MRI classifier', value: 87 },
    { label: 'Cognitive battery', value: 72 },
    { label: 'Speech acoustics', value: 64 },
    { label: 'Risk profile', value: 41 },
  ]

  return (
    <Enter delay={0.3} y={24} className="w-full">
      <AstryxCard padding={5} elevation="low" className="relative border border-border bg-card surface-luminous hairline-highlight">
        <VStack gap={5}>
          <HStack gap={3} vAlign="center" justify="between">
            <VStack gap={0.5}>
              <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                De-identified case · Fig. 01
              </Text>
              <Text type="supporting" color="primary" className="font-editorial text-lg">
                Multimodal evidence summary
              </Text>
            </VStack>
            <AstryxBadge variant="neutral" label="SAMPLE" />
          </HStack>

          <Divider />

          <Grid columns={{ minWidth: 280, max: 2 }} gap={5} align="center">
            <VStack className="relative overflow-hidden border border-border bg-canvas" gap={0}>
              <AspectRatio ratio={1} fit="contain">
                <motion.img
                  src="/images/clinical_mri_axial.jpg"
                  alt="Axial brain MRI slice used in the illustrative case sheet"
                  draggable={false}
                  className="h-full w-full object-contain"
                  initial={reduced ? false : { scale: 1 }}
                  animate={reduced ? undefined : { scale: [1, 1.035, 1] }}
                  transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
                />
              </AspectRatio>
              <Text type="label" className="absolute left-3 top-3 font-mono text-subtle">MRI · T1w</Text>
              <Text type="label" className="absolute bottom-3 left-3 font-mono text-subtle">Hippocampal ROI</Text>
            </VStack>

            <VStack gap={4}>
              {bars.map((bar, i) => (
                <VStack key={bar.label} gap={1.5}>
                  <HStack justify="between" vAlign="center">
                    <Text type="supporting" color="secondary">{bar.label}</Text>
                    <Text type="code" weight="semibold" color="primary">
                      <CountUp value={bar.value} suffix="%" duration={1.1} />
                    </Text>
                  </HStack>
                  <VStack className="h-1 overflow-hidden rounded-full bg-border" gap={0}>
                    <MotionVStack
                      className="h-full rounded-full bg-accent"
                      gap={0}
                      initial={reduced ? false : { width: '0%' }}
                      animate={{ width: `${bar.value}%` }}
                      transition={{ duration: reduced ? 0 : 1, delay: reduced ? 0 : 0.5 + i * 0.12, ease: EASE }}
                    />
                  </VStack>
                </VStack>
              ))}

              <HStack
                gap={3}
                vAlign="center"
                justify="between"
                className="mt-1 border border-border bg-surface p-3"
              >
                <HStack gap={2} vAlign="center">
                  <Brain size={16} className="shrink-0 text-accent" aria-hidden="true" />
                  <Text type="supporting" weight="semibold" color="primary">Clinician review required</Text>
                </HStack>
                <Text type="code" className="text-accent">FN 0.31</Text>
              </HStack>
            </VStack>
          </Grid>

          <Text type="supporting" color="secondary">
            Illustrative interface. Scores shown are placeholders, not clinical outputs.
          </Text>
        </VStack>
      </AstryxCard>
    </Enter>
  )
}

/* ─── Content data ─────────────────────────────────────────────────────── */
const PILLARS = [
  {
    number: '01',
    icon: UserRound,
    title: 'Human judgment stays central',
    desc: 'The workspace assembles evidence for review. No synthesized inference is presented without an attending clinician in the loop.',
  },
  {
    number: '02',
    icon: ScanEye,
    title: 'Anatomical context, not a black box',
    desc: 'Grad-CAM overlays show which regions influenced the classifier, giving radiologists spatial context for every MRI reading.',
  },
  {
    number: '03',
    icon: Brain,
    title: 'Complementary evidence streams',
    desc: 'MRI, cognition, speech biomarkers, and clinical risk are weighted deterministically, then surfaced side by side for evaluation.',
  },
]

const FEATURES = [
  { icon: Stethoscope, title: 'Dual-Lens Reporting', desc: 'Move between plain-language family summaries and technical clinician telemetry without recalculating the assessment.' },
  { icon: Brain, title: 'MRI Neuroimaging', desc: 'Structural classification across CN, MCI, and AD with interactive cortical saliency overlays.' },
  { icon: ClipboardList, title: 'Cognitive Battery', desc: 'A structured multi-domain screening battery with granular domain breakdowns and MMSE mapping.' },
  { icon: Mic, title: 'Speech & Acoustics', desc: 'Acoustic and linguistic markers — pausometry, lexical richness, jitter, and shimmer — captured from the same visit.' },
  { icon: Activity, title: 'Risk Profiling', desc: 'Vascular, genetic, metabolic, and lifestyle factors organized into a single reviewable hazard index.' },
  { icon: ScanEye, title: 'Explainable Output', desc: 'Region-level attributions, agreement indexes, and uncertainty estimates attached to every fused assessment.' },
]

const WORKFLOW = [
  { icon: UserPlus, step: '01', title: 'Patient Registration', desc: 'Record demographics and assign a clinical identifier.' },
  { icon: ClipboardList, step: '02', title: 'Clinical Intake', desc: 'Collect cognitive responses, speech audio, and MRI data.' },
  { icon: Cpu, step: '03', title: 'Evidence Fusion', desc: 'Deterministic weighting combines the available modalities.' },
  { icon: FileCheck, step: '04', title: 'Decision Support', desc: 'Review attributions and export a structured dossier.' },
]

const ADMIN_WORKFLOW = [
  { icon: UserCog, step: '01', title: 'Clinician Onboarding', desc: 'Verify credentials and provision role-scoped access.' },
  { icon: Users, step: '02', title: 'Roster Governance', desc: 'Oversee patient registries and clinician assignments.' },
  { icon: ScrollText, step: '03', title: 'Audit Review', desc: 'Inspect access logs and clinical export trails.' },
  { icon: Shield, step: '04', title: 'System Health', desc: 'Track inference availability, latency, and storage.' },
]

const AUDIENCE = [
  { icon: Stethoscope, title: 'Neurologists', desc: 'Cross-check subtle cognitive change.' },
  { icon: ScanLine, title: 'Radiologists', desc: 'Review MRI slices with attribution context.' },
  { icon: FlaskConical, title: 'Researchers', desc: 'Study longitudinal, multimodal trends.' },
  { icon: Building2, title: 'Hospital Admins', desc: 'Govern access and compliance posture.' },
  { icon: Cpu, title: 'Clinical AI Teams', desc: 'Evaluate uncertainty and model behavior.' },
]

const SECURITY = [
  { icon: KeyRound, title: 'Signed sessions', desc: 'HTTP-only, SameSite cookies with HMAC signing.' },
  { icon: DatabaseZap, title: 'Encrypted records', desc: 'Patient identifiers encrypted at rest.' },
  { icon: UserCog, title: 'Role-based access', desc: 'Distinct clinician and administrator scopes.' },
  { icon: ScrollText, title: 'Immutable audits', desc: 'Structured trails for access and exports.' },
]

const STATS = [
  { value: 3, suffix: '', label: 'MRI classes', sub: 'CN · MCI · AD' },
  { value: 4, suffix: '', label: 'Evidence streams', sub: 'MRI · cognition · speech · risk' },
  { value: 15, suffix: '', label: 'Cognitive items', sub: 'Structured screening battery' },
  { value: 11, suffix: '', label: 'Clinical domains', sub: 'Covered risk factors' },
  { value: 100, suffix: '%', label: 'Human review', sub: 'Clinicians decide' },
]

const NAV_LINKS = [
  { href: '#overview', label: 'Overview' },
  { href: '#fusion-architecture', label: 'Framework' },
  { href: '#features', label: 'Capabilities' },
  { href: '#workflow', label: 'Workflow' },
  { href: '#security', label: 'Security' },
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
    header: 'Evidence stream',
    renderCell: (row) => <Text weight="semibold" color="primary">{row.stream}</Text>,
  },
  { key: 'mod', header: 'Inputs & indicators' },
  { key: 'role', header: 'Role in rule-based fusion' },
  {
    key: 'weight',
    header: 'Weight',
    align: 'end',
    renderCell: (row) => <AstryxBadge variant="neutral" label={row.weight} />,
  },
]

/* ─── Page ─────────────────────────────────────────────────────────────── */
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
  const secondaryLabel = user
    ? (isAdmin ? 'Admin Panel' : 'New Assessment')
    : 'Create Account'
  const secondaryPath = user
    ? (isAdmin ? '/admin/panel' : '/analysis')
    : '/login?mode=register'

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <VStack className="min-h-screen overflow-x-hidden bg-background font-sans text-foreground" gap={0}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <VStack
        as="header"
        gap={0}
        className={`sticky top-0 z-50 border-b transition-colors duration-200 ${
          scrolled ? 'border-border bg-background' : 'border-transparent bg-background'
        }`}
      >
        <HStack className="mx-auto h-16 w-full max-w-7xl px-6" gap={4} justify="between" vAlign="center">
          <HStack
            as="button"
            type="button"
            gap={3}
            vAlign="center"
            className="cursor-pointer text-left"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <VStack className="h-9 w-9 items-center justify-center border border-border bg-surface" gap={0}>
              <Brain size={18} className="text-accent" aria-hidden="true" />
            </VStack>
            <VStack gap={0}>
              <Text className="font-editorial text-xl leading-tight tracking-tight text-foreground">NeuroSense AI</Text>
              <Text type="label" className="font-mono uppercase tracking-widest text-accent">
                Clinical decision support
              </Text>
            </VStack>
          </HStack>

          <HStack as="nav" gap={6} vAlign="center" className="hidden lg:flex" aria-label="Primary navigation">
            {NAV_LINKS.map((link) => (
              <AstryxLink
                key={link.href}
                href={link.href}
                type="label"
                color="secondary"
                className="transition-colors duration-200 hover:text-foreground"
              >
                {link.label}
              </AstryxLink>
            ))}
          </HStack>

          <HStack gap={2} vAlign="center">
            <ThemeToggle />
            <Magnetic>
              <AstryxButton
                variant="primary"
                size="sm"
                label={primaryCtaLabel}
                icon={<LogIn size={15} />}
                onClick={() => navigate(primaryCtaPath)}
                className="hidden sm:inline-flex"
              />
            </Magnetic>
            <AstryxButton
              variant="ghost"
              size="sm"
              isIconOnly
              label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              icon={mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
              onClick={() => setMobileNavOpen((open) => !open)}
              className="lg:hidden"
            />
          </HStack>
        </HStack>

        <MotionVStack
          as="nav"
          aria-label="Mobile navigation"
          gap={0}
          initial={false}
          animate={mobileNavOpen ? { opacity: 1, height: 'auto' } : { opacity: 0, height: 0 }}
          transition={{ duration: 0.22, ease: EASE }}
          className="overflow-hidden border-t border-border bg-background lg:hidden"
        >
          <VStack className="mx-auto w-full max-w-7xl px-6 py-5" gap={1}>
            {NAV_LINKS.map((link) => (
              <AstryxLink
                key={link.href}
                href={link.href}
                type="body"
                color="secondary"
                className="py-2"
                onClick={() => setMobileNavOpen(false)}
              >
                {link.label}
              </AstryxLink>
            ))}
            <VStack className="pt-3" gap={2}>
              <AstryxButton
                variant="primary"
                size="md"
                width="100%"
                label={primaryCtaLabel}
                icon={<LogIn size={16} />}
                onClick={() => { setMobileNavOpen(false); navigate(primaryCtaPath) }}
              />
              <AstryxButton
                variant="secondary"
                size="md"
                width="100%"
                label={secondaryLabel}
                onClick={() => { setMobileNavOpen(false); navigate(secondaryPath) }}
              />
            </VStack>
          </VStack>
        </MotionVStack>
      </VStack>

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <VStack as="section" gap={0} className="relative overflow-hidden border-b border-border bg-background">
        <Grid
          columns={{ minWidth: 860, max: 2 }}
          gap={10}
          align="center"
          className="mx-auto w-full max-w-7xl px-6 py-20 lg:py-28"
        >
          <VStack gap={0}>
            <Enter delay={0.05}>
              <HStack gap={3} vAlign="center">
                <AstryxBadge variant="neutral" icon={<ShieldCheck size={13} />} label="Investigational · Research use" />
                <Text type="label" className="font-mono uppercase tracking-widest text-subtle">Est. clinical research workspace</Text>
              </HStack>
            </Enter>

            <Enter delay={0.12} className="mt-7">
              <Heading
                level={1}
                className="font-editorial text-fluid-hero tracking-tight text-foreground"
              >
                NeuroSense AI
              </Heading>
            </Enter>

            <Enter delay={0.18} className="mt-2">
              <Heading
                level={2}
                className="font-editorial text-fluid-display italic text-accent"
              >
                A clearer view of cognitive change.
              </Heading>
            </Enter>

            <Enter delay={0.24} className="mt-6">
              <Text type="large" color="secondary" className="max-w-xl leading-relaxed">
                One considered workspace for MRI evidence, speech and language markers, cognitive screening,
                and clinical risk — assembled for the clinician who makes the final call.
              </Text>
            </Enter>

            <Enter delay={0.3} className="mt-9">
              <HStack gap={3} wrap="wrap">
                <Magnetic>
                  <AstryxButton
                    size="lg"
                    variant="primary"
                    label={primaryCtaLabel}
                    icon={<LogIn size={16} />}
                    onClick={() => navigate(primaryCtaPath)}
                  />
                </Magnetic>
                <AstryxButton
                  size="lg"
                  variant="secondary"
                  label="Read the framework"
                  endContent={<ArrowRight size={15} />}
                  onClick={() => document.getElementById('fusion-architecture')?.scrollIntoView({ behavior: 'smooth' })}
                />
              </HStack>
            </Enter>

            <Enter delay={0.36} className="mt-10">
              <HStack gap={4} vAlign="center">
                <VStack className="h-8 w-px bg-border" gap={0} />
                <Text type="supporting" color="secondary" className="max-w-sm">
                  Decision support only. Outputs are experimental screening indicators, not a diagnosis.
                </Text>
              </HStack>
            </Enter>
          </VStack>

          <CaseSheet />
        </Grid>
      </VStack>

      {/* ── Overview ───────────────────────────────────────────────────── */}
      <VStack as="section" id="overview" gap={0} className="border-b border-border bg-canvas/60 py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={12}>
          <SectionIntro
            eyebrow="Clinical rationale"
            title="Built around the way clinicians actually review evidence"
            description="Early change is rarely visible in one signal. NeuroSense AI keeps each modality legible, attributed, and subordinate to clinical judgment."
          />

          <Grid columns={{ minWidth: 320, max: 3 }} gap={8}>
            {PILLARS.map((pillar, i) => (
              <Reveal key={pillar.number} delay={i * 0.08} gap={4}>
                <VStack className="border-t border-border pt-6" gap={4}>
                  <HStack justify="between" vAlign="start">
                    <VStack className="h-10 w-10 items-center justify-center border border-border bg-surface" gap={0}>
                      <pillar.icon size={19} className="text-accent" aria-hidden="true" />
                    </VStack>
                    <Text type="code" className="text-subtle">{pillar.number}</Text>
                  </HStack>
                  <Heading level={3} className="font-editorial text-xl leading-snug text-foreground">
                    {pillar.title}
                  </Heading>
                  <Text type="body" color="secondary" className="leading-relaxed">{pillar.desc}</Text>
                </VStack>
              </Reveal>
            ))}
          </Grid>
        </VStack>
      </VStack>

      {/* ── Fusion framework ───────────────────────────────────────────── */}
      <VStack as="section" id="fusion-architecture" gap={0} className="border-b border-border bg-background py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={8}>
          <SectionIntro
            eyebrow="Technical framework"
            title="Multimodal fusion, with the reasoning left visible"
            description="A deterministic, rule-based weighting model combines distinct evidence streams into a structured score that can be inspected line by line."
          />

          <Reveal>
            <AstryxBanner
              status="warning"
              title="Investigational screening support"
              description="Reported scores are uncalibrated and intended solely for investigational screening alongside comprehensive clinical evaluation."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <AstryxCard padding={0} elevation="none" className="overflow-hidden border border-border">
              <AstryxTable
                data={FUSION_ROWS}
                columns={FUSION_COLUMNS}
                idKey="stream"
                hasHover
                dividers="rows"
                density="balanced"
              />
            </AstryxCard>
          </Reveal>
        </VStack>
      </VStack>

      {/* ── Capabilities ───────────────────────────────────────────────── */}
      <VStack as="section" id="features" gap={0} className="border-b border-border bg-canvas/40 py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={10}>
          <SectionIntro
            eyebrow="Screening modalities"
            title="A complete evidence dossier, not a single score"
            description="Six purpose-built capabilities gather complementary signals into one reviewable clinical narrative."
          />

          <Grid columns={{ minWidth: 340, max: 2 }} gap={0} columnGap={10}>
            {FEATURES.map((feature, i) => (
              <Reveal key={feature.title} delay={(i % 2) * 0.07} gap={0}>
                <MotionHStack
                  gap={5}
                  vAlign="start"
                  className="group border-t border-border py-6 transition-colors duration-200 hover:border-accent"
                >
                  <Text type="code" className="w-8 shrink-0 text-subtle">0{i + 1}</Text>
                  <VStack className="h-10 w-10 shrink-0 items-center justify-center border border-border bg-surface" gap={0}>
                    <feature.icon size={19} className="text-accent" aria-hidden="true" />
                  </VStack>
                  <VStack gap={2}>
                    <Heading level={3} className="font-editorial text-xl leading-snug text-foreground transition-colors group-hover:text-accent">
                      {feature.title}
                    </Heading>
                    <Text type="body" color="secondary" className="leading-relaxed">{feature.desc}</Text>
                  </VStack>
                </MotionHStack>
              </Reveal>
            ))}
          </Grid>
        </VStack>
      </VStack>

      {/* ── Workflow ───────────────────────────────────────────────────── */}
      <VStack as="section" id="workflow" gap={0} className="border-b border-border bg-background py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={10}>
          <SectionIntro
            eyebrow="Role-based flow"
            title="One visit, from intake to reviewed dossier"
            description="Switch perspectives to see how the workspace connects clinical assessment with institutional oversight."
            align="center"
            className="mb-2"
          />

          <HStack justify="center">
            <AstryxTabList value={workflowTab} onChange={setWorkflowTab} hasDivider>
              <AstryxTab value="clinician" label="For Clinicians" icon={<Stethoscope size={15} />} />
              <AstryxTab value="admin" label="For Hospital Admins" icon={<Shield size={15} />} />
            </AstryxTabList>
          </HStack>

          <Grid columns={{ minWidth: 260, max: 4 }} gap={6}>
            {(workflowTab === 'clinician' ? WORKFLOW : ADMIN_WORKFLOW).map((step, i) => (
              <Reveal key={`${workflowTab}-${step.step}`} delay={i * 0.07} gap={0}>
                <VStack className="h-full border-t-2 border-accent pt-5" gap={4}>
                  <Text type="display-1" className="font-editorial text-4xl leading-none text-accent/70">{step.step}</Text>
                  <VStack className="h-9 w-9 items-center justify-center border border-border bg-surface" gap={0}>
                    <step.icon size={18} className="text-accent" aria-hidden="true" />
                  </VStack>
                  <Heading level={3} className="font-editorial text-lg leading-snug text-foreground">{step.title}</Heading>
                  <Text type="body" color="secondary" className="leading-relaxed">{step.desc}</Text>
                </VStack>
              </Reveal>
            ))}
          </Grid>

          <HStack justify="center">
            <AstryxButton
              variant="secondary"
              size="md"
              label={
                workflowTab === 'clinician'
                  ? (user ? 'Start New Assessment' : 'Sign In as Clinician')
                  : (isAdmin ? 'Open Admin Console' : 'Sign In as Admin')
              }
              endContent={<ArrowRight size={15} />}
              onClick={() => navigate(
                workflowTab === 'clinician'
                  ? (user ? '/analysis' : '/login')
                  : (isAdmin ? '/admin/dashboard' : '/login')
              )}
            />
          </HStack>
        </VStack>
      </VStack>

      {/* ── Numbers ────────────────────────────────────────────────────── */}
      <VStack as="section" gap={0} className="border-b border-border bg-canvas/60 py-20">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={10}>
          <SectionIntro eyebrow="At a glance" title="The shape of the platform" align="center" />
          <Grid columns={{ minWidth: 180, max: 5 }} gap={4}>
            {STATS.map((stat, i) => (
              <Reveal key={stat.label} delay={i * 0.05} gap={2} className="text-center">
                <Heading level={3} className="font-editorial text-4xl tabular-nums text-foreground">
                  <CountUp value={stat.value} suffix={stat.suffix} duration={1.1} />
                </Heading>
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-accent">
                  {stat.label}
                </Text>
                <Text type="supporting" color="secondary">{stat.sub}</Text>
              </Reveal>
            ))}
          </Grid>
        </VStack>
      </VStack>

      {/* ── Ecosystem ──────────────────────────────────────────────────── */}
      <VStack as="section" id="who-uses-it" gap={0} className="border-b border-border bg-background py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={10}>
          <SectionIntro
            eyebrow="User ecosystem"
            title="Designed for every role in the memory clinic"
          />
          <Grid columns={{ minWidth: 220, max: 5 }} gap={5}>
            {AUDIENCE.map((item, i) => (
              <Reveal key={item.title} delay={i * 0.05} gap={0}>
                <VStack className="h-full border-t border-border pt-5" gap={3}>
                  <item.icon size={19} className="text-accent" aria-hidden="true" />
                  <Heading level={4} className="text-sm font-semibold text-foreground">{item.title}</Heading>
                  <Text type="supporting" color="secondary">{item.desc}</Text>
                </VStack>
              </Reveal>
            ))}
          </Grid>
        </VStack>
      </VStack>

      {/* ── Security ───────────────────────────────────────────────────── */}
      <VStack as="section" id="security" gap={0} className="border-b border-border bg-canvas/40 py-24">
        <VStack className="mx-auto w-full max-w-7xl px-6" gap={10}>
          <SectionIntro
            eyebrow="Data protection"
            title="Governance is part of the interface"
            description="Access control, encryption, and auditability are treated as first-class clinical features."
          />
          <Grid columns={{ minWidth: 240, max: 4 }} gap={6}>
            {SECURITY.map((item, i) => (
              <Reveal key={item.title} delay={i * 0.06} gap={3}>
                <HStack gap={3} vAlign="center">
                  <item.icon size={17} className="shrink-0 text-accent" aria-hidden="true" />
                  <Heading level={3} className="text-sm font-semibold text-foreground">{item.title}</Heading>
                </HStack>
                <Divider />
                <Text type="body" color="secondary" className="leading-relaxed">{item.desc}</Text>
              </Reveal>
            ))}
          </Grid>
        </VStack>
      </VStack>

      {/* ── Closing invitation ─────────────────────────────────────────── */}
      <VStack as="section" gap={0} className="bg-background py-24">
        <Reveal className="mx-auto w-full max-w-4xl px-6" gap={0}>
          <VStack className="border border-border bg-primary px-8 py-14 text-center sm:px-14" gap={5}>
            <Gauge size={26} className="mx-auto text-primary-foreground" aria-hidden="true" />
            <Heading level={2} className="font-editorial text-3xl leading-tight text-primary-foreground sm:text-4xl">
              Ready to review an assessment?
            </Heading>
            <Text type="body" className="mx-auto max-w-lg text-primary-foreground/80">
              Open the clinical workspace to assemble multimodal evidence, inspect attributions, and export a structured dossier.
            </Text>
            <HStack justify="center" className="pt-3">
              <AstryxButton
                variant="secondary"
                size="lg"
                label={user ? primaryCtaLabel : 'Access Login Portal'}
                icon={<LogIn size={16} />}
                onClick={() => navigate(primaryCtaPath)}
              />
            </HStack>
          </VStack>
        </Reveal>
      </VStack>

      {/* ── Footer colophon ────────────────────────────────────────────── */}
      <VStack as="footer" gap={0} className="border-t border-border bg-background py-10">
        <HStack
          className="mx-auto w-full max-w-7xl flex-wrap gap-6 px-6"
          gap={6}
          justify="between"
          vAlign="center"
        >
          <VStack gap={1}>
            <Text className="font-editorial text-base text-foreground">NeuroSense AI</Text>
            <Text type="supporting" color="secondary">
              Clinical Decision Support · Investigational — not a medical device
            </Text>
          </VStack>
          <HStack gap={5} wrap="wrap">
            {NAV_LINKS.slice(0, 3).map((link) => (
              <AstryxLink key={link.href} href={link.href} type="supporting" color="secondary">
                {link.label}
              </AstryxLink>
            ))}
          </HStack>
        </HStack>
      </VStack>
    </VStack>
  )
}
