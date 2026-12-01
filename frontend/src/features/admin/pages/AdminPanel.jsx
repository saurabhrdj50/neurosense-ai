import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { UserCog, Users, Trash2, Shield, AlertTriangle, FileText, Activity, Eye, Download, LayoutGrid, List, Clock, ChevronDown, X, CheckSquare, Filter } from 'lucide-react'
import { useNavigate, useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Drawer } from '@astryxdesign/core/Drawer'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import Tabs from '../../../shared/components/ui/Tabs'
import DataTable from '../../../shared/components/ui/DataTable'
import { SectionSkeleton } from '../../../shared/components/ui/Skeleton'
import { adminApi } from '../api/adminApi'
import ConfirmModal from '../../../shared/components/ui/ConfirmModal'
import { doctorDisplayName } from '../../../shared/utils/clinicalMappers'
import { patientsApi } from '../../patients/api/patientsApi'
import API_URL from '../../../config/api'
import { DATA_CHANGED_EVENT } from '../../../shared/utils/dataSync'
import { useReducedMotionPref } from '../../../shared/motion'

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies a short, reduced-motion-aware entrance for above-the-fold chrome. */
const MotionVStack = motion.create(VStack)
const EASE = [0.16, 1, 0.3, 1]

function Enter({ children, delay = 0, className = '', y = 8 }) {
  const reduced = useReducedMotionPref()
  return (
    <MotionVStack
      gap={0}
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.28, delay: reduced ? 0 : delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  )
}

