import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  Users, UserCog, Brain, FileText, TrendingUp, Activity, Shield,
  ArrowRight, RefreshCw, Search, Stethoscope, ChevronRight, X, ExternalLink,
  AlertTriangle, Clock3, Database, Server, Trash2
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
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
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { TabList, Tab } from '@astryxdesign/core/TabList'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  Table as AstryxTable, TableHeader, TableBody, TableRow, TableCell, TableHeaderCell,
} from '@astryxdesign/core/Table'
import Badge from '../../../shared/components/ui/Badge'
import { SectionSkeleton } from '../../../shared/components/ui/Skeleton'
import {
  CountUp, StaggerGrid, StaggerCell, useReducedMotionPref,
} from '../../../shared/motion'
import { useAuth } from '../../../providers/AuthProvider'
import { adminApi } from '../api/adminApi'
import { doctorDisplayName } from '../../../shared/utils/clinicalMappers'

// ── Stage → tokenized clinical treatment ───────────────────────────────────
// Canonical 3-stage labels first; legacy 4-stage labels kept for old records.
// Badge variants use the clinical risk tokens; bars use semantic progress
// variants so no stage depends on a hardcoded color class.
const STAGE_TREATMENT = {
  'Cognitively Normal (CN)': { badge: 'low', bar: 'success' },
  'Mild Cognitive Impairment (MCI)': { badge: 'moderate', bar: 'warning' },
  "Alzheimer's Disease (AD)": { badge: 'high', bar: 'error' },
  'Non-Demented':       { badge: 'low', bar: 'success' },
  'Non Demented':       { badge: 'low', bar: 'success' },
  'Very Mild Demented': { badge: 'low', bar: 'accent' },
  'Mild Demented':      { badge: 'moderate', bar: 'warning' },
  'Moderate Demented':  { badge: 'high', bar: 'error' },
  'Normal':             { badge: 'low', bar: 'success' },
  'Very Mild':          { badge: 'low', bar: 'accent' },
  'Mild':               { badge: 'moderate', bar: 'warning' },
  'Moderate':           { badge: 'high', bar: 'error' },
  'Severe':             { badge: 'critical', bar: 'error' },
}

const MotionVStack = motion.create(VStack)
const EASE = [0.16, 1, 0.3, 1]

function Enter({ children, delay = 0, y = 8 }) {
  const reduced = useReducedMotionPref()
  return (
    <MotionVStack
      gap={0}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  )
}

function clinicianInitials(doc) {
  return (
    doc.full_name?.split(' ').map((name) => name[0]).join('').slice(0, 2).toUpperCase()
    || doc.username?.[0]?.toUpperCase()
    || '?'
  )
}

function patientStageVariant(stage) {
  const normalized = stage || 'Normal'
  if (/moderate|severe|high/i.test(normalized)) return 'high'
  if (/mild/i.test(normalized)) return 'moderate'
  return 'low'
}

// ── Stage distribution bar ────────────────────────────────────────────────
function StageBar({ stage, count, total }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  const treatment = STAGE_TREATMENT[stage] || { badge: 'neutral', bar: 'neutral' }
  return (
    <VStack gap={1.5}>
      <HStack gap={2} justify="between" vAlign="center">
        <Badge variant={treatment.badge}>{stage}</Badge>
        <HStack gap={1} vAlign="center">
          <Text type="supporting" weight="semibold" color="primary">{count}</Text>
          <Text type="supporting" color="secondary">({pct}%)</Text>
        </HStack>
      </HStack>
      <ProgressBar
        label={`${stage}: ${pct}%`}
        value={pct}
        max={100}
        variant={treatment.bar}
        isLabelHidden
      />
    </VStack>
  )
}

