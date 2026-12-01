import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getAnalysisResults, setAnalysisResults } from '../../../context/ResultsStore'
import { motion } from 'framer-motion'
import {
  Search, Download, Plus, Activity, FileText, Brain, HeartPulse,
  Clock, Calendar, User, X, Trash2, Mic, Sparkles
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useNavigate, useLocation } from 'react-router-dom'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { TabList as AstryxTabList, Tab as AstryxTab } from '@astryxdesign/core/TabList'
import { List as AstryxList, ListItem as AstryxListItem } from '@astryxdesign/core/List'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import Button from '../../../shared/components/ui/Button'
import Badge from '../../../shared/components/ui/Badge'
import Modal from '../../../shared/components/ui/Modal'
import { SectionSkeleton } from '../../../shared/components/ui/Skeleton'
import { useReducedMotionPref } from '../../../shared/motion'
import { patientsApi } from '../api/patientsApi'
import { historyApi } from '../../history/api/historyApi'
import LongitudinalTimeline from '../../history/components/LongitudinalTimeline'
import {
  getAnalysisStage,
  getAnalysisConfidence,
  getRiskLevel,
  doctorDisplayName,
} from '../../../shared/utils/clinicalMappers'

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies a short, reduced-motion-aware entrance for above-the-fold chrome. */
const MotionVStack = motion.create(VStack)
const EASE = [0.16, 1, 0.3, 1]

/* Stage labels keep their clinical meaning; colour is expressed only through
   semantic badge variants backed by the app's clinical risk tokens. */
const STAGE_CONFIG = {
  'Cognitively Normal (CN)': { label: 'Typical / Normal Cognition (CN)', variant: 'low' },
  'Non-Demented':       { label: 'Typical / Normal Cognition', variant: 'low' },
  'Non Demented':       { label: 'Typical / Normal Cognition', variant: 'low' },
  'Very Mild Demented': { label: 'Subtle Variations Observed', variant: 'moderate' },
  'Mild Cognitive Impairment (MCI)': { label: 'Mild Cognitive Changes (MCI)', variant: 'moderate' },
  'Mild Demented':      { label: 'Mild Cognitive Changes (MCI)', variant: 'moderate' },
  "Alzheimer's Disease (AD)": { label: "Alzheimer's Disease (AD)", variant: 'high' },
  'Moderate Demented':  { label: 'Notable Cognitive Decline', variant: 'high' },
  'Severe Demented':    { label: 'Significant Impairment', variant: 'critical' },
  'Unassessed':         { label: 'Under Clinical Evaluation', variant: 'neutral' },
  'Unknown':            { label: 'Under Clinical Evaluation', variant: 'neutral' },
}

const STAGE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'normal', label: 'Typical' },
  { id: 'mci', label: 'Mild Changes' },
  { id: 'ad', label: 'Notable' },
  { id: 'unassessed', label: 'Awaiting' },
]

/* Biological sex display helper — 'Other' must not render as 'Female' */
const formatSex = (sex) => (sex === 'M' ? 'Male' : sex === 'F' ? 'Female' : (sex || '—'))

/* Escape a value for use inside a double-quoted CSV cell: embedded quotes are
   doubled, and cells starting with = + - @ get a leading apostrophe so
   spreadsheet applications do not execute them as formulas (CSV injection). */