export default function AdminPanel() {
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading]       = useState(true)
  const [doctors, setDoctors]       = useState([])
  const [patients, setPatients]     = useState([])
  const [analyses, setAnalyses]     = useState([])
  const [auditLogs, setAuditLogs]   = useState([])
  // Row totals from the paginated endpoints — tab counts stay truthful even
  // when the walked pages were capped before the end of the table.
  const [activeTab, setActiveTab]   = useState('doctors')
  const [selectedDoctorId, setSelectedDoctorId] = useState(null)
  const [selectedDoctorName, setSelectedDoctorName] = useState('')
  const [viewMode, setViewMode] = useState('grid')
  const [gridDownloadOpen, setGridDownloadOpen] = useState(false)
  const gridDownloadRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(event) {
      if (gridDownloadRef.current && !gridDownloadRef.current.contains(event.target)) {
        setGridDownloadOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get('tab')
    if (['doctors', 'patients', 'analyses', 'audit'].includes(requestedTab)) {
      setActiveTab(requestedTab)
    }
    if (location.state?.doctorFilter) {
      const docId = Number(location.state.doctorFilter)
      setSelectedDoctorId(docId)
      const cachedDoc = doctors.find(d => d.id === docId)
      if (cachedDoc) {
        setSelectedDoctorName(cachedDoc.full_name || cachedDoc.username)
      } else {
        setSelectedDoctorName(`Clinician #${docId}`)
      }
      setActiveTab('patients')
    }
  }, [location.state, location.search, doctors])



  const loadData = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const [doctorsData, patientsData, analysesData, auditData, healthData] = await Promise.all([
        adminApi.getDoctors(),
        adminApi.getPatients(),
        adminApi.getSessions().catch(() => ({ sessions: [], total: 0 })),
        adminApi.getAuditLog({ maxRows: 2000 }).catch(() => ({ audit_logs: [], total: 0 })),
        adminApi.getHealth().catch(() => null),
      ])
      setDoctors(doctorsData.doctors || [])
      setPatients(patientsData.patients || [])
      setAnalyses(analysesData.sessions || [])
      setAuditLogs(auditData.audit_logs || [])
      setHealth(healthData)
      setTotals({
        patients: patientsData.total ?? patientsData.patients?.length ?? 0,
        analyses: analysesData.total ?? analysesData.sessions?.length ?? 0,
        audit: auditData.total ?? auditData.audit_logs?.length ?? 0,
      })
    } catch (err) {
      setFetchError('Failed to load admin panel data.')
      toast.error('Failed to load admin data')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  useEffect(() => {
    window.addEventListener(DATA_CHANGED_EVENT, loadData)
    return () => window.removeEventListener(DATA_CHANGED_EVENT, loadData)
  }, [loadData])

  useEffect(() => {
    setSelectedRows(prev => ({
      patients: prev.patients.filter(id => filteredPatients.some(p => p.patient_id === id)),
      analyses: prev.analyses.filter(id => analyses.some(a => (a.id || a.session_id) === id)),
    }))
  }, [filteredPatients, analyses])

  // Single state-driven confirmation flow for every destructive action —
  // requestDelete() opens the shared ConfirmModal, which runs the delete and
  // keeps itself open (with the error shown) if the request fails.
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [selectedRows, setSelectedRows] = useState({ patients: [], analyses: [] })
  const [bulkDelete, setBulkDelete] = useState(null)
  const [detail, setDetail] = useState(null)
  const [fetchError, setFetchError] = useState(null)
  const [health, setHealth] = useState(null)
  const [totals, setTotals] = useState({ patients: null, analyses: null, audit: null })
  const [auditAction, setAuditAction] = useState('all')
  const [auditResource, setAuditResource] = useState('all')

  const requestDelete = useCallback((kind, id, label) => {
    setConfirmRequest({ kind, id, label })
  }, [])

  const runConfirmedDelete = useCallback(async ({ kind, id }) => {
    const api = kind === 'doctor' ? adminApi.deleteDoctor
      : kind === 'session' ? adminApi.deleteSession
      : adminApi.deletePatient
    await api(id)
    toast.success(kind === 'doctor' ? 'Doctor deleted' : kind === 'session' ? 'Session deleted' : 'Patient deleted')
    loadData()
  }, [loadData])

  const runBulkDelete = useCallback(async (req) => {
    const ids = req?.ids || []
    const api = req.kind === 'patients' ? adminApi.deletePatient : adminApi.deleteSession
    const results = await Promise.allSettled(ids.map(id => api(id)))
    const failed = results.filter(r => r.status === 'rejected').length
    const succeeded = results.length - failed
    if (succeeded) toast.success(`${succeeded} ${req.kind === 'patients' ? 'patient' : 'session'} record${succeeded === 1 ? '' : 's'} deleted`)
    if (failed) throw new Error(`${failed} deletion${failed === 1 ? '' : 's'} failed`)
    setSelectedRows(prev => ({ ...prev, [req.kind]: [] }))
    loadData()
  }, [loadData])

  const filteredPatients = useMemo(() => {
    if (!selectedDoctorId) return patients
    return patients.filter(p => p.created_by === selectedDoctorId)
  }, [patients, selectedDoctorId])

  const patientExtraExportOptions = useMemo(() => (
    <HStack
      as="button"
      type="button"
      gap={2.5}
      onClick={() => window.open(`${API_URL}/api/patients/export/reports`, '_blank')}
      className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <FileText size={14} className="shrink-0 text-accent" aria-hidden="true" />
      <Text type="supporting" weight="semibold">Download All Reports (.zip)</Text>
    </HStack>
  ), [])

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const actionOk = auditAction === 'all' || String(log.action || '') === auditAction
      const resourceOk = auditResource === 'all' || String(log.resource_type || '') === auditResource
      return actionOk && resourceOk
    })
  }, [auditLogs, auditAction, auditResource])

  const auditActionOptions = useMemo(() => ['all', ...Array.from(new Set(auditLogs.map(l => String(l.action || '')).filter(Boolean)))], [auditLogs])
  const auditResourceOptions = useMemo(() => ['all', ...Array.from(new Set(auditLogs.map(l => String(l.resource_type || '')).filter(Boolean)))], [auditLogs])

  const TABS = [
    { id: 'doctors',   label: `Doctors (${doctors.length})`,   icon: UserCog },
    { id: 'patients',  label: `Patients (${totals.patients ?? filteredPatients.length})`, icon: Users },
    { id: 'analyses',  label: `Analyses (${totals.analyses ?? analyses.length})`, icon: FileText },
    { id: 'audit',     label: `Audit Trail (${totals.audit ?? auditLogs.length})`, icon: Shield },
  ]

  const doctorColumns = useMemo(() => [
    {
      id: 'id',
      label: 'ID',
      accessor: 'id',
      sortable: true,
      width: 100,
      render: (val) => <Text type="code" className="text-xs text-subtle">{val}</Text>
    },
    {
      id: 'avatar',
      label: 'Avatar',
      sortable: false,
      width: 60,
      render: (_, row) => (
        <VStack
          gap={0}
          className="h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-surface text-xs font-semibold text-muted"
          aria-hidden="true"
        >
          <Text type="label" weight="bold">{(row.full_name || row.username || '?')[0].toUpperCase()}</Text>
        </VStack>
      )
    },
    {
      id: 'full_name',
      label: 'Full Name',
      accessor: 'full_name',
      sortable: true,
      width: 180,
      render: (val, row) => (
        <Text type="body" weight="semibold" className="text-xs text-foreground">
          {val || row.username}
        </Text>
      )
    },
    {
      id: 'email',
      label: 'Email Address',
      accessor: 'email',
      sortable: true,
      width: 220
    },
    {
      id: 'role',
      label: 'Access Role',
      accessor: 'role',
      sortable: true,
      width: 120,
      render: (val) => {
        const role = String(val || 'clinician').toLowerCase()
        return <AstryxBadge variant={role === 'doctor' ? 'info' : 'neutral'} label={role === 'doctor' ? 'Doctor' : 'Clinician'} />
      }
    },
    {
      id: 'patient_count',
      label: 'Managed Patients',
      accessor: 'patient_count',
      sortable: true,
      width: 140,
      render: (val) => (
        <Text type="label" weight="semibold" className="text-xs text-muted">
          {val ?? 0} patients
        </Text>
      )
    },
    {
      id: 'actions',
      label: 'Actions',
      sortable: false,
      width: 110,
      render: (_, row) => (
        <HStack gap={1.5} vAlign="center" onClick={e => e.stopPropagation()}>
          <AstryxButton
            variant="secondary"
            size="sm"
            isIconOnly
            label={`View patients managed by ${row.full_name || row.username}`}
            tooltip="View patients managed by this doctor"
            icon={<Users size={13} />}
            onClick={() => {
              setSelectedDoctorId(row.id)
              setSelectedDoctorName(row.full_name || row.username)
              setActiveTab('patients')
            }}
          />
          <AstryxButton
            variant="destructive"
            size="sm"
            isIconOnly
            label={`Delete doctor ${row.full_name || row.username}`}
            icon={<Trash2 size={13} />}
            onClick={() => requestDelete('doctor', row.id, row.full_name || row.username)}
          />
        </HStack>
      )
    }
  ], [requestDelete, setSelectedDoctorId, setSelectedDoctorName, setActiveTab])

  const patientColumns = useMemo(() => [
    {
      id: 'patient_id',
      label: 'Patient ID',
      accessor: 'patient_id',
      sortable: true,
      width: 120,
      render: (val) => <Text type="code" weight="semibold" className="text-xs text-primary">{val}</Text>
    },
    {
      id: 'name',
      label: 'Name',
      accessor: 'name',
      sortable: true,
      width: 180,
      render: (val) => (
        <HStack gap={2} vAlign="center">
          <VStack
            gap={0}
            className="h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-surface text-xs font-bold text-muted"
            aria-hidden="true"
          >
            <Text type="label" weight="bold">{(val || '?')[0].toUpperCase()}</Text>
          </VStack>
          <Text type="body" weight="semibold" className="text-xs text-foreground">{val}</Text>
        </HStack>
      )
    },
    {
      id: 'age',
      label: 'Age',
      accessor: 'age',
      sortable: true,
      width: 80,
      render: (val) => val ? `${val} yrs` : '—'
    },
    {
      id: 'sex',
      label: 'Sex',
      accessor: 'sex',
      sortable: true,
      width: 80,
      render: (val) => val || '—'
    },
    {
      id: 'doctor',
      label: 'Doctor',
      accessor: 'doctor_username',
      sortable: true,
      width: 140,
      render: (val, row) => (
        <Text type="supporting" className="text-xs text-muted">
          {val ? doctorDisplayName(val) : row.created_by ? `ID ${row.created_by}` : '—'}
        </Text>
      )
    },
    {
      id: 'updated_at',
      label: 'Last Updated',
      accessor: 'updated_at',
      sortable: true,
      width: 130,
      render: (val, row) => {
        const d = val || row.created_at
        return d ? (
          <HStack gap={1} vAlign="center">
            <Clock size={10} className="shrink-0 text-subtle" aria-hidden="true" />
            <Text type="supporting" className="text-xs text-subtle">{new Date(d).toLocaleDateString()}</Text>
          </HStack>
        ) : '—'
      }
    },
    {
      id: 'actions',
      label: 'Actions',
      sortable: false,
      width: 120,
      render: (_, row) => (
        <HStack gap={1.5} vAlign="center" onClick={e => e.stopPropagation()}>
          <AstryxButton
            variant="ghost"
            size="sm"
            isIconOnly
            label={`View history for patient ${row.name}`}
            tooltip="View Patient History"
            icon={<Eye size={13} />}
            onClick={() => navigate(`/history/${row.patient_id}`)}
          />
          <AstryxButton
            variant="ghost"
            size="sm"
            isIconOnly
            label={`Export CSV for patient ${row.name}`}
            tooltip="Export CSV"
            icon={<Download size={13} />}
            onClick={() => patientsApi.export(row.patient_id)}
          />
          <AstryxButton
            variant="destructive"
            size="sm"
            isIconOnly
            label={`Delete patient ${row.name}`}
            icon={<Trash2 size={13} />}
            onClick={() => requestDelete('patient', row.patient_id, row.name)}
          />
        </HStack>
      )
    }
  ], [requestDelete, navigate])

  const analysisColumns = useMemo(() => [
    {
      id: 'session_id',
      label: 'Session ID',
      sortable: true,
      width: 80,
      render: (_, row) => <Text type="code" className="text-xs text-subtle">#{row.id || row.session_id}</Text>
    },
    {
      id: 'patient_name',
      label: 'Patient',
      sortable: true,
      width: 160,
      render: (_, row) => (
        <Text type="body" weight="semibold" className="text-xs text-foreground">
          {row.patient_name || row.patient_info?.name || 'Unknown'}
        </Text>
      )
    },
    {
      id: 'patient_id',
      label: 'Patient ID',
      sortable: true,
      width: 110,
      render: (_, row) => {
        const pid = row.patient_id || row.patient_info?.patient_id || 'N/A'
        return <Text type="code" weight="semibold" className="text-xs text-primary">{pid}</Text>
      }
    },
    {
      id: 'stage',
      label: 'Stage',
      sortable: true,
      width: 130,
      render: (_, row) => {
        const stage = row.stage || row.final_stage || row.mri_stage || 'Unknown'
        let variant = 'neutral'
        if (stage === 'Normal' || stage.toLowerCase().includes('non')) variant = 'success'
        else if (stage === 'Mild' && !stage.toLowerCase().includes('moderate')) variant = 'warning'
        else if (stage.toLowerCase().includes('moderate') || stage.toLowerCase().includes('severe')) variant = 'error'
        return <AstryxBadge variant={variant} label={stage} />
      }
    },
    {
      id: 'confidence',
      label: 'Confidence',
      sortable: true,
      width: 110,
      render: (_, row) => {
        const conf = Number(row.confidence || row.final_confidence || row.mri_confidence || 0)
        return <Text type="label" weight="semibold" className="text-xs text-muted">{conf.toFixed(1)}%</Text>
      }
    },
    {
      id: 'created_at',
      label: 'Date',
      accessor: 'created_at',
      sortable: true,
      width: 110,
      render: (val, row) => {
        const d = val || row.timestamp
        return d ? (
          <HStack gap={1} vAlign="center">
            <Clock size={10} className="shrink-0 text-subtle" aria-hidden="true" />
            <Text type="supporting" className="text-xs text-subtle">{new Date(d).toLocaleDateString()}</Text>
          </HStack>
        ) : '—'
      }
    },
    {
      id: 'actions',
      label: 'Actions',
      sortable: false,
      width: 90,
      render: (_, row) => (
        <HStack gap={1.5} vAlign="center" onClick={e => e.stopPropagation()}>
          <AstryxButton
            variant="ghost"
            size="sm"
            isIconOnly
            label={`View history for session #${row.id || row.session_id}`}
            tooltip="View Patient History"
            icon={<Eye size={13} />}
            onClick={() => navigate(`/history/${row.patient_id || row.patient_info?.patient_id}`)}
          />
          <AstryxButton
            variant="destructive"
            size="sm"
            isIconOnly
            label={`Delete session #${row.id || row.session_id}`}
            tooltip="Delete Session"
            icon={<Trash2 size={13} />}
            onClick={() => requestDelete('session', row.id || row.session_id, row.patient_name || row.patient_id)}
          />
        </HStack>
      )
    }
  ], [requestDelete, navigate])

  const auditColumns = useMemo(() => [
    {
      id: 'timestamp',
      label: 'Timestamp',
      accessor: 'created_at',
      sortable: true,
      width: 170,
      render: (val) => val ? (
        <HStack gap={1} vAlign="center">
          <Clock size={10} className="shrink-0 text-subtle" aria-hidden="true" />
          <Text type="code" className="text-xs text-subtle">{new Date(val).toLocaleString()}</Text>
        </HStack>
      ) : '—'
    },
    {
      id: 'actor',
      label: 'Admin Actor',
      sortable: false,
      width: 160,
      render: (_, row) => (
        <Text type="body" weight="semibold" className="text-xs text-foreground">
          {row.actor_name || row.actor_username || `ID ${row.actor_id}` || 'System'}
        </Text>
      )
    },
    {
      id: 'action',
      label: 'Action',
      accessor: 'action',
      sortable: true,
      width: 150,
      render: (val) => (
        <Text type="label" weight="semibold" className="font-mono text-xs text-danger">{String(val || '').replace(/_/g, ' ')}</Text>
      )
    },
    {
      id: 'resource',
      label: 'Target Resource',
      sortable: false,
      width: 220,
      render: (_, row) => (
        <VStack gap={0.5}>
          <Text type="body" weight="semibold" className="text-xs text-foreground">{row.resource_type || '—'}</Text>
          <Text type="label" className="font-mono text-subtle">ID: {row.resource_id || '—'}</Text>
        </VStack>
      )
    }
  ], [])

  if (loading) {
    return (
      <VStack className="mx-auto w-full max-w-6xl" gap={0}>
        <SectionSkeleton rows={4} />
      </VStack>
    )
  }

  return (
    <VStack gap={5} className="mx-auto w-full max-w-6xl font-sans">
      {/* Governance banner */}
      <Enter delay={0.02}>
        <AstryxCard padding={5} elevation="none" className="border border-border bg-card">
          <VStack gap={0}>
            <VStack gap={0} className="h-px w-full bg-accent" aria-hidden="true" />
            <HStack gap={4} justify="between" vAlign="center" wrap="wrap" className="pt-5">
              <HStack gap={3.5} vAlign="center">
                <VStack
                  gap={0}
                  className="h-10 w-10 shrink-0 items-center justify-center border border-accent/25 bg-accent/10 text-accent"
                  aria-hidden="true"
                >
                  <Shield size={20} />
                </VStack>
                <VStack gap={0.5} className="min-w-0">
                  <Heading level={1} className="font-editorial text-xl tracking-tight text-foreground sm:text-2xl">
                    Admin Panel &amp; Access Governance
                  </Heading>
                  <Text type="supporting" color="secondary" className="font-medium">
                    Manage clinician accounts, patient rosters &amp; audit logs
                  </Text>
                </VStack>
              </HStack>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <AstryxButton
                  variant="secondary"
                  size="sm"
                  label="System Overview"
                  icon={<Activity size={14} />}
                  onClick={() => navigate('/admin/dashboard')}
                />
                <AstryxButton
                  variant="primary"
                  size="sm"
                  label="People & Access"
                  icon={<Users size={14} />}
                  onClick={() => setActiveTab('doctors')}
                />
              </HStack>
            </HStack>
          </VStack>
        </AstryxCard>
      </Enter>

      {/* System health bar */}
      {health && (
        <Enter delay={0.06}>
          <AstryxBanner
            status={health.status === 'healthy' ? 'success' : 'warning'}
            title={
              <HStack gap={2.5} vAlign="center" wrap="wrap">
                <Activity size={15} className="shrink-0" aria-hidden="true" />
                <Text type="body" className="text-xs font-medium">
                  System: <Text as="span" weight="bold">{health.status}</Text>
                  {' · '}MRI Model: {health.models?.['MRI Classification Model']?.loaded ? 'Loaded' : 'Offline'}
                  {' · '}Database: {health.services?.database || 'Connected'}
                </Text>
              </HStack>
            }
          />
        </Enter>
      )}

      {fetchError && (
        <AstryxBanner
          status="error"
          role="alert"
          title={`${fetchError} Some records may be incomplete.`}
          endContent={<AstryxButton variant="secondary" size="sm" label="Retry" icon={<Activity size={14} />} onClick={loadData} />}
        />
      )}

      {/* Tab Navigation header with Layout switcher */}
      <Enter delay={0.1}>
        <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="pt-2">
          <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} variant="segment" />

          {(activeTab === 'doctors' || activeTab === 'patients') && (
            <HStack gap={1} vAlign="center" className="self-end rounded-xl border border-border bg-surface p-1 sm:self-auto">
              <AstryxButton
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                size="sm"
                isIconOnly
                label="Switch to Grid Cards View"
                tooltip="Grid Cards View"
                icon={<LayoutGrid size={16} />}
                onClick={() => setViewMode('grid')}
              />
              <AstryxButton
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                size="sm"
                isIconOnly
                label="Switch to Compact List View"
                tooltip="Compact List View"
                icon={<List size={16} />}
                onClick={() => setViewMode('list')}
              />
            </HStack>
          )}
        </HStack>
      </Enter>

      {/* Content panel */}
      <VStack gap={0} className="mt-2">
        {activeTab === 'doctors' && (
          viewMode === 'grid' ? (
            <Grid columns={{ minWidth: 320, max: 3 }} gap={4}>
              {doctors.map((doc, index) => {
                const initials = (doc.full_name || doc.username || '?')[0].toUpperCase()
                return (
                  <Enter key={doc.id} delay={0.04 + Math.min(index, 8) * 0.03}>
                    <VStack
                      gap={0}
                      className="group flex h-full flex-col justify-between rounded-xl border border-border bg-card transition-colors duration-200 hover:border-accent/40"
                    >
                      <VStack gap={0} className="h-px w-full bg-accent" aria-hidden="true" />
                      <VStack gap={4} padding={5}>
                        <HStack gap={3} justify="between" vAlign="start" wrap="wrap">
                          <HStack gap={3} vAlign="center" className="min-w-0">
                            <VStack
                              gap={0}
                              className="h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-base font-bold text-foreground"
                              aria-hidden="true"
                            >
                              <Text type="body" weight="bold">{initials}</Text>
                            </VStack>
                            <VStack gap={0.5} className="min-w-0">
                              <Heading level={3} className="font-editorial text-base leading-snug text-foreground transition-colors duration-200 group-hover:text-accent">
                                {doctorDisplayName(doc.full_name || doc.username)}
                              </Heading>
                              <Text type="code" display="block" className="truncate text-xs text-subtle">{doc.email}</Text>
                            </VStack>
                          </HStack>
                          <AstryxBadge variant={String(doc.role || '').toLowerCase() === 'doctor' ? 'info' : 'neutral'} label={String(doc.role || '').toLowerCase() === 'doctor' ? 'Doctor' : 'Clinician'} />
                        </HStack>

                        <Divider />

                        <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                          <Text type="supporting" color="secondary" className="text-xs">
                            ID: <Text as="span" className="font-mono font-semibold text-foreground">{doc.id}</Text>
                          </Text>
                          <Text type="label" weight="semibold" className="text-xs text-accent">
                            {doc.patient_count ?? 0} Patients
                          </Text>
                        </HStack>
                      </VStack>

                      <HStack
                        gap={2}
                        justify="end"
                        vAlign="center"
                        wrap="wrap"
                        className="border-t border-border px-5 py-3"
                        onClick={e => e.stopPropagation()}
                      >
                        <AstryxButton
                          variant="secondary"
                          size="sm"
                          label="View Patients"
                          icon={<Users size={14} />}
                          onClick={() => {
                            setSelectedDoctorId(doc.id)
                            setSelectedDoctorName(doc.full_name || doc.username)
                            setActiveTab('patients')
                          }}
                        />
                        <AstryxButton
                          variant="destructive"
                          size="sm"
                          isIconOnly
                          label={`Delete doctor ${doc.full_name || doc.username}`}
                          tooltip="Delete Doctor"
                          icon={<Trash2 size={15} />}
                          onClick={() => requestDelete('doctor', doc.id, doc.full_name || doc.username)}
                        />
                      </HStack>
                    </VStack>
                  </Enter>
                )
              })}
            </Grid>
          ) : (
            <DataTable
              tableId="admin_doctors"
              columns={doctorColumns}
              data={doctors}
              searchPlaceholder="Search doctors by name, email, or role..."
              selectable={false}
            />
          )
        )}

        {activeTab === 'patients' && (
          <VStack gap={3}>
            {selectedRows.patients.length > 0 && (
              <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="rounded-xl border border-accent/25 bg-accent/10 px-4 py-2.5">
                <HStack gap={2} vAlign="center"><CheckSquare size={14} className="text-accent" /><Text type="supporting" weight="semibold" color="accent">{selectedRows.patients.length} selected</Text></HStack>
                <HStack gap={2}>
                  <AstryxButton variant="ghost" size="sm" label="Clear" onClick={() => setSelectedRows(p => ({ ...p, patients: [] }))} />
                  <AstryxButton variant="destructive" size="sm" label="Delete selected" icon={<Trash2 size={13} />} onClick={() => setBulkDelete({ kind: 'patients', ids: selectedRows.patients })} />
                </HStack>
              </HStack>
            )}
            {selectedDoctorId && (
              <HStack
                gap={2}
                justify="between"
                vAlign="center"
                wrap="wrap"
                className="rounded-xl border border-accent/25 bg-accent/10 px-4 py-2.5"
              >
                <HStack gap={2} vAlign="center"><Filter size={13} className="text-accent" /><Text type="body" className="text-xs font-medium text-accent">
                  Filtering patients managed by:{' '}
                  <Text as="span" weight="bold" className="text-foreground">{doctorDisplayName(selectedDoctorName)}</Text>
                </Text></HStack>
                <HStack
                  as="button"
                  type="button"
                  onClick={() => {
                    setSelectedDoctorId(null)
                    setSelectedDoctorName('')
                  }}
                  className="cursor-pointer text-xs font-bold text-accent underline transition-colors duration-150 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Clear Filter
                </HStack>
              </HStack>
            )}

            {viewMode === 'grid' ? (
              <VStack gap={3}>
                <HStack justify="end">
                  <VStack gap={0} className="relative" ref={gridDownloadRef}>
                    <AstryxButton
                      variant="secondary"
                      size="sm"
                      label="Download / Export"
                      icon={<Download size={14} />}
                      endContent={<ChevronDown size={13} className="text-muted" />}
                      aria-expanded={gridDownloadOpen}
                      onClick={() => setGridDownloadOpen(!gridDownloadOpen)}
                    />
                    {gridDownloadOpen && (
                      <VStack gap={1} className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5">
                        <HStack
                          as="button"
                          type="button"
                          gap={2.5}
                          onClick={() => { setGridDownloadOpen(false); patientsApi.export(); }}
                          className="w-full cursor-pointer rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <Download size={14} className="shrink-0 text-accent" aria-hidden="true" />
                          <Text type="supporting" weight="semibold">Export CSV Roster (.csv)</Text>
                        </HStack>
                        <HStack
                          as="button"
                          type="button"
                          gap={2.5}
                          onClick={() => { setGridDownloadOpen(false); window.open(`${API_URL}/api/patients/export/reports`, '_blank'); }}
                          className="w-full cursor-pointer rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <FileText size={14} className="shrink-0 text-primary" aria-hidden="true" />
                          <Text type="supporting" weight="semibold">Download All Reports (.zip)</Text>
                        </HStack>
                      </VStack>
                    )}
                  </VStack>
                </HStack>

                {filteredPatients.length === 0 ? (
                  <EmptyState icon={Users} msg="No patients found matching filter." />
                ) : (
                  <Grid columns={{ minWidth: 260, max: 4 }} gap={4}>
                    {filteredPatients.map((pat, index) => {
                      const initials = (pat.name || '?')[0].toUpperCase()
                      let statusVariant = 'neutral'
                      const statusStr = pat.latest_status || pat.status || 'No Diagnosis'
                      if (statusStr.toLowerCase().includes('normal')) statusVariant = 'success'
                      else if (statusStr.toLowerCase().includes('mild')) statusVariant = 'warning'
                      else if (statusStr.toLowerCase().includes('severe') || statusStr.toLowerCase().includes('high')) statusVariant = 'error'

                      return (
                        <Enter key={pat.patient_id} delay={0.04 + Math.min(index, 8) * 0.03}>
                          <VStack
                            gap={0}
                            className="group flex h-full cursor-pointer flex-col justify-between rounded-xl border border-border bg-card transition-colors duration-200 hover:border-accent/40"
                            onClick={() => navigate(`/history/${pat.patient_id}`)}
                          >
                            <VStack gap={4} padding={5}>
                              <HStack gap={3} vAlign="center" className="min-w-0">
                                <VStack
                                  gap={0}
                                  className="h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-sm font-bold text-foreground"
                                  aria-hidden="true"
                                >
                                  <Text type="body" weight="bold">{initials}</Text>
                                </VStack>
                                <VStack gap={0.5} className="min-w-0">
                                  <Heading level={3} className="font-editorial text-base leading-snug text-foreground transition-colors duration-200 group-hover:text-accent">
                                    {pat.name}
                                  </Heading>
                                  <Text type="code" display="block" weight="semibold" className="truncate text-xs text-subtle">{pat.patient_id}</Text>
                                </VStack>
                              </HStack>

                              <HStack gap={2} vAlign="center" wrap="wrap">
                                <Text type="label" weight="bold" className="text-xs uppercase tracking-wider text-subtle">Status:</Text>
                                <AstryxBadge variant={statusVariant} label={statusStr} />
                              </HStack>

                              <Divider />

                              <Grid columns={2} gap={2}>
                                <VStack gap={0.5}>
                                  <Text type="label" weight="medium" className="text-xs text-subtle">Age / Sex</Text>
                                  <Text type="body" weight="bold" className="text-xs text-foreground">
                                    {pat.age ? `${pat.age} yrs` : '—'} · {pat.sex || '—'}
                                  </Text>
                                </VStack>
                                <VStack gap={0.5}>
                                  <Text type="label" weight="medium" className="text-xs text-subtle">Education</Text>
                                  <Text type="body" weight="bold" className="text-xs text-foreground">
                                    {pat.education_years ? `${pat.education_years} yrs` : '—'}
                                  </Text>
                                </VStack>
                              </Grid>
                            </VStack>

                            <HStack
                              gap={2}
                              justify="between"
                              vAlign="center"
                              wrap="wrap"
                              className="border-t border-border px-5 py-3"
                              onClick={e => e.stopPropagation()}
                            >
                              <Text type="code" display="block" className="max-w-32 truncate text-xs font-medium text-subtle">
                                {pat.doctor_username ? doctorDisplayName(pat.doctor_username) : `ID: ${pat.created_by ?? '—'}`}
                              </Text>
                              <HStack gap={1.5}>
                                <AstryxButton
                                  variant="ghost"
                                  size="sm"
                                  isIconOnly
                                  label={`View clinical history for ${pat.name}`}
                                  tooltip="View History"
                                  icon={<Eye size={14} />}
                                  onClick={() => navigate(`/history/${pat.patient_id}`)}
                                />
                                <AstryxButton
                                  variant="ghost"
                                  size="sm"
                                  isIconOnly
                                  label={`Export CSV data for ${pat.name}`}
                                  tooltip="Export Patient Data CSV"
                                  icon={<Download size={14} />}
                                  onClick={() => patientsApi.export(pat.patient_id)}
                                />
                                <AstryxButton
                                  variant="destructive"
                                  size="sm"
                                  isIconOnly
                                  label={`Delete patient record for ${pat.name}`}
                                  tooltip="Delete Patient"
                                  icon={<Trash2 size={14} />}
                                  onClick={() => requestDelete('patient', pat.patient_id, pat.name)}
                                />
                              </HStack>
                            </HStack>
                          </VStack>
                        </Enter>
                      )
                    })}
                  </Grid>
                )}
              </VStack>
            ) : (
              <DataTable
                tableId="admin_patients"
                columns={patientColumns}
                data={filteredPatients}
                searchPlaceholder="Search patients by name or ID..."
                selectable
                selectedRows={selectedRows.patients}
                onSelectionChange={(ids) => setSelectedRows(p => ({ ...p, patients: ids }))}
                onRowClick={(row) => setDetail({ type: 'patient', row })}
                extraExportOptions={patientExtraExportOptions}
              />
            )}
          </VStack>
        )}

        {activeTab === 'analyses' && (
          <VStack gap={3}>
            {selectedRows.analyses.length > 0 && (
              <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="rounded-xl border border-accent/25 bg-accent/10 px-4 py-2.5">
                <HStack gap={2} vAlign="center"><CheckSquare size={14} className="text-accent" /><Text type="supporting" weight="semibold" color="accent">{selectedRows.analyses.length} selected</Text></HStack>
                <HStack gap={2}>
                  <AstryxButton variant="ghost" size="sm" label="Clear" onClick={() => setSelectedRows(p => ({ ...p, analyses: [] }))} />
                  <AstryxButton variant="destructive" size="sm" label="Delete selected" icon={<Trash2 size={13} />} onClick={() => setBulkDelete({ kind: 'analyses', ids: selectedRows.analyses })} />
                </HStack>
              </HStack>
            )}
            <DataTable
              tableId="admin_analyses"
              columns={analysisColumns}
              data={analyses}
              searchPlaceholder="Search analyses by patient name, ID, or stage..."
              selectable
              selectedRows={selectedRows.analyses}
              onSelectionChange={(ids) => setSelectedRows(p => ({ ...p, analyses: ids }))}
              onRowClick={(row) => setDetail({ type: 'analysis', row })}
            />
          </VStack>
        )}
        {activeTab === 'audit' && (
          <VStack gap={3}>
            <AstryxBanner status="warning" icon={<AlertTriangle size={14} />} title="Audit log is delete-only. Events shown here represent record deletions, not all admin actions." />
            <HStack gap={2} wrap="wrap" vAlign="center">
              <HStack gap={2} vAlign="center" className="rounded-lg border border-border bg-surface-secondary px-3 py-2">
                <Filter size={14} className="text-subtle" />
                <Text type="label" weight="semibold" className="text-subtle">Action</Text>
                <select value={auditAction} onChange={(e) => setAuditAction(e.target.value)} className="bg-transparent text-sm text-foreground outline-none">
                  {auditActionOptions.map(opt => <option key={opt} value={opt}>{opt === 'all' ? 'All actions' : opt.replace(/_/g, ' ')}</option>)}
                </select>
              </HStack>
              <HStack gap={2} vAlign="center" className="rounded-lg border border-border bg-surface-secondary px-3 py-2">
                <Text type="label" weight="semibold" className="text-subtle">Resource</Text>
                <select value={auditResource} onChange={(e) => setAuditResource(e.target.value)} className="bg-transparent text-sm text-foreground outline-none">
                  {auditResourceOptions.map(opt => <option key={opt} value={opt}>{opt === 'all' ? 'All resources' : opt}</option>)}
                </select>
              </HStack>
              {(auditAction !== 'all' || auditResource !== 'all') && (
                <AstryxButton variant="ghost" size="sm" label="Clear filters" onClick={() => { setAuditAction('all'); setAuditResource('all') }} />
              )}
            </HStack>
            <DataTable
              tableId="admin_audit"
              columns={auditColumns}
              data={filteredAuditLogs}
              searchPlaceholder="Search audit log by action, actor, or resource..."
              emptyMessage="No delete audit events match the current filters."
              selectable={false}
              onRowClick={(row) => setDetail({ type: 'audit', row })}
            />
          </VStack>
        )}
      </VStack>

      {/* Permanent deletion warning */}
      <AstryxBanner
        status="warning"
        icon={<AlertTriangle size={16} />}
        title="Administrative deletions are permanent. All associated clinical records and session histories will be unrecoverable."
      />

      <Drawer
        isOpen={Boolean(detail)}
        onOpenChange={(open) => { if (!open) setDetail(null) }}
        label="Admin record details"
        side="end"
        width="min(36rem, 92vw)"
        padding={5}
      >
        <VStack gap={4}>
          <HStack justify="between" vAlign="center">
            <Heading level={2} className="font-editorial text-xl text-foreground">Record details</Heading>
            <AstryxButton variant="secondary" size="sm" isIconOnly label="Close details" icon={<X size={16} />} onClick={() => setDetail(null)} />
          </HStack>
          {!detail ? null : detail.type === 'patient' ? (
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Patient</Text>
                <Text weight="semibold" color="primary">{detail.row.name}</Text>
                <Text type="code" className="text-subtle">{detail.row.patient_id}</Text>
              </VStack>
              <Divider />
              <Grid columns={2} gap={3}>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Age</Text><Text type="body" color="primary">{detail.row.age ?? '—'} yrs</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Sex</Text><Text type="body" color="primary">{detail.row.sex || '—'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Clinician</Text><Text type="body" color="primary">{detail.row.doctor_username ? doctorDisplayName(detail.row.doctor_username) : '—'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Updated</Text><Text type="body" color="primary">{detail.row.updated_at || detail.row.created_at ? new Date(detail.row.updated_at || detail.row.created_at).toLocaleString() : '—'}</Text></VStack>
              </Grid>
              <HStack gap={2} wrap="wrap">
                <AstryxButton variant="primary" size="sm" label="Open history" icon={<Eye size={14} />} onClick={() => { setDetail(null); navigate(`/history/${detail.row.patient_id}`); }} />
                <AstryxButton variant="secondary" size="sm" label="Export CSV" icon={<Download size={14} />} onClick={() => patientsApi.export(detail.row.patient_id)} />
                <AstryxButton variant="destructive" size="sm" label="Delete patient" icon={<Trash2 size={14} />} onClick={() => { setDetail(null); requestDelete('patient', detail.row.patient_id, detail.row.name); }} />
              </HStack>
            </VStack>
          ) : detail.type === 'analysis' ? (
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Analysis session</Text>
                <Text weight="semibold" color="primary">{detail.row.patient_name || detail.row.patient_info?.name || 'Unknown patient'}</Text>
                <Text type="code" className="text-subtle">#{detail.row.id || detail.row.session_id}</Text>
              </VStack>
              <Divider />
              <Grid columns={2} gap={3}>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Stage</Text><Text type="body" color="primary">{detail.row.stage || detail.row.final_stage || detail.row.mri_stage || 'Unknown'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Confidence</Text><Text type="body" color="primary">{Number(detail.row.confidence || detail.row.final_confidence || detail.row.mri_confidence || 0).toFixed(1)}%</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Date</Text><Text type="body" color="primary">{detail.row.created_at ? new Date(detail.row.created_at).toLocaleString() : '—'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Patient ID</Text><Text type="body" color="primary">{detail.row.patient_id || detail.row.patient_info?.patient_id || '—'}</Text></VStack>
              </Grid>
              <HStack gap={2} wrap="wrap">
                <AstryxButton variant="primary" size="sm" label="Open history" icon={<Eye size={14} />} onClick={() => { const pid = detail.row.patient_id || detail.row.patient_info?.patient_id; setDetail(null); if (pid) navigate(`/history/${pid}`); }} />
                <AstryxButton variant="destructive" size="sm" label="Delete session" icon={<Trash2 size={14} />} onClick={() => { setDetail(null); requestDelete('session', detail.row.id || detail.row.session_id, detail.row.patient_name || detail.row.patient_id); }} />
              </HStack>
            </VStack>
          ) : (
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">Audit event</Text>
                <Text weight="semibold" color="primary">{String(detail.row.action || 'Delete event').replace(/_/g, ' ')}</Text>
                <Text type="code" className="text-subtle">Delete-only audit record</Text>
              </VStack>
              <Divider />
              <Grid columns={2} gap={3}>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Actor</Text><Text type="body" color="primary">{detail.row.actor_name || detail.row.actor_username || detail.row.actor_id || 'System'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Timestamp</Text><Text type="body" color="primary">{detail.row.created_at ? new Date(detail.row.created_at).toLocaleString() : '—'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Resource type</Text><Text type="body" color="primary">{detail.row.resource_type || '—'}</Text></VStack>
                <VStack gap={0.5}><Text type="label" className="text-subtle">Resource ID</Text><Text type="body" color="primary">{detail.row.resource_id || '—'}</Text></VStack>
              </Grid>
              <AstryxBanner status="warning" title="This audit view covers deletions only. It should not be interpreted as a complete admin activity log." />
            </VStack>
          )}
        </VStack>
      </Drawer>

      <ConfirmModal
        open={confirmRequest !== null}
        onClose={() => setConfirmRequest(null)}
        onConfirm={() => runConfirmedDelete(confirmRequest)}
        title={confirmRequest?.kind === 'doctor' ? 'Delete this doctor?' : confirmRequest?.kind === 'session' ? 'Delete this analysis session?' : 'Delete this patient?'}
        message={
          confirmRequest?.kind === 'doctor'
            ? `All clinical records for ${confirmRequest?.label} will be permanently removed.`
            : confirmRequest?.kind === 'session'
            ? 'This assessment record and its files cannot be recovered.'
            : `All clinical records and session histories for ${confirmRequest?.label} will be permanently removed.`
        }
      />

      <ConfirmModal
        open={bulkDelete !== null}
        onClose={() => setBulkDelete(null)}
        onConfirm={() => runBulkDelete(bulkDelete)}
        title={`Delete ${bulkDelete?.ids?.length || 0} selected ${bulkDelete?.kind === 'patients' ? 'patients' : 'sessions'}?`}
        message="This action is permanent. Associated records and histories cannot be recovered."
      />
    </VStack>
  )
}

function EmptyState({ icon: Icon, msg }) {
  return (
    <VStack gap={2.5} hAlign="center" className="py-12 text-center">
      <Icon size={28} className="text-subtle" aria-hidden="true" />
      <Text type="body" weight="medium" color="secondary" justify="center">{msg}</Text>
    </VStack>
  )
}