// ── System status row ─────────────────────────────────────────────────────
function SystemStatusItem({ label, status, healthy, icon: Icon = Activity }) {
  return (
    <HStack gap={3} justify="between" vAlign="center" padding={3} className="min-w-0 rounded-xl border border-border bg-surface-secondary/30 transition-colors duration-200 hover:bg-card">
      <HStack gap={2.5} vAlign="center" className="min-w-0">
        <VStack gap={0} className={`h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${healthy ? 'border-success/20 bg-success/10 text-success' : 'border-warning/20 bg-warning/10 text-warning'}`}>
          <Icon size={14} aria-hidden="true" />
        </VStack>
        <Text type="body" weight="medium" color="primary" className="truncate">{label}</Text>
      </HStack>
      <HStack gap={2} vAlign="center" className="shrink-0">
        <StatusDot variant={healthy ? 'success' : 'warning'} label={status} />
        <Text type="supporting" weight="semibold" className={healthy ? 'text-success' : 'text-warning'}>{status}</Text>
      </HStack>
    </HStack>
  )
}

// ── Main Dashboard ────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()

  // Dashboard & Loading States
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({})
  const [systemStatus, setSystemStatus] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [lastUpdated, setLastUpdated] = useState(null)
  const [fetchError, setFetchError] = useState(null)

  // Clinicians States
  const [doctors, setDoctors] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedDoctor, setSelectedDoctor] = useState(null)
  const [doctorPatients, setDoctorPatients] = useState([])
  const [loadingPatients, setLoadingPatients] = useState(false)
  const [activeTab, setActiveTab] = useState('doctors') // Default: 'doctors' | 'summary'

  const loadData = useCallback(async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const [dashData, healthData, doctorsData, auditData] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getHealth().catch(() => null),
        adminApi.getDoctors().catch(() => ({ doctors: [] })),
        adminApi.getAuditLog({ maxRows: 10 }).catch(() => ({ audit_logs: [] })),
      ])
      setStats(dashData)
      setDoctors(doctorsData.doctors || [])
      setAuditLogs(auditData.audit_logs || [])

      const services = []
      if (healthData) {
        services.push({
          label: 'API Gateway',
          status: healthData.status === 'healthy' ? 'Operational' : 'Degraded',
          healthy: healthData.status === 'healthy',
          icon: Server,
        })
        services.push({ label: 'Database', status: 'Connected', healthy: true, icon: Database })
        if (healthData.models) {
          Object.entries(healthData.models).forEach(([name, info]) => {
            services.push({ label: name, status: info.loaded ? 'Loaded' : 'Offline', healthy: !!info.loaded, icon: Activity })
          })
        }
      }
      setSystemStatus(services)
      setLastUpdated(new Date())
    } catch (err) {
      setFetchError('Failed to load admin dashboard data.')
      toast.error('Failed to load dashboard data')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  // Filter doctors list based on search term
  const filteredDoctors = useMemo(() => {
    if (!searchTerm.trim()) return doctors
    const term = searchTerm.toLowerCase()
    return doctors.filter(doc =>
      (doc.full_name || '').toLowerCase().includes(term) ||
      (doc.username || '').toLowerCase().includes(term) ||
      (doc.department || '').toLowerCase().includes(term) ||
      (doc.institution || '').toLowerCase().includes(term)
    )
  }, [doctors, searchTerm])

  // Handle drill-down: fetch assignment details
  const handleSelectDoctor = async (doctor) => {
    setSelectedDoctor(doctor)
    setLoadingPatients(true)
    try {
      const data = await adminApi.getDoctorPatients(doctor.id)
      setDoctorPatients(data.patients || [])
    } catch (err) {
      console.error('Failed to load doctor patients:', err)
      toast.error('Failed to retrieve patient assignments')
    } finally {
      setLoadingPatients(false)
    }
  }

  if (loading) {
    return (
      <VStack as="section" gap={5} className="mx-auto max-w-6xl pb-8">
        <SectionSkeleton rows={4} />
      </VStack>
    )
  }

  const totalAnalyses = stats.total_analyses || 0
  const stageDist     = stats.stage_distribution || {}

  const kpis = [
    { label: 'Registered Users', value: stats.total_users || 0, icon: Users },
    { label: 'Active Clinicians', value: stats.total_doctors || 0, icon: UserCog },
    { label: 'Patient Roster', value: stats.total_patients || 0, icon: Brain },
    { label: 'Executed Analyses', value: totalAnalyses, icon: FileText },
  ]

  return (
    <VStack as="section" gap={5} className="mx-auto max-w-6xl pb-8 font-sans">
      {/* Editorial masthead */}
      <Enter delay={0}>
        <AstryxCard padding={5} elevation="none" className="border border-border bg-card">
          <HStack gap={4} justify="between" vAlign="center" wrap="wrap">
            <HStack gap={3} vAlign="center" className="min-w-0">
              <VStack
                gap={0}
                className="h-10 w-10 shrink-0 items-center justify-center border border-border bg-surface text-accent"
                aria-hidden="true"
              >
                <Activity size={20} />
              </VStack>
              <VStack gap={0.5} className="min-w-0">
                <Heading
                  level={1}
                  className="font-editorial text-3xl leading-tight tracking-tight text-foreground sm:text-4xl"
                >
                  Admin Workstation
                </Heading>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text type="body" color="secondary">
                    {user?.full_name || user?.username}
                  </Text>
                  {lastUpdated && (
                    <Text type="code" className="text-subtle">
                      · Updated {lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  )}
                </HStack>
              </VStack>
            </HStack>

            <HStack gap={2} wrap="wrap" className="shrink-0">
              <AstryxButton
                variant="secondary"
                size="sm"
                isIconOnly
                isLoading={loading}
                label="Refresh dashboard data"
                tooltip="Refresh dashboard data"
                icon={<RefreshCw size={15} />}
                onClick={loadData}
              />
              <AstryxButton
                variant="secondary"
                size="sm"
                label="Clinical Workspace"
                icon={<Stethoscope size={14} />}
                onClick={() => navigate('/dashboard')}
              />
              <AstryxButton
                variant="primary"
                size="sm"
                label="Admin Panel"
                icon={<Shield size={14} />}
                onClick={() => navigate('/admin/panel')}
              />
            </HStack>
          </HStack>
        </AstryxCard>
      </Enter>

      {fetchError && (
        <AstryxBanner
          status="error"
          role="alert"
          title={`${fetchError} Some panels may be incomplete.`}
          endContent={<AstryxButton variant="secondary" size="sm" label="Retry" icon={<RefreshCw size={14} />} onClick={loadData} />}
        />
      )}

      {/* Quiet editorial stat cards */}
      <StaggerGrid className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <StaggerCell key={kpi.label}>
            <AstryxCard
              padding={4}
              elevation="none"
              className="surface-luminous tactile-lift h-full border border-border bg-card hover:border-accent/30"
            >
              <VStack gap={4} className="h-full justify-between">
                <HStack gap={2} justify="between" vAlign="center">
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-muted">
                    {kpi.label}
                  </Text>
                  <kpi.icon size={18} className="shrink-0 text-accent" aria-hidden="true" />
                </HStack>
                <VStack gap={1}>
                  <Text type="display-2" className="font-editorial text-3xl leading-none tabular-nums text-foreground">
                    <CountUp value={kpi.value} duration={0.3} />
                  </Text>
                  <Text type="supporting" color="secondary">Current total</Text>
                </VStack>
              </VStack>
            </AstryxCard>
          </StaggerCell>
        ))}
      </StaggerGrid>

      {/* Tab switcher: clinician roster stays first */}
      <Enter delay={0.06}>
        <TabList
          value={activeTab}
          onChange={setActiveTab}
          size="sm"
          hasDivider
          role="tablist"
          aria-label="Workstation Tabs"
        >
          <Tab
            value="doctors"
            label="Clinician Roster & Assignments"
            endContent={doctors.length > 0 ? <AstryxBadge label={doctors.length} /> : undefined}
          />
          <Tab value="summary" label="System Overview" />
        </TabList>
      </Enter>

      {activeTab === 'summary' ? (
        <Enter delay={0.12}>
          <VStack gap={5}>
            <Grid columns={{ minWidth: 320, max: 3 }} gap={5}>
              <AstryxCard padding={5} elevation="none" className="h-full border border-border bg-card lg:col-span-2">
                <VStack gap={4}>
                  <HStack gap={2} vAlign="center" className="border-b border-border pb-3">
                    <TrendingUp size={18} className="shrink-0 text-accent" aria-hidden="true" />
                    <Heading level={2} className="font-editorial text-xl leading-tight text-foreground">Patient Stage Distribution</Heading>
                  </HStack>
                  {Object.keys(stageDist).length === 0 ? (
                    <Text type="supporting" color="secondary" className="py-8 text-center">No analysis telemetry recorded yet</Text>
                  ) : (
                    <VStack gap={4}>
                      {Object.entries(stageDist).map(([stage, count]) => (
                        <StageBar key={stage} stage={stage} count={count} total={totalAnalyses} />
                      ))}
                    </VStack>
                  )}
                </VStack>
              </AstryxCard>

              <AstryxCard padding={5} elevation="none" className="h-full border border-border bg-card">
                <VStack gap={4}>
                  <HStack gap={2} vAlign="center" className="border-b border-border pb-3">
                    <Activity size={18} className="shrink-0 text-accent" aria-hidden="true" />
                    <Heading level={2} className="font-editorial text-xl leading-tight text-foreground">System Health</Heading>
                  </HStack>
                  {systemStatus.length > 0 ? (
                    <VStack gap={2}>
                      {systemStatus.map(({ label, status, healthy, icon }) => (
                        <SystemStatusItem key={label} label={label} status={status} healthy={healthy} icon={icon} />
                      ))}
                    </VStack>
                  ) : (
                    <Text type="supporting" color="secondary" role="status" className="py-4 text-center">Unable to fetch service telemetry</Text>
                  )}
                  <AstryxBanner status="info" title="Health reflects available runtime signals. Model availability is reported by the backend health endpoint." />
                </VStack>
              </AstryxCard>
            </Grid>

            <AstryxCard padding={5} elevation="none" className="border border-border bg-card">
              <VStack gap={4}>
                <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-3">
                  <HStack gap={2} vAlign="center">
                    <Shield size={18} className="shrink-0 text-accent" aria-hidden="true" />
                    <Heading level={2} className="font-editorial text-xl leading-tight text-foreground">Recent Audit Activity</Heading>
                  </HStack>
                  <AstryxButton variant="ghost" size="sm" label="Open audit log" endContent={<ArrowRight size={14} />} onClick={() => navigate('/admin/panel?tab=audit')} />
                </HStack>
                <AstryxBanner status="warning" icon={<AlertTriangle size={14} />} title="Audit coverage is currently delete-only. This view does not represent all admin actions." />
                {auditLogs.length === 0 ? (
                  <Text type="supporting" color="secondary" className="py-4 text-center">No delete audit events recorded.</Text>
                ) : (
                  <AstryxTable hasHover dividers="rows" density="compact" aria-label="Recent audit activity">
                    <TableHeader>
                      <TableRow isHeaderRow>
                        <TableHeaderCell><Text type="label" weight="semibold">Action</Text></TableHeaderCell>
                        <TableHeaderCell><Text type="label" weight="semibold">Actor</Text></TableHeaderCell>
                        <TableHeaderCell><Text type="label" weight="semibold">Resource</Text></TableHeaderCell>
                        <TableHeaderCell className="text-right"><Text type="label" weight="semibold">Time</Text></TableHeaderCell>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditLogs.slice(0, 6).map((log, idx) => (
                        <TableRow key={log.id || idx}>
                          <TableCell><HStack gap={2} vAlign="center"><Trash2 size={13} className="text-warning" /><Text type="body" weight="semibold">{String(log.action || 'delete').replace(/_/g, ' ')}</Text></HStack></TableCell>
                          <TableCell><Text type="supporting" color="secondary">{log.actor_name || log.actor_username || log.actor_id || 'System'}</Text></TableCell>
                          <TableCell><Text type="supporting" className="font-mono text-subtle">{log.resource_type || '—'} {log.resource_id ? `· ${log.resource_id}` : ''}</Text></TableCell>
                          <TableCell className="text-right"><HStack gap={1} justify="end" vAlign="center" className="text-subtle"><Clock3 size={12} /><Text type="supporting">{log.created_at ? new Date(log.created_at).toLocaleString() : '—'}</Text></HStack></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </AstryxTable>
                )}
              </VStack>
            </AstryxCard>
          </VStack>
        </Enter>
      ) : (
        <Enter delay={0.12}>
          <VStack gap={4}>
            <VStack gap={2} maxWidth="28rem" className="w-full">
              <TextInput
                type="search"
                label="Search clinicians"
                isLabelHidden
                value={searchTerm}
                onChange={(value) => setSearchTerm(value)}
                placeholder="Search clinicians by name, department, or hospital..."
                startIcon={<Search size={16} />}
                width="100%"
              />
            </VStack>

            {searchTerm && (
              <AstryxButton
                variant="ghost"
                size="sm"
                label="Clear Search"
                onClick={() => setSearchTerm('')}
              />
            )}

            {filteredDoctors.length > 0 ? (
              <AstryxCard padding={0} elevation="none" className="overflow-hidden border border-border bg-card">
                <AstryxTable hasHover dividers="rows" density="compact" aria-label="Clinician roster">
                  <TableHeader>
                    <TableRow isHeaderRow>
                      <TableHeaderCell scope="col" className="whitespace-nowrap">
                        <Text type="label" weight="semibold">Clinician</Text>
                      </TableHeaderCell>
                      <TableHeaderCell scope="col" className="whitespace-nowrap">
                        <Text type="label" weight="semibold">Department</Text>
                      </TableHeaderCell>
                      <TableHeaderCell scope="col" className="whitespace-nowrap">
                        <Text type="label" weight="semibold">Institution</Text>
                      </TableHeaderCell>
                      <TableHeaderCell scope="col" className="whitespace-nowrap text-right">
                        <Text type="label" weight="semibold">Managed Patients</Text>
                      </TableHeaderCell>
                      <TableHeaderCell scope="col" className="whitespace-nowrap text-right">
                        <Text type="label" weight="semibold">Action</Text>
                      </TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDoctors.map((doc) => (
                      <TableRow
                        key={doc.id}
                        tabIndex={0}
                        role="button"
                        onClick={() => handleSelectDoctor(doc)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            handleSelectDoctor(doc)
                          }
                        }}
                        className="cursor-pointer transition-colors duration-200 hover:bg-hover focus:bg-hover"
                        aria-label={`View managed patients for ${doctorDisplayName(doc.full_name || doc.username)}`}
                      >
                        <TableCell>
                          <HStack gap={3} vAlign="center" className="min-w-0">
                            <VStack
                              gap={0}
                              className="h-10 w-10 shrink-0 items-center justify-center border border-border bg-surface font-semibold text-accent"
                              aria-hidden="true"
                            >
                              {clinicianInitials(doc)}
                            </VStack>
                            <VStack gap={0.5} className="min-w-0">
                              <Text weight="semibold" color="primary" className="truncate">
                                {doctorDisplayName(doc.full_name || doc.username)}
                              </Text>
                              <Text type="supporting" color="secondary" className="truncate">{doc.email}</Text>
                              <Text type="supporting" color="accent" className="truncate">
                                {doc.role === 'clinician' ? 'Clinician' : 'Doctor'}
                              </Text>
                            </VStack>
                          </HStack>
                        </TableCell>
                        <TableCell>
                          <Text type="supporting" color="secondary" className="truncate">
                            {doc.department || 'General Neurology'}
                          </Text>
                        </TableCell>
                        <TableCell>
                          <Text type="supporting" color="secondary" className="truncate">
                            {doc.institution || 'Unknown Institution'}
                          </Text>
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-foreground">
                          {doc.patient_count ?? 0}
                        </TableCell>
                        <TableCell className="text-right">
                          <HStack gap={1} vAlign="center" className="text-accent">
                            <Text type="supporting" weight="semibold" className="whitespace-nowrap">
                              View Managed Patients
                            </Text>
                            <ChevronRight size={14} />
                          </HStack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </AstryxTable>
              </AstryxCard>
            ) : (
              <AstryxCard padding={6} elevation="none" className="border border-border bg-card text-center">
                <Text type="body" color="secondary">No clinicians match your search criteria.</Text>
              </AstryxCard>
            )}
          </VStack>
        </Enter>
      )}

      {/* Selected doctor assignment roster */}
      <Drawer
        isOpen={Boolean(selectedDoctor)}
        onOpenChange={(open) => { if (!open) setSelectedDoctor(null) }}
        label="Patient Assignment Roster"
        side="end"
        width="36rem"
        padding={5}
      >
        <VStack gap={0} className="min-h-full">
          <HStack gap={4} justify="between" vAlign="start" className="border-b border-border pb-4">
            <HStack gap={3} vAlign="start" className="min-w-0">
              <VStack
                gap={0}
                className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-lg font-semibold text-accent"
                aria-hidden="true"
              >
                {selectedDoctor && clinicianInitials(selectedDoctor)}
              </VStack>
              <VStack gap={0.5} className="min-w-0">
                <Heading level={2} className="font-editorial text-xl leading-tight text-foreground">
                  Patient Assignment Roster
                </Heading>
                <Text type="body" weight="semibold" color="secondary" className="truncate">
                  {doctorDisplayName(selectedDoctor?.full_name || selectedDoctor?.username)}
                  {selectedDoctor?.department ? ` · ${selectedDoctor.department}` : ''}
                </Text>
                <Text type="code" className="text-subtle">
                  {selectedDoctor?.institution} (ID: {selectedDoctor?.id})
                </Text>
              </VStack>
            </HStack>
            <AstryxButton
              variant="secondary"
              size="sm"
              isIconOnly
              label="Close panel"
              tooltip="Close panel"
              icon={<X size={16} />}
              onClick={() => setSelectedDoctor(null)}
            />
          </HStack>

          <VStack gap={2} className="flex-1 py-5">
            {loadingPatients ? (
              <SectionSkeleton rows={3} />
            ) : doctorPatients.length === 0 ? (
              <VStack gap={2} align="center" className="py-20 text-center">
                <Users size={32} className="text-subtle" aria-hidden="true" />
                <VStack gap={0.5}>
                  <Heading level={3} className="font-editorial text-lg text-foreground">
                    No assigned patients found
                  </Heading>
                  <Text type="supporting" color="secondary">
                    This clinician has not registered or been assigned any patient profiles yet.
                  </Text>
                </VStack>
              </VStack>
            ) : (
              <VStack gap={0} className="divide-y divide-border">
                {doctorPatients.map((pat) => (
                  <VStack key={pat.patient_id} gap={3} padding={4}>
                    <HStack gap={2} justify="between" vAlign="start">
                      <VStack gap={0.5} className="min-w-0">
                        <Text weight="semibold" color="primary" className="truncate">{pat.name}</Text>
                        <Text type="code" className="text-subtle">
                          ID: {pat.patient_id} · Registered {new Date(pat.created_at || Date.now()).toLocaleDateString()}
                        </Text>
                      </VStack>
                      <AstryxButton
                        variant="secondary"
                        size="sm"
                        isIconOnly
                        label={`View clinical history for ${pat.name}`}
                        tooltip="View longitudinal clinical workspace"
                        icon={<ExternalLink size={14} />}
                        onClick={() => {
                          setSelectedDoctor(null)
                          navigate(`/history/${pat.patient_id}`)
                        }}
                      />
                    </HStack>

                    <Grid columns={3} gap={3}>
                      <VStack gap={0.5}>
                        <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                          Demographics
                        </Text>
                        <Text type="supporting" weight="semibold" color="primary">
                          {pat.age} yrs · {pat.sex}
                        </Text>
                      </VStack>
                      <VStack gap={0.5}>
                        <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                          Education
                        </Text>
                        <Text type="supporting" weight="semibold" color="primary">
                          {pat.education_years} Years
                        </Text>
                      </VStack>
                      <VStack gap={0.5}>
                        <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                          Care Status
                        </Text>
                        <HStack gap={0}>
                          <Badge variant={patientStageVariant(pat.latest_stage)}>
                            {pat.latest_stage || 'Normal'}
                          </Badge>
                        </HStack>
                      </VStack>
                    </Grid>
                  </VStack>
                ))}
              </VStack>
            )}
          </VStack>

          <HStack gap={3} justify="between" vAlign="center" className="border-t border-border pt-4">
            <Text type="body" weight="semibold" color="secondary">
              Total Patients: {doctorPatients.length}
            </Text>
            <AstryxButton
              variant="primary"
              size="sm"
              label="Manage Registry"
              endContent={<ArrowRight size={13} />}
              onClick={() => {
                const statePayload = { doctorFilter: selectedDoctor.id }
                setSelectedDoctor(null)
                navigate('/admin/panel', { state: statePayload })
              }}
            />
          </HStack>
        </VStack>
      </Drawer>
    </VStack>
  )
}