const escapeCsvCell = (value) => {
  const str = String(value ?? '')
  const escaped = str.replace(/"/g, '""')
  return /^[=+\-@]/.test(str) ? `'${escaped}` : escaped
}

/* Accessible Optimistic Deletion Toast with live countdown & keyboard focus */
function UndoDeleteToast({ toastId, patientName, onUndo, duration = 7 }) {
  const [secondsLeft, setSecondsLeft] = useState(duration)
  const buttonRef = useRef(null)
  const reduced = useReducedMotionPref()

  useEffect(() => {
    // Focus the undo action button so keyboard users can hit Enter or Space immediately
    buttonRef.current?.focus()

    const interval = setInterval(() => {
      setSecondsLeft((s) => (s > 1 ? s - 1 : 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <VStack
      role="status"
      aria-live="polite"
      gap={2}
      className="w-full max-w-sm font-sans"
    >
      <HStack gap={3} vAlign="start">
        <VStack
          gap={0}
          className="mt-0.5 h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-danger/20 bg-danger/10 text-danger"
          aria-hidden="true"
        >
          <Trash2 size={16} />
        </VStack>
        <VStack gap={0.5} className="min-w-0 flex-1">
          <Text type="body" weight="bold" className="text-foreground">
            Patient {patientName} deleted
          </Text>
          <Text type="supporting" color="secondary" className="font-medium">
            Dossier &amp; test history queued for permanent deletion.
          </Text>
        </VStack>
        <button
          ref={buttonRef}
          type="button"
          tabIndex={0}
          onClick={() => {
            toast.dismiss(toastId)
            onUndo()
          }}
          className="flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary transition-colors duration-150 hover:bg-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={`Undo deletion of patient ${patientName}. Automatically deletes in ${secondsLeft} seconds.`}
        >
          <Text type="label" weight="bold">Undo</Text>
          <Text type="label" className="rounded bg-primary/20 px-1.5 py-0.5 font-mono text-primary">{secondsLeft}s</Text>
        </button>
      </HStack>

      {/* Accessible visual countdown indicator */}
      <VStack gap={0} className="h-1 w-full overflow-hidden rounded-full bg-border/50" aria-hidden="true">
        <MotionVStack
          gap={0}
          className="h-full w-full origin-left rounded-full bg-primary"
          initial={false}
          animate={{ scaleX: secondsLeft / duration }}
          transition={{ duration: reduced ? 0 : 1, ease: 'linear' }}
        />
      </VStack>
    </VStack>
  )
}

export default function PatientsPage() {
  const navigate = useNavigate()
  const location = useLocation()

  // Server state lives in TanStack Query; mutations invalidate the cache
  // instead of manually re-fetching both lists.
  const queryClient = useQueryClient()
  // Query errors are NOT swallowed — a failed fetch must show the error
  // banner below, never a silent "empty registry".
  const patientsQuery = useQuery({
    queryKey: ['patients'],
    queryFn: async () => {
      const res = await patientsApi.getAll()
      return { patients: res.patients || [], total: res.total ?? res.patients?.length ?? 0 }
    },
  })
  const analysesQuery = useQuery({
    queryKey: ['analyses'],
    queryFn: async () => {
      const res = await historyApi.getAllAnalyses()
      return { analyses: res.analyses || [], total: res.total ?? res.analyses?.length ?? 0 }
    },
  })
  const patients = useMemo(() => patientsQuery.data?.patients || [], [patientsQuery.data])
  const analyses = useMemo(() => analysesQuery.data?.analyses || [], [analysesQuery.data])
  const loading = patientsQuery.isLoading || analysesQuery.isLoading

  /* Primary State: Selected Patient for Detail View */
  const [selectedPatientId, setSelectedPatientId] = useState(null)
  const [activeTab, setActiveTab]                 = useState('history') // 'history' | 'profile'

  /* Search & Filter State */
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('all') // 'all' | 'normal' | 'mci' | 'ad' | 'unassessed'

  /* Modal State */
  const [addOpen, setAddOpen] = useState(false)
  const [saving, setSaving]   = useState(false)
  const [formErrors, setFormErrors] = useState({})

  /* Deep-link from the Dashboard onboarding card ("Register First Patient"
     navigates here with openAddModal: true). State is cleared after opening
     so a refresh doesn't re-open the modal. */
  useEffect(() => {
    if (location.state?.openAddModal) {
      setAddOpen(true)
      navigate(location.pathname + location.search, { replace: true, state: null })
    }
  }, [location.state, location.pathname, location.search, navigate])
  const [form, setForm]       = useState({
    patient_id: '',
    name: '',
    age: '',
    sex: 'M',
    education_years: '',
    notes: ''
  })

  /* Delete with undo: the record vanishes immediately (optimistic cache
     update), the API call is deferred behind a 7s toast window offering
     Undo, and failures roll the optimistic removal back. Several deletes
     can be pending at once, hence the per-patient map. */
  const pendingDeletesRef = useRef(new Map()) // patient_id -> {patient, snapshots, timer}
  const reduced = useReducedMotionPref()

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        const searchEl = document.getElementById('patient-search-input')
        if (searchEl) searchEl.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const loadData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['patients'] })
    queryClient.invalidateQueries({ queryKey: ['analyses'] })
  }, [queryClient])

  /* Enrich Patients with Latest Diagnostic Stage & Sort Recent Analysis to Top */
  const enrichedPatients = useMemo(() => {
    const list = patients.map((p) => {
      const pAnalyses = analyses
        .filter((a) => a.patient_id === p.patient_id || a.patient_info?.patient_id === p.patient_id)
        .sort((a, b) => new Date(b.created_at || b.timestamp || 0) - new Date(a.created_at || a.timestamp || 0))

      if (!pAnalyses.length) {
        return {
          ...p,
          stage: 'Unassessed',
          risk: 'Unknown',
          conf: 0,
          lastAnalysis: null,
          history: [],
          latestResults: null
        }
      }

      const latest = pAnalyses[0]
      const stage  = getAnalysisStage(latest)
      /* Risk tier comes from the shared stage mapper — an unrecognized or
         unassessed stage maps to 'Unknown', never a fabricated tier. */
      const risk = getRiskLevel(stage)

      return {
        ...p,
        stage,
        risk,
        conf: Math.round(getAnalysisConfidence(latest)),
        lastAnalysis: latest.created_at || latest.timestamp,
        history: pAnalyses,
        latestResults: latest.results || latest
      }
    })

    // Sort by recent analysis date descending (most recent evaluated patient sits on top!)
    return list.sort((a, b) => {
      if (a.lastAnalysis && b.lastAnalysis) {
        return new Date(b.lastAnalysis) - new Date(a.lastAnalysis)
      }
      if (a.lastAnalysis && !b.lastAnalysis) return -1
      if (!a.lastAnalysis && b.lastAnalysis) return 1
      return (a.name || '').localeCompare(b.name || '')
    })
  }, [patients, analyses])

  /* Filtered Patients List */
  const filteredPatients = useMemo(() => {
    let result = enrichedPatients

    if (stageFilter !== 'all') {
      result = result.filter((p) => {
        const s = (p.stage || '').toLowerCase()
        if (stageFilter === 'normal') {
          return s.includes('normal') || s.includes('non') || s === 'cn'
        }
        if (stageFilter === 'mci') {
          return s.includes('mild') || s.includes('mci')
        }
        if (stageFilter === 'ad') {
          return s.includes('alzheimer') || s.includes('moderate') || s.includes('severe') || s === 'ad'
        }
        if (stageFilter === 'unassessed') {
          return !p.lastAnalysis || s === 'unassessed' || s === 'unknown'
        }
        return true
      })
    }

    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter((p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.patient_id && p.patient_id.toLowerCase().includes(q)) ||
        (p.stage && p.stage.toLowerCase().includes(q))
      )
    }

    return result
  }, [enrichedPatients, search, stageFilter])

  /* Auto-select patient with most recent analysis on first load */
  useEffect(() => {
    if (enrichedPatients.length > 0 && !selectedPatientId) {
      const params = new URLSearchParams(location.search)
      const targetId = params.get('patient_id') || enrichedPatients[0].patient_id
      setSelectedPatientId(targetId)
    }
  }, [enrichedPatients, selectedPatientId, location.search])

  /* Currently Selected Patient Object */
  const activePatient = useMemo(() => {
    if (filteredPatients.length === 0) return null
    if (!selectedPatientId) return filteredPatients[0]
    return filteredPatients.find((p) => p.patient_id === selectedPatientId) || filteredPatients[0]
  }, [filteredPatients, selectedPatientId])

  /* Add Patient Handler (real form submit with client-side validation) */
  const handleAddPatient = async (e) => {
    e?.preventDefault?.()
    const newErrors = {}
    if (!form.name.trim()) newErrors.name = 'Full name is required'
    if (!form.patient_id.trim()) {
      newErrors.patient_id = 'Patient ID is required'
    } else if (!/^[A-Za-z0-9\-_]+$/.test(form.patient_id.trim())) {
      newErrors.patient_id = 'Only letters, numbers, hyphens (-) and underscores (_) are allowed'
    }
    if (form.age === '' || form.age === null) {
      newErrors.age = 'Age is required'
    } else {
      const ageNum = Number(form.age)
      if (!Number.isFinite(ageNum) || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
        newErrors.age = 'Age must be a whole number between 1 and 120'
      }
    }
    setFormErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSaving(true)
    try {
      await patientsApi.create({
        ...form,
        age: Number(form.age) || 0,
        education_years: Number(form.education_years) || 0,
      })
      toast.success('Patient registered successfully!')
      setAddOpen(false)
      setSelectedPatientId(form.patient_id)
      setForm({ patient_id: '', name: '', age: '', sex: 'M', education_years: '', notes: '' })
      setFormErrors({})
      loadData()
    } catch (err) {
      toast.error(err.message || 'Failed to register patient')
    } finally {
      setSaving(false)
    }
  }

  /* Restore the pre-deletion cache snapshots and drop the pending delete. */
  const handleUndoDelete = useCallback((pid) => {
    const pending = pendingDeletesRef.current.get(pid)
    if (!pending) return
    clearTimeout(pending.timer)
    pendingDeletesRef.current.delete(pid)
    if (pending.snapshots.prevPatients !== undefined) {
      queryClient.setQueryData(['patients'], pending.snapshots.prevPatients)
    }
    if (pending.snapshots.prevAnalyses !== undefined) {
      queryClient.setQueryData(['analyses'], pending.snapshots.prevAnalyses)
    }
    setSelectedPatientId(pid)
    toast.success(`Deletion cancelled — ${pending.patient.name}'s record restored.`)
  }, [queryClient])

  const handleDeletePatient = useCallback((target) => {
    if (!target || pendingDeletesRef.current.has(target.patient_id)) return
    const pid = target.patient_id

    /* Optimistic removal from both cached lists (the registry and the
       analysis feed), keeping snapshots for rollback. */
    const prevPatients = queryClient.getQueryData(['patients'])
    const prevAnalyses = queryClient.getQueryData(['analyses'])
    queryClient.setQueryData(['patients'], (old) => {
      if (!old) return old
      const list = (old.patients || []).filter((p) => p.patient_id !== pid)
      return { ...old, patients: list, total: Math.max(0, (old.total ?? list.length + 1) - 1) }
    })
    queryClient.setQueryData(['analyses'], (old) => {
      if (!old) return old
      const list = (old.analyses || []).filter(
        (a) => (a.patient_info?.patient_id || a.patient_id) !== pid
      )
      return { ...old, analyses: list }
    })

    const remaining = enrichedPatients.filter((p) => p.patient_id !== pid)
    setSelectedPatientId(remaining[0]?.patient_id || null)

    toast((t) => (
      <UndoDeleteToast
        toastId={t.id}
        patientName={target.name}
        onUndo={() => handleUndoDelete(pid)}
        duration={7}
      />
    ), { duration: 7000 })

    const timer = setTimeout(async () => {
      pendingDeletesRef.current.delete(pid)
      try {
        await patientsApi.delete(pid)
        toast.success('Patient record permanently deleted.')
        // Everywhere = every cached dataset: registry, analysis feed, every
        // patient-history query, and the last-result store if it holds the
        // deleted patient's report.
        queryClient.invalidateQueries({ queryKey: ['patients'] })
        queryClient.invalidateQueries({ queryKey: ['analyses'] })
        queryClient.invalidateQueries({ queryKey: ['patient-history'] })
        const stored = getAnalysisResults()
        if (stored && (stored.patient_info?.patient_id || stored.patient_id) === pid) {
          setAnalysisResults(null)
        }
      } catch (err) {
        /* Never let a failed delete silently swallow the record — roll back. */
        if (prevPatients !== undefined) queryClient.setQueryData(['patients'], prevPatients)
        if (prevAnalyses !== undefined) queryClient.setQueryData(['analyses'], prevAnalyses)
        setSelectedPatientId(pid)
        toast.error(err.message || 'Failed to delete patient record — changes reverted.')
      }
    }, 7100)
    pendingDeletesRef.current.set(pid, { patient: target, snapshots: { prevPatients, prevAnalyses }, timer })
  }, [enrichedPatients, handleUndoDelete, queryClient])

  /* Clear any pending delete timers when leaving the page. */
  useEffect(() => {
    const pending = pendingDeletesRef.current
    return () => pending.forEach((p) => clearTimeout(p.timer))
  }, [])

  /* Download single analysis CSV report */
  const handleDownloadAnalysis = (analysis) => {
    if (!activePatient) return
    const stageInfo = STAGE_CONFIG[analysis.stage] || { label: analysis.stage || 'Unassessed' }
    const res = analysis.results || {}
    const csvContent = [
      'Field,Value',
      `Patient Name,"${escapeCsvCell(activePatient.name)}"`,
      `Patient ID,"${escapeCsvCell(activePatient.patient_id)}"`,
      `Test Date,"${escapeCsvCell(formatDate(analysis.timestamp || analysis.date))}"`,
      `Overall Stage,"${escapeCsvCell(stageInfo.label)}"`,
      `Reported Score (Uncalibrated),${escapeCsvCell(analysis.conf ?? analysis.confidence ?? 'N/A')}`,
      `MRI Classifier Output,"${escapeCsvCell(res.mri?.stage || 'Not available')}"`,
      `Cognitive Screening Composite,${escapeCsvCell(res.cognitive?.composite_score != null ? `${res.cognitive.composite_score}/100` : 'Not available')}`,
      `Speech Transcript,"${escapeCsvCell(res.audio_transcription?.text ? 'Available (not fused)' : 'Not available')}"`,
      `Rule-Based Risk Factor Score,${escapeCsvCell(res.risk_profile?.overall_risk_score != null ? `${res.risk_profile.overall_risk_score}/100` : 'Not available')}`,
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `Neurosense_Report_${activePatient.patient_id}_${(analysis.timestamp || 'test').slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    toast.success('Analysis report downloaded successfully!')
  }

  const setField = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    if (formErrors[key]) setFormErrors((er) => ({ ...er, [key]: undefined }))
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return 'No evaluation yet'
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  const activeStageInfo = STAGE_CONFIG[activePatient?.stage] || STAGE_CONFIG['Unknown']

  return (
    <VStack gap={0} className="mx-auto w-full max-w-7xl pb-10 font-sans">
      {/* ── Top Bar Header ────────────────────────────────────────────────── */}
      <MotionVStack
        as="header"
        gap={0}
        className="border-b border-border pb-6"
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.28, ease: EASE }}
      >
        <HStack gap={4} justify="between" vAlign="center" wrap="wrap">
          <VStack gap={1}>
            <HStack gap={3} vAlign="center" wrap="wrap">
              <Heading level={1} className="font-editorial text-3xl tracking-tight text-foreground">
                Patient Workspace
              </Heading>
              <AstryxBadge variant="neutral" label={`${patientsQuery.data?.total ?? enrichedPatients.length} Active Patients`} />
            </HStack>
            <Text type="supporting" color="secondary">
              All patient records, test history, and health reports in one simple view
            </Text>
          </VStack>

          <HStack gap={2} vAlign="center" wrap="wrap">
            <AstryxButton
              size="sm"
              variant="secondary"
              label="Export All CSV"
              icon={<Download size={14} />}
              onClick={() => patientsApi.exportAll()}
            />
            <AstryxButton
              size="sm"
              variant="primary"
              label="New Patient"
              icon={<Plus size={14} />}
              onClick={() => { setFormErrors({}); setAddOpen(true) }}
            />
          </HStack>
        </HStack>
      </MotionVStack>

      {/* ── Registry / dossier split ─────────────────────────────────────── */}
      <Grid columns={12} gap={6} className="items-start pt-6">
        {/* ── Left: master patient registry ─────────────────────────────── */}
        <VStack gap={3} className="col-span-12 lg:col-span-4">
          <VStack gap={3} padding={4} className="rounded-2xl border border-border bg-card">
            <HStack gap={0} vAlign="center" className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 text-subtle" aria-hidden="true" />
              <input
                id="patient-search-input"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient name or ID..."
                aria-label="Search patient name or ID"
                className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-8 text-xs font-medium text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear patient search"
                  className="absolute right-3 text-subtle transition-colors duration-150 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X size={14} />
                </button>
              )}
            </HStack>

            <HStack gap={1.5} vAlign="center" wrap="wrap" role="group" aria-label="Filter patients by stage">
              {STAGE_FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStageFilter(f.id)}
                  aria-pressed={stageFilter === f.id}
                  className={`min-h-8 shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    stageFilter === f.id
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-surface text-muted hover:text-foreground'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </HStack>
          </VStack>

          {/* Records reflow as a disciplined row list rather than card soup */}
          {patientsQuery.isError ? (
            <AstryxBanner
              status="error"
              title="Could not load the patient registry."
              endContent={
                <AstryxButton
                  size="sm"
                  variant="secondary"
                  label="Retry"
                  onClick={() => patientsQuery.refetch()}
                />
              }
            />
          ) : loading ? (
            <SectionSkeleton rows={5} />
          ) : filteredPatients.length === 0 ? (
            <AstryxCard padding={6} elevation="none" className="border border-border text-center">
              <Text type="supporting" color="secondary" justify="center">No patients match search criteria.</Text>
            </AstryxCard>
          ) : (
            <AstryxList
              density="balanced"
              hasDividers
              aria-label="Patient registry"
              className="max-h-screen overflow-y-auto rounded-2xl border border-border bg-card pr-1"
            >
              {filteredPatients.map((pat) => {
                const isSelected = activePatient?.patient_id === pat.patient_id
                const stageInfo = STAGE_CONFIG[pat.stage] || STAGE_CONFIG['Unknown']
                const isEvaluated = Boolean(pat.lastAnalysis)

                return (
                  <AstryxListItem
                    key={pat.patient_id}
                    itemKey={pat.patient_id}
                    isSelected={isSelected}
                    onClick={() => setSelectedPatientId(pat.patient_id)}
                    startContent={
                      <VStack
                        gap={0}
                        className={`h-9 w-9 items-center justify-center rounded-xl text-xs font-bold ${
                          isSelected ? 'bg-accent text-primary-foreground' : 'border border-accent/20 bg-accent/10 text-accent'
                        }`}
                      >
                        {(pat.name || '?')[0].toUpperCase()}
                      </VStack>
                    }
                    label={
                      <VStack gap={0.5} className="min-w-0">
                        <Text type="body" weight="bold" className="truncate text-foreground">{pat.name}</Text>
                        <Text type="code" color="secondary" className="block truncate">{pat.patient_id}</Text>
                      </VStack>
                    }
                    description={
                      <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                        <Text type="supporting" color="secondary">{pat.age ? `${pat.age}y` : '—'} · {formatSex(pat.sex)}</Text>
                        <Text type="supporting" color={isEvaluated ? 'accent' : 'secondary'} weight="semibold">
                          {formatDate(pat.lastAnalysis)}
                        </Text>
                      </HStack>
                    }
                    endContent={
                      <Badge variant={isEvaluated ? stageInfo.variant : 'neutral'} className="max-w-full shrink-0">
                        {isEvaluated ? stageInfo.label : 'Awaiting Assessment'}
                      </Badge>
                    }
                  />
                )
              })}
            </AstryxList>
          )}
        </VStack>

        {/* ── Right: patient diagnostic dossier & results ──────────────── */}
        <VStack gap={5} className="col-span-12 lg:col-span-8">
          {!activePatient ? (
            <AstryxCard padding={10} elevation="none" className="surface-luminous border border-border bg-card text-center">
              <VStack gap={3} align="center">
                <VStack gap={0} className="h-12 w-12 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent" aria-hidden="true">
                  <FileText size={22} />
                </VStack>
                <Heading level={3} className="font-editorial text-xl text-foreground">Select a patient dossier</Heading>
                <Text type="supporting" color="secondary" justify="center" className="max-w-md">
                  Choose a patient from the registry to review longitudinal assessments, clinical profile, and next actions.
                </Text>
              </VStack>
            </AstryxCard>
          ) : (
            <>
              {/* Active patient clinical banner */}
              <AstryxCard padding={5} elevation="none" className="surface-luminous border border-border bg-card">
                <VStack gap={4}>
                  <HStack gap={4} justify="between" vAlign="start" wrap="wrap">
                    <HStack gap={3} vAlign="center" wrap="wrap">
                      <VStack gap={0} className="h-12 w-12 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground shadow-sm">
                        {(activePatient.name || '?')[0].toUpperCase()}
                      </VStack>
                      <VStack gap={1}>
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Heading level={2} className="font-editorial text-2xl tracking-tight text-foreground">{activePatient.name}</Heading>
                          <Badge variant={activeStageInfo.variant}>{activeStageInfo.label}</Badge>
                        </HStack>
                        <Text type="supporting" color="secondary">
                          Patient ID: <Text type="code" weight="bold" className="text-foreground">{activePatient.patient_id}</Text> · {activePatient.age}y {formatSex(activePatient.sex)} · Education: {activePatient.education_years != null ? `${activePatient.education_years} yrs` : 'not recorded'}
                        </Text>
                      </VStack>
                    </HStack>

                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <AstryxButton size="sm" variant="destructive" label="Delete" icon={<Trash2 size={14} />} onClick={() => handleDeletePatient(activePatient)} />
                      <AstryxButton size="sm" variant="primary" label="New assessment" icon={<Activity size={14} />} onClick={() => navigate('/analysis', { state: { patient_info: activePatient } })} />
                    </HStack>
                  </HStack>

                  <Grid columns={{ minWidth: 180, max: 4 }} gap={3}>
                    <VStack gap={1} className="rounded-xl border border-border bg-surface-secondary/40 p-3">
                      <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Last evaluated</Text>
                      <Text type="body" weight="semibold" color="primary">{activePatient.lastAnalysis ? formatDate(activePatient.lastAnalysis) : 'No evaluations yet'}</Text>
                    </VStack>
                    <VStack gap={1} className="rounded-xl border border-border bg-surface-secondary/40 p-3">
                      <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Reported score</Text>
                      <Text type="body" weight="semibold" color="primary">{activePatient.conf > 0 ? `${activePatient.conf}%` : 'N/A'} <Text as="span" type="supporting" color="secondary">(uncalibrated)</Text></Text>
                    </VStack>
                    <VStack gap={1} className="rounded-xl border border-border bg-surface-secondary/40 p-3">
                      <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Sessions</Text>
                      <Text type="body" weight="semibold" color="primary">{activePatient.history.length} recorded</Text>
                    </VStack>
                    <VStack gap={1} className="rounded-xl border border-border bg-surface-secondary/40 p-3">
                      <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Next action</Text>
                      <HStack gap={1.5} vAlign="center">
                        <Sparkles size={13} className="text-accent" />
                        <Text type="body" weight="semibold" color="primary">{activePatient.history.length ? 'Review latest report' : 'Run first assessment'}</Text>
                      </HStack>
                    </VStack>
                  </Grid>

                  <Divider />

                  {/* Dossier navigation — a quiet tab strip, no spring pill */}
                  <AstryxTabList
                    value={activeTab}
                    onChange={setActiveTab}
                    hasDivider
                    role="tablist"
                    aria-label="Patient dossier sections"
                  >
                    <AstryxTab
                      id="patient-history-tab"
                      value="history"
                      label={`Timeline & reports (${activePatient.history.length})`}
                      icon={<Clock size={14} />}
                      panelId="patient-history-panel"
                    />
                    <AstryxTab
                      id="patient-profile-tab"
                      value="profile"
                      label="Patient profile"
                      icon={<User size={14} />}
                      panelId="patient-profile-panel"
                    />
                  </AstryxTabList>
                </VStack>
              </AstryxCard>

              {/* TAB 1: ALL TEST HISTORY & INDIVIDUAL DOWNLOADABLE REPORTS */}
              <VStack
                id="patient-history-panel"
                role="tabpanel"
                aria-labelledby="patient-history-tab"
                gap={0}
              >
                {activeTab === 'history' && (
                  <VStack gap={4}>
                    <LongitudinalTimeline history={activePatient.history} patientId={activePatient.patient_id} />

                  <VStack gap={3}>
                    <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <FileText size={16} className="text-accent" aria-hidden="true" />
                        <Heading level={3} className="font-editorial text-lg text-foreground">
                          Diagnostic Evaluation Records ({activePatient.history.length})
                        </Heading>
                      </HStack>
                      <Text type="supporting" color="secondary">Sorted by most recent</Text>
                    </HStack>

                    {activePatient.history.length === 0 ? (
                      <VStack gap={3} padding={8} hAlign="center" className="rounded-2xl border border-border bg-card text-center">
                        <Clock size={32} className="text-subtle" aria-hidden="true" />
                        <Text type="body" color="secondary" justify="center">No test evaluations recorded for this patient yet.</Text>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={Activity}
                          onClick={() => navigate('/analysis', { state: { patient_info: activePatient } })}
                        >
                          Perform First Assessment
                        </Button>
                      </VStack>
                    ) : (
                      <AstryxList density="balanced" hasDividers className="overflow-hidden rounded-2xl border border-border bg-card">
                        {activePatient.history.map((item, idx) => {
                          const itemStage = STAGE_CONFIG[item.stage] || { label: item.stage || 'Unassessed', variant: 'neutral' }
                          const res       = item.results || {}
                          /* Use ONLY this item's own results — falling back to the
                             currently selected patient's latest analysis made older
                             cards display values from the newest one. */
                          const itemMri   = res.mri || {}
                          const itemCog   = res.cognitive || {}
                          const itemSp    = res.speech || res.sentiment || {}
                          const itemRisk  = res.risk_profile || {}

                          return (
                            <AstryxListItem
                              key={item.session_id || idx}
                              itemKey={item.session_id || idx}
                              label={
                                <VStack gap={3} className="min-w-0 py-1">
                                  <HStack gap={2} vAlign="center" wrap="wrap">
                                    <HStack gap={1.5} vAlign="center" className="rounded-lg border border-border bg-surface px-2.5 py-1">
                                      <Calendar size={13} className="text-accent" aria-hidden="true" />
                                      <Text type="label" weight="semibold">{formatDate(item.timestamp || item.date)}</Text>
                                    </HStack>
                                    <Badge variant={itemStage.variant}>{itemStage.label}</Badge>
                                    <HStack gap={0} className="rounded-lg border border-accent/20 bg-accent/10 px-2.5 py-1">
                                      <Text type="label" weight="bold" className="font-mono text-accent">
                                        {item.conf ?? item.confidence ?? 'N/A'} Reported Score
                                      </Text>
                                    </HStack>
                                  </HStack>

                                  <Grid columns={{ minWidth: 150, max: 4 }} gap={2}>
                                    <VStack gap={1} padding={3} className="rounded-xl border border-accent/20 bg-accent/10">
                                      <HStack gap={1.5} vAlign="center" className="text-accent">
                                        <Brain size={13} aria-hidden="true" />
                                        <Text type="label" weight="bold">Brain Scan (MRI)</Text>
                                      </HStack>
                                      <Text type="body" weight="bold" className="text-foreground">
                                        {itemMri.stage || item.mri_stage || 'Not available'}
                                      </Text>
                                    </VStack>

                                    <VStack gap={1} padding={3} className="rounded-xl border border-warning/20 bg-warning/10">
                                      <HStack gap={1.5} vAlign="center" className="text-warning">
                                        <FileText size={13} aria-hidden="true" />
                                        <Text type="label" weight="bold">Memory Test</Text>
                                      </HStack>
                                      <Text type="body" weight="bold" className="text-foreground">
                                        {(itemCog.composite_score ?? item.cognitive_score) != null ? `${itemCog.composite_score ?? item.cognitive_score}/100` : 'Not available'}
                                      </Text>
                                    </VStack>

                                    <VStack gap={1} padding={3} className="rounded-xl border border-info/20 bg-info/10">
                                      <HStack gap={1.5} vAlign="center" className="text-info">
                                        <Mic size={13} aria-hidden="true" />
                                        <Text type="label" weight="bold">Speech Check</Text>
                                      </HStack>
                                      <Text type="body" weight="bold" className="text-foreground">
                                        {itemSp.pause_frequency || itemSp.pitch_variation || (res.audio_transcription?.text ? 'Transcript available (not fused)' : (item.sentiment_risk != null ? 'Assessed' : 'Not available'))}
                                      </Text>
                                    </VStack>

                                    <VStack
                                      gap={1}
                                      padding={3}
                                      className={`rounded-xl border ${
                                        itemRisk.risk_category === 'High Risk'
                                          ? 'border-danger/20 bg-danger/10'
                                          : 'border-success/20 bg-success/10'
                                      }`}
                                    >
                                      <HStack gap={1.5} vAlign="center" className={itemRisk.risk_category === 'High Risk' ? 'text-danger' : 'text-muted'}>
                                        <HeartPulse size={13} aria-hidden="true" />
                                        <Text type="label" weight="bold">Health Factors</Text>
                                      </HStack>
                                      <Text type="body" weight="bold" className="text-foreground">
                                        {itemRisk.risk_category || ((itemRisk.overall_risk_score ?? item.risk_score) != null ? `${Math.round(itemRisk.overall_risk_score ?? item.risk_score)}/100 (rule-based)` : 'Not assessed')}
                                      </Text>
                                    </VStack>
                                  </Grid>

                                  <Text type="supporting" color="secondary" className="rounded-xl border border-border bg-surface p-2.5">
                                    Backend stage label <Text weight="bold" className="text-foreground">{itemStage.label}</Text>; reported score {item.conf ?? item.confidence ?? 'N/A'} (uncalibrated). This is not a diagnosis.
                                  </Text>
                                </VStack>
                              }
                              endContent={
                                <Button
                                  size="sm"
                                  variant="outline"
                                  icon={Download}
                                  onClick={() => handleDownloadAnalysis(item)}
                                  className="min-h-9 text-xs font-bold"
                                >
                                  Download Report (CSV)
                                </Button>
                              }
                            />
                          )
                        })}
                      </AstryxList>
                    )}
                    </VStack>
                  </VStack>
                )}
              </VStack>

              {/* TAB 2: PATIENT DETAILS & CLINICAL PROFILE */}
              <VStack
                id="patient-profile-panel"
                role="tabpanel"
                aria-labelledby="patient-profile-tab"
                gap={0}
              >
                {activeTab === 'profile' && (
                  <AstryxCard padding={5} elevation="none" className="border border-border">
                  <VStack gap={5}>
                    <HStack gap={3} justify="between" vAlign="start" wrap="wrap">
                      <VStack gap={0.5}>
                        <Heading level={3} className="font-editorial text-xl text-foreground">
                          Patient Demographic Details
                        </Heading>
                        <Text type="supporting" color="secondary">
                          Primary medical file information and background notes.
                        </Text>
                      </VStack>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={Download}
                        onClick={() => patientsApi.export(activePatient.patient_id)}
                        className="min-h-9 text-xs font-bold"
                      >
                        Export Patient File
                      </Button>
                    </HStack>

                    <Divider />

                    <AstryxList density="balanced" hasDividers edge="flush">
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Patient Identifier</Text>}
                        endContent={<Text type="body" className="font-mono text-foreground">{activePatient.patient_id}</Text>}
                      />
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Full Legal Name</Text>}
                        endContent={<Text type="body" weight="bold" className="text-foreground">{activePatient.name}</Text>}
                      />
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Age &amp; Biological Sex</Text>}
                        endContent={<Text type="body" className="text-foreground">{activePatient.age} years · {formatSex(activePatient.sex)}</Text>}
                      />
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Education Level</Text>}
                        endContent={<Text type="body" className="text-foreground">{activePatient.education_years != null ? `${activePatient.education_years} years of formal education` : 'Not recorded'}</Text>}
                      />
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Attending Physician</Text>}
                        endContent={<Text type="body" className="text-foreground">{doctorDisplayName(activePatient.doctor_username)}</Text>}
                      />
                      <AstryxListItem
                        label={<Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">Total Evaluated Sessions</Text>}
                        endContent={<Text type="body" className="text-foreground">{activePatient.history.length} completed diagnostic assessment(s)</Text>}
                      />
                    </AstryxList>

                    <VStack gap={1.5} padding={4} className="rounded-xl border border-border bg-surface">
                      <Text type="label" weight="bold" className="uppercase tracking-wider text-subtle">
                        Clinical Intake &amp; Referral Notes
                      </Text>
                      <Text type="body" color="secondary" className="leading-relaxed">
                        {activePatient.notes || 'No intake or referral notes recorded for this patient.'}
                      </Text>
                    </VStack>
                    </VStack>
                  </AstryxCard>
                )}
              </VStack>
            </>
          )}
        </VStack>
      </Grid>

      {/* ── New Patient Modal (real form with client-side validation) ───── */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Register New Patient File" maxWidth={500}>
        <VStack as="form" onSubmit={handleAddPatient} noValidate gap={4} className="font-sans">
          {Object.keys(formErrors).length > 0 && (
            <VStack
              role="alert"
              aria-live="assertive"
              gap={1}
              padding={3}
              className="rounded-xl border border-danger/25 bg-danger/10 text-danger"
            >
              <Text type="body" weight="bold">Please complete the required intake fields:</Text>
              <ul className="list-disc space-y-0.5 pl-4 text-xs font-medium">
                {Object.entries(formErrors).map(([key, msg]) => (
                  <li key={key}>
                    <a href={`#patient-${key.replace('_', '-')}`} className="underline hover:opacity-80">
                      {msg}
                    </a>
                  </li>
                ))}
              </ul>
            </VStack>
          )}

          <Grid columns={2} gap={3}>
            <VStack gap={1}>
              <Text as="label" htmlFor="patient-id" type="label" weight="semibold" className="cursor-pointer uppercase tracking-wider text-foreground">
                Patient ID <Text className="text-danger">*</Text>
              </Text>
              <input
                id="patient-id"
                type="text"
                value={form.patient_id}
                onChange={setField('patient_id')}
                placeholder="P-XXXX"
                aria-invalid={Boolean(formErrors.patient_id)}
                className={`w-full rounded-lg border bg-background px-3 py-2 text-xs text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                  formErrors.patient_id ? 'border-danger/60 bg-danger/5' : 'border-border'
                }`}
              />
              {formErrors.patient_id && <Text type="supporting" className="text-danger">{formErrors.patient_id}</Text>}
            </VStack>

            <VStack gap={1}>
              <Text as="label" htmlFor="patient-name" type="label" weight="semibold" className="cursor-pointer uppercase tracking-wider text-foreground">
                Full Name <Text className="text-danger">*</Text>
              </Text>
              <input
                id="patient-name"
                type="text"
                value={form.name}
                onChange={setField('name')}
                placeholder="Jane Smith"
                aria-invalid={Boolean(formErrors.name)}
                className={`w-full rounded-lg border bg-background px-3 py-2 text-xs text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                  formErrors.name ? 'border-danger/60 bg-danger/5' : 'border-border'
                }`}
              />
              {formErrors.name && <Text type="supporting" className="text-danger">{formErrors.name}</Text>}
            </VStack>

            <VStack gap={1}>
              <Text as="label" htmlFor="patient-age" type="label" weight="semibold" className="cursor-pointer uppercase tracking-wider text-foreground">
                Age <Text className="text-danger">*</Text>
              </Text>
              <input
                id="patient-age"
                type="number"
                value={form.age}
                onChange={setField('age')}
                placeholder="68"
                min="1"
                max="120"
                aria-invalid={Boolean(formErrors.age)}
                className={`w-full rounded-lg border bg-background px-3 py-2 text-xs text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                  formErrors.age ? 'border-danger/60 bg-danger/5' : 'border-border'
                }`}
              />
              {formErrors.age && <Text type="supporting" className="text-danger">{formErrors.age}</Text>}
            </VStack>

            <VStack gap={1}>
              <Text as="label" htmlFor="patient-education" type="label" weight="semibold" className="cursor-pointer uppercase tracking-wider text-foreground">
                Education (Years)
              </Text>
              <input
                id="patient-education"
                type="number"
                value={form.education_years}
                onChange={setField('education_years')}
                placeholder="16"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </VStack>
          </Grid>

          <VStack gap={1.5}>
            <Text type="label" weight="semibold" className="uppercase tracking-wider text-foreground">Biological Sex</Text>
            <HStack gap={2} role="group" aria-label="Biological sex selection">
              {['M', 'F', 'Other'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, sex: s }))}
                  aria-pressed={form.sex === s}
                  className={`min-h-9 flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    form.sex === s
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted hover:text-foreground'
                  }`}
                >
                  {s === 'M' ? 'Male' : s === 'F' ? 'Female' : 'Other'}
                </button>
              ))}
            </HStack>
          </VStack>

          <VStack gap={1}>
            <Text as="label" htmlFor="patient-notes" type="label" weight="semibold" className="cursor-pointer uppercase tracking-wider text-foreground">
              Clinical Intake Notes
            </Text>
            <textarea
              id="patient-notes"
              value={form.notes}
              onChange={setField('notes')}
              rows={3}
              placeholder="Primary clinical observations, comorbidities, or referral notes..."
              className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </VStack>

          <HStack gap={2} className="pt-2">
            <VStack gap={0} className="flex-1">
              <AstryxButton
                variant="secondary"
                width="100%"
                label="Cancel"
                onClick={() => setAddOpen(false)}
              />
            </VStack>
            <VStack gap={0} className="flex-1">
              <AstryxButton
                variant="primary"
                type="submit"
                width="100%"
                isLoading={saving}
                label="Register Patient"
              />
            </VStack>
          </HStack>
        </VStack>
      </Modal>

      {/* Deletion is now a Gmail-style optimistic delete with a 7s undo toast
          (see handleDeletePatient) instead of a blocking confirm modal. */}
    </VStack>
  )
}
