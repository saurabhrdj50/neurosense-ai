import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Plus, RefreshCw, ChevronRight, CheckCircle2,
  ArrowUpDown, ChevronUp, ChevronDown, Users, FileText, HeartPulse, CalendarClock, Sparkles,
  Activity, Brain, Mic, ClipboardCheck, ShieldAlert, Clock3
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge';
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner';
import { Card as AstryxCard } from '@astryxdesign/core/Card';
import {
  Table as AstryxTable, TableHeader, TableBody, TableRow, TableCell, TableHeaderCell,
} from '@astryxdesign/core/Table';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import Button from '../../shared/components/ui/Button';
import Badge from '../../shared/components/ui/Badge';
import { Skeleton } from '../../shared/components/ui/Skeleton';
import {
  CountUp, StaggerGrid, StaggerCell, Magnetic, useReducedMotionPref,
} from '../../shared/motion';
import { patientsApi } from '../patients/api/patientsApi';
import { historyApi } from '../history/api/historyApi';
import { useAuth } from '../../providers/AuthProvider';
import {
  getRiskLevel,
  getAnalysisStage,
  getAnalysisConfidence,
  formatTimeAgo
} from '../../shared/utils/clinicalMappers';

/* Chart palette is token-backed: Recharts accepts CSS variables in SVG paint
   attributes, so light/dark themes stay in sync without hardcoded hex values. */
const CHART_COLORS = {
  Normal: 'rgb(var(--accent))',
  Mild: 'rgb(var(--warning))',
  AD: 'rgb(var(--danger))',
  Unknown: 'rgb(var(--foreground-subtle))',
};

const SWATCH_CLASSES = {
  Normal: 'bg-accent',
  'Mild (MCI)': 'bg-warning',
  "Alzheimer's (AD)": 'bg-danger',
  Unknown: 'bg-subtle',
};

const RISK_BADGE_VARIANT = {
  Low: 'low',
  Medium: 'moderate',
  High: 'high',
  Critical: 'critical',
  Unknown: 'neutral',
};

/* Motion wrappers around Astryx layout primitives: layout stays token-driven,
   motion only supplies a short, stable entrance choreography. */
const MotionVStack = motion.create(VStack);
const EASE = [0.16, 1, 0.3, 1];

function Enter({ children, delay = 0, className = '', y = 10 }) {
  const reduced = useReducedMotionPref();
  return (
    <MotionVStack
      gap={0}
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  );
}

/* ─── Clinical Tooltip (tokenized surfaces and swatches) ─────────────────── */
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <AstryxCard padding={2} elevation="none" className="w-40 border border-border bg-card">
      <VStack gap={1.5}>
        <Text
          type="label"
          weight="semibold"
          className="border-b border-border pb-1 font-mono uppercase tracking-widest text-subtle"
        >
          {label}
        </Text>
        {payload.map((p) => (
          <HStack key={p.name} gap={2} justify="between" vAlign="center">
            <HStack gap={1.5} vAlign="center" className="min-w-0">
              <VStack
                gap={0}
                className={`h-2 w-2 shrink-0 ${SWATCH_CLASSES[p.name] || 'bg-subtle'}`}
                aria-hidden="true"
              />
              <Text type="supporting" color="secondary" className="truncate">{p.name}</Text>
            </HStack>
            <Text type="code" weight="bold" color="primary">{p.value}</Text>
          </HStack>
        ))}
      </VStack>
    </AstryxCard>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const reducedMotion = useReducedMotionPref();
  // Server state via TanStack Query; derived metrics are a pure computation
  // over the two cached datasets. Query errors are NOT swallowed here —
  // failures surface in the error banner below. Keys are namespaced so the
  // dashboard's payload shape never collides with PatientsPage's under the
  // same cache entry (prefix invalidation via ['patients'] still matches).
  const patientsQuery = useQuery({
    queryKey: ['patients', 'dashboard'],
    queryFn: () => patientsApi.getAll(),
  });
  const analysesQuery = useQuery({
    queryKey: ['analyses', 'dashboard'],
    queryFn: () => historyApi.getAllAnalyses(),
  });
  const patients = useMemo(() => patientsQuery.data?.patients || [], [patientsQuery.data]);
  // API-reported total, not the (row-capped) array length.
  const patientsTotal = patientsQuery.data?.total ?? patients.length;
  const analyses = useMemo(() => analysesQuery.data?.analyses || [], [analysesQuery.data]);
  const analysesTotal = analysesQuery.data?.total ?? analyses.length;
  const analysesTruncated = Boolean(analysesQuery.data?.truncated);
  const refreshing = patientsQuery.isFetching || analysesQuery.isFetching;
  const ready = !patientsQuery.isLoading && !analysesQuery.isLoading;
  const lastRefreshed = useMemo(() => {
    const ts = Math.max(patientsQuery.dataUpdatedAt || 0, analysesQuery.dataUpdatedAt || 0);
    return ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [patientsQuery.dataUpdatedAt, analysesQuery.dataUpdatedAt]);
  const fetchDashboardData = useMemo(() => {
    return () => {
      patientsQuery.refetch();
      analysesQuery.refetch();
    };
  }, [patientsQuery, analysesQuery]);

  /* Sort States for Clinical Tables */
  const [recentSort, setRecentSort] = useState({ key: 'time', dir: 'desc' });
  const [prioritySort, setPrioritySort] = useState({ key: 'conf', dir: 'desc' });

  const [fetchError, setFetchError] = useState(null);

  // Derive a visible error from query failures (both failed → hard error).
  useEffect(() => {
    const failed = [patientsQuery.error, analysesQuery.error].filter(Boolean);
    if (failed.length === 2) setFetchError('Could not load dashboard data (patients and analyses).');
    else if (failed.length === 1) setFetchError('Some dashboard data failed to load.');
    else setFetchError(null);
  }, [patientsQuery.error, analysesQuery.error]);

  // Pure computation over the cached datasets — no fetching, no setState.
  const derived = useMemo(() => {
    // 3-stage cohort buckets mirroring the 3-class MRI model (CN / MCI / AD).
    // Legacy 4-stage labels from older records fold into their nearest bucket.
    const riskCounts = { Normal: 0, Mild: 0, AD: 0, Unknown: 0 };
      analyses.forEach((a) => {
        const stage = getAnalysisStage(a).toLowerCase();
        if (stage.includes('non') || stage.includes('cognitively normal') || stage === 'cn'
            || stage.includes('normal cognition')) riskCounts.Normal++;
        else if (stage.includes('mild') || stage.includes('mci')) riskCounts.Mild++;
        else if (stage.includes('moderate') || stage.includes('severe')
            || stage.includes('alzheimer') || stage === 'ad') riskCounts.AD++;
        else riskCounts.Unknown++;
      });

      const totalRisk = riskCounts.Normal + riskCounts.Mild + riskCounts.AD + riskCounts.Unknown;
      const distribution = totalRisk > 0 ? [
        { name: 'Normal', value: Math.round((riskCounts.Normal / totalRisk) * 100), count: riskCounts.Normal, color: CHART_COLORS.Normal },
        { name: 'Mild (MCI)', value: Math.round((riskCounts.Mild / totalRisk) * 100), count: riskCounts.Mild, color: CHART_COLORS.Mild },
        { name: "Alzheimer's (AD)", value: Math.round((riskCounts.AD / totalRisk) * 100), count: riskCounts.AD, color: CHART_COLORS.AD },
        ...(riskCounts.Unknown > 0 ? [{ name: 'Unknown', value: Math.round((riskCounts.Unknown / totalRisk) * 100), count: riskCounts.Unknown, color: CHART_COLORS.Unknown }] : []),
      ] : [];

      const toRow = (a) => {
        const mri = a.mri ?? a.results?.mri;
        const cognitive = a.cognitive ?? a.results?.cognitive;
        const speech = a.sentiment ?? a.speech ?? a.results?.sentiment ?? a.results?.speech;
        const riskProfile = a.risk_profile ?? a.results?.risk_profile;
        const modalities = [
          { key: 'mri', label: 'MRI', present: Boolean(mri && (mri.prediction || mri.stage || mri.error === undefined)) },
          { key: 'cognitive', label: 'Cognitive', present: Boolean(cognitive && (cognitive.mmse != null || cognitive.cognitive_score != null || cognitive.risk_score != null)) },
          { key: 'speech', label: 'Speech', present: Boolean(speech && (speech.transcription || speech.risk_score != null || speech.sentiment_label)) },
          { key: 'risk', label: 'Risk', present: Boolean(riskProfile && (riskProfile.risk_score != null || riskProfile.risk_level || riskProfile.factors)) },
        ];
        return {
          id: a.id || a.analysis_id || a.session_id || `${a.patient_info?.patient_id || a.patient_id || 'P'}-${a.created_at || ''}`,
          sessionId: a.session_id || a.id || a.analysis_id || null,
          patientId: a.patient_info?.patient_id || a.patient_id || null,
          name: a.patient_info?.name || a.patient_name || a.name || 'Unknown Patient',
          stage: getAnalysisStage(a),
          risk: getRiskLevel(getAnalysisStage(a)),
          time: formatTimeAgo(a.created_at),
          timestamp: a.created_at ? new Date(a.created_at).getTime() : 0,
          date: a.created_at ? new Date(a.created_at).toLocaleDateString() : 'Today',
          conf: Math.round(getAnalysisConfidence(a)),
          modalities,
          modalityCount: modalities.filter(m => m.present).length,
        };
      };

      const recent = analyses.slice(0, 6).map(toRow);

      const priorityAll = analyses
        .filter((a) => ['High', 'Medium'].includes(getRiskLevel(getAnalysisStage(a))))
        .map(toRow);
      const priority = priorityAll.slice(0, 5);

      // Wall-clock-relative by design: the trend window and 24h KPI are
      // anchored to "now" and recompute whenever the data refreshes.
      // eslint-disable-next-line react-hooks/purity
      const nowTs = Date.now();
      const monthKeys = Array.from({ length: 6 }, (_, i) => {
        const date = new Date(nowTs);
        date.setMonth(date.getMonth() - (5 - i));
        return {
          key: `${date.getFullYear()}-${date.getMonth()}`,
          label: date.toLocaleDateString('en-US', { month: 'short' }),
        };
      });
      const monthlyData = monthKeys.map(({ key, label }) => ({ key, month: label, normal: 0, mild: 0, ad: 0 }));
      analyses.forEach((a) => {
        const stage = getAnalysisStage(a).toLowerCase();
        const date = new Date(a.created_at || nowTs);
        const monthIdx = monthKeys.findIndex((m) => m.key === `${date.getFullYear()}-${date.getMonth()}`);
        if (monthIdx >= 0 && monthIdx < 6) {
          if (stage.includes('non') || stage.includes('cognitively normal') || stage === 'cn'
              || stage.includes('normal cognition')) monthlyData[monthIdx].normal++;
          else if (stage.includes('mild') || stage.includes('mci')) monthlyData[monthIdx].mild++;
          else if (stage.includes('moderate') || stage.includes('severe')
              || stage.includes('alzheimer') || stage === 'ad') monthlyData[monthIdx].ad++;
        }
      });
      const hasTrendData = monthlyData.some((m) => m.normal > 0 || m.mild > 0 || m.ad > 0);

      const nextBestAction = (() => {
        if (priorityAll[0]?.patientId) {
          return {
            eyebrow: 'Next best action',
            title: `Review ${priorityAll[0].name}`,
            body: `${priorityAll[0].stage} flagged as ${priorityAll[0].risk.toLowerCase()} priority. Review the dossier and confirm next clinical steps.`,
            cta: 'Open dossier',
            onClick: () => navigate(`/history/${priorityAll[0].patientId}`),
            icon: ShieldAlert,
            tone: 'risk',
          };
        }
        if (patients.length === 0) {
          return {
            eyebrow: 'Next best action',
            title: 'Register your first patient',
            body: 'Start the clinical workspace by adding a patient profile or loading the sample case.',
            cta: 'Add patient',
            onClick: () => navigate('/patients', { state: { openAddModal: true } }),
            icon: Users,
            tone: 'accent',
          };
        }
        return {
          eyebrow: 'Next best action',
          title: 'Start a new assessment',
          body: 'No priority cases require immediate review. Continue building longitudinal evidence with a new assessment.',
          cta: 'New assessment',
          onClick: () => navigate('/analysis'),
          icon: Sparkles,
          tone: 'accent',
        };
      })();

      return {
        stats: {
          totalPatients: patientsTotal,
          totalAnalyses: analysesTotal,
          highRiskCount: priorityAll.length,
          recentActivity: analyses.filter((a) => {
            const created = new Date(a.created_at);
            const dayAgo = new Date(nowTs - 24 * 60 * 60 * 1000);
            return created > dayAgo;
          }).length,
        },
        truncatedFeed: analysesTruncated,
        riskDistribution: distribution,
        recentAnalyses: recent,
        priorityAnalyses: priority,
        priorityTotal: priorityAll.length,
        nextBestAction,
        trendData: hasTrendData ? monthlyData : [],
      };
  }, [analyses, analysesTotal, analysesTruncated, patientsTotal, navigate, patients.length]);

  const { stats, truncatedFeed, riskDistribution, recentAnalyses, priorityAnalyses, priorityTotal, nextBestAction, trendData } = derived;
  const topPriority = priorityAnalyses[0];

  /* Sorted Datasets */
  const sortedRecentAnalyses = useMemo(() => {
    return [...recentAnalyses].sort((a, b) => {
      let aVal = a[recentSort.key]
      let bVal = b[recentSort.key]
      if (recentSort.key === 'time') { aVal = a.timestamp; bVal = b.timestamp; }
      if (aVal < bVal) return recentSort.dir === 'asc' ? -1 : 1
      if (aVal > bVal) return recentSort.dir === 'asc' ? 1 : -1
      return 0
    })
  }, [recentAnalyses, recentSort])

  const sortedPriorityAnalyses = useMemo(() => {
    return [...priorityAnalyses].sort((a, b) => {
      let aVal = a[prioritySort.key]
      let bVal = b[prioritySort.key]
      if (prioritySort.key === 'time') { aVal = a.timestamp; bVal = b.timestamp; }
      if (aVal < bVal) return prioritySort.dir === 'asc' ? -1 : 1
      if (aVal > bVal) return prioritySort.dir === 'asc' ? 1 : -1
      return 0
    })
  }, [priorityAnalyses, prioritySort])

  const handleSortToggle = (table, key) => {
    if (table === 'recent') {
      setRecentSort(prev => ({
        key,
        dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc'
      }))
    } else {
      setPrioritySort(prev => ({
        key,
        dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc'
      }))
    }
  }

  const renderSortIcon = (currentSort, key) => {
    if (currentSort.key !== key) return <ArrowUpDown size={11} className="shrink-0 text-subtle opacity-60" />
    return currentSort.dir === 'asc'
      ? <ChevronUp size={12} className="shrink-0 text-accent" />
      : <ChevronDown size={12} className="shrink-0 text-accent" />
  }

  // Time-of-day greeting — wall-clock by design; re-evaluated on data refresh
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';

  }, []);
  const displayName = user?.full_name || user?.username || 'Doctor';

  return (
    <VStack as="section" gap={5} className="mx-auto max-w-7xl pb-8">
      {/* ── Editorial masthead ─────────────────────────────────────────── */}
      <Enter delay={0}>
        <VStack gap={4} className="border-b border-border pb-5">
          <HStack gap={4} justify="between" vAlign="end" wrap="wrap">
            <VStack gap={1}>
              <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-accent">
                Clinical Overview
              </Text>
              <Heading
                level={1}
                className="font-editorial text-3xl leading-tight tracking-tight text-foreground sm:text-4xl"
              >
                {greeting}, {displayName}
              </Heading>
              <Text type="body" color="secondary">
                {user?.institution ? `${user.institution} · ` : ''}Patient assessments, follow-up priorities, and longitudinal trends ·{' '}
                <Text type="code" className="text-subtle">Synced {lastRefreshed}</Text>
              </Text>
            </VStack>

            <HStack gap={2} wrap="wrap" className="shrink-0">
              <AstryxButton
                variant="secondary"
                size="md"
                isIconOnly
                isLoading={refreshing}
                label="Refresh Data"
                tooltip="Refresh Data"
                icon={<RefreshCw size={16} />}
                onClick={fetchDashboardData}
              />
              <AstryxButton
                variant="secondary"
                size="md"
                label="Patients"
                onClick={() => navigate('/patients')}
              />
              <HStack gap={0} data-tour="new-assessment">
                <AstryxButton
                  variant="primary"
                  size="md"
                  label="New assessment"
                  icon={<Plus size={16} />}
                  onClick={() => navigate('/analysis')}
                />
              </HStack>
            </HStack>
          </HStack>
        </VStack>
      </Enter>

      {/* ── First-Run Onboarding: empty registry gets a path forward ─────── */}
      {/* Suppressed while a fetch failed — "your registry is empty" would be
          a lie when the data simply didn't load. */}
      {ready && patients.length === 0 && !fetchError && (
        <Enter delay={0.06}>
          <AstryxCard padding={6} elevation="none" className="border border-border bg-card text-center">
            <StaggerGrid className="space-y-4">
              <StaggerCell>
                <VStack
                  gap={0}
                  className="mx-auto h-14 w-14 items-center justify-center border border-border bg-surface text-accent"
                  aria-hidden="true"
                >
                  <Users size={26} />
                </VStack>
              </StaggerCell>
              <StaggerCell>
                <Heading level={2} className="font-editorial text-2xl leading-tight text-foreground">
                  Welcome, {displayName.split(' ')[0]} — let's set up your workspace
                </Heading>
                <Text type="body" color="secondary" className="mx-auto mt-2 max-w-md">
                  Your patient registry is empty. Register your first patient, or load a fully
                  pre-filled sample case to explore the assessment workflow end-to-end.
                </Text>
              </StaggerCell>
              <StaggerCell>
                <HStack gap={2} justify="center" wrap="wrap">
                  <AstryxButton
                    variant="primary"
                    size="md"
                    label="Register First Patient"
                    icon={<Plus size={16} />}
                    onClick={() => navigate('/patients', { state: { openAddModal: true } })}
                  />
                  <AstryxButton
                    variant="secondary"
                    size="md"
                    label="Load Sample Case"
                    icon={<Sparkles size={16} />}
                    onClick={() => navigate('/analysis', { state: { loadSample: true } })}
                  />
                  <AstryxButton
                    variant="ghost"
                    size="md"
                    label="Start an Assessment"
                    endContent={<ArrowRight size={16} />}
                    onClick={() => navigate('/analysis')}
                  />
                </HStack>
              </StaggerCell>
            </StaggerGrid>
          </AstryxCard>
        </Enter>
      )}

      {/* ── Data Load Error Banner ───────────────────────────────────────── */}
      {fetchError && (
        <AstryxBanner
          status="error"
          role="alert"
          title={`${fetchError} Values shown below may be incomplete.`}
          endContent={
            <AstryxButton
              variant="secondary"
              size="sm"
              label="Retry"
              isLoading={refreshing}
              icon={<RefreshCw size={14} />}
              onClick={fetchDashboardData}
            />
          }
        />
      )}

      {/* ── Review queue + next action ───────────────────────────────────── */}
      <Enter delay={0.08} className="order-2">
        <Grid columns={{ minWidth: 320, max: 3 }} gap={4}>
          <AstryxCard padding={0} elevation="none" className="overflow-hidden border border-risk-high-border bg-card lg:col-span-2" aria-label="Priority review queue">
            <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-risk-high-border bg-risk-high-bg/60 px-5 py-4">
              <HStack gap={3} vAlign="center" className="min-w-0">
                <VStack gap={0} className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-risk-high-border bg-card text-risk-high">
                  <AlertTriangle size={18} aria-hidden="true" />
                </VStack>
                <VStack gap={0.5} className="min-w-0">
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-risk-high">Clinical review queue</Text>
                  <Heading level={2} className="font-editorial text-xl leading-tight text-foreground">
                    Patients needing review ({priorityTotal})
                  </Heading>
                </VStack>
              </HStack>
              {priorityTotal > 0 && (
                <AstryxButton variant="ghost" size="sm" label="View patients" endContent={<ArrowRight size={15} />} onClick={() => navigate('/patients')} className="text-risk-high" />
              )}
            </HStack>

            {topPriority && (
              <VStack gap={4} padding={5} className="border-b border-border bg-gradient-to-br from-risk-high-bg/40 via-card to-card">
                <HStack gap={4} justify="between" vAlign="start" wrap="wrap">
                  <VStack gap={1} className="min-w-0">
                    <HStack gap={2} wrap="wrap" vAlign="center">
                      <Badge variant={RISK_BADGE_VARIANT[topPriority.risk] || 'neutral'}>{topPriority.risk} priority</Badge>
                      <Text type="code" className="text-subtle">{topPriority.patientId || 'Unassigned ID'}</Text>
                    </HStack>
                    <Heading level={3} className="font-editorial text-2xl leading-tight text-foreground">{topPriority.name}</Heading>
                    <Text type="body" color="secondary">
                      {topPriority.stage} · AI confidence {topPriority.conf > 0 ? `${topPriority.conf}%` : 'N/A'} <Text as="span" type="supporting" className="text-subtle">(uncalibrated)</Text>
                    </Text>
                    <Text type="supporting" color="secondary">Last evaluated {topPriority.time}. Decision support only — confirm with clinical judgment.</Text>
                  </VStack>
                  <HStack gap={2} wrap="wrap">
                    <AstryxButton variant="secondary" size="sm" label="Open dossier" icon={<ChevronRight size={14} />} onClick={() => topPriority.patientId && navigate(`/history/${topPriority.patientId}`)} />
                    <AstryxButton variant="primary" size="sm" label="Review report" icon={<FileText size={14} />} onClick={() => topPriority.sessionId ? navigate(`/results/${topPriority.sessionId}`) : topPriority.patientId && navigate(`/history/${topPriority.patientId}`)} />
                  </HStack>
                </HStack>
                <HStack gap={2} wrap="wrap">
                  {topPriority.modalities.map((m) => (
                    <HStack key={m.key} gap={1.5} vAlign="center" className={`rounded-full border px-2.5 py-1 ${m.present ? 'border-accent/20 bg-accent-muted/40 text-accent' : 'border-border bg-surface-secondary text-subtle'}`}>
                      {m.key === 'mri' && <Brain size={12} aria-hidden="true" />}
                      {m.key === 'cognitive' && <ClipboardCheck size={12} aria-hidden="true" />}
                      {m.key === 'speech' && <Mic size={12} aria-hidden="true" />}
                      {m.key === 'risk' && <ShieldAlert size={12} aria-hidden="true" />}
                      <Text type="label" weight="semibold" className="text-[11px]">{m.label}</Text>
                    </HStack>
                  ))}
                </HStack>
              </VStack>
            )}

            {priorityAnalyses.length > 0 ? (
              <AstryxTable hasHover dividers="rows" density="compact" aria-label="Priority clinical cohort">
                <TableHeader>
                  <TableRow isHeaderRow>
                    <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('priority', 'name')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Patient</Text>{renderSortIcon(prioritySort, 'name')}</button></TableHeaderCell>
                    <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('priority', 'stage')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Classification</Text>{renderSortIcon(prioritySort, 'stage')}</button></TableHeaderCell>
                    <TableHeaderCell scope="col" className="text-right"><button type="button" onClick={() => handleSortToggle('priority', 'conf')} className="flex w-full items-center justify-end gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Confidence</Text>{renderSortIcon(prioritySort, 'conf')}</button></TableHeaderCell>
                    <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('priority', 'time')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Evaluated</Text>{renderSortIcon(prioritySort, 'time')}</button></TableHeaderCell>
                    <TableHeaderCell scope="col" className="text-right"><Text type="label" weight="semibold">Action</Text></TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPriorityAnalyses.map((item) => (
                    <TableRow key={item.id} tabIndex={0} role="button" onClick={() => { if (item.patientId) navigate(`/history/${item.patientId}`) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (item.patientId) navigate(`/history/${item.patientId}`) } }} className="cursor-pointer transition-colors duration-200 hover:bg-risk-high-bg/40 focus:bg-risk-high-bg/40" aria-label={`Open history dossier for patient ${item.name}`}>
                      <TableCell>
                        <VStack gap={0.5}>
                          <Text weight="semibold" color="primary">{item.name}</Text>
                          <Text type="supporting" className="font-mono text-subtle">{item.patientId || '—'}</Text>
                        </VStack>
                      </TableCell>
                      <TableCell><HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold" className="text-risk-high">{item.stage}</Text><Badge variant={RISK_BADGE_VARIANT[item.risk] || 'neutral'}>{item.risk}</Badge></HStack></TableCell>
                      <TableCell className="text-right font-mono font-semibold text-foreground">{item.conf > 0 ? `${item.conf}%` : 'N/A'}</TableCell>
                      <TableCell className="text-subtle">{item.time}</TableCell>
                      <TableCell className="text-right"><HStack gap={1} vAlign="center" className="justify-end text-risk-high"><Text type="supporting" weight="semibold">Review dossier</Text><ChevronRight size={14} /></HStack></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </AstryxTable>
            ) : (
              <HStack gap={2} justify="center" vAlign="center" className="px-4 py-10">
                <CheckCircle2 size={18} className="shrink-0 text-success" aria-hidden="true" />
                <Text type="body" color="secondary">No active patients currently require priority follow-up intervention.</Text>
              </HStack>
            )}
          </AstryxCard>

          <AstryxCard padding={5} elevation="none" className="surface-luminous h-full border border-border bg-card">
            <VStack gap={4} className="h-full justify-between">
              <VStack gap={3}>
                <HStack gap={2} vAlign="center">
                  <VStack gap={0} className={`h-10 w-10 items-center justify-center rounded-xl border ${nextBestAction.tone === 'risk' ? 'border-risk-high-border bg-risk-high-bg text-risk-high' : 'border-accent/20 bg-accent-muted text-accent'}`}>
                    <nextBestAction.icon size={18} aria-hidden="true" />
                  </VStack>
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-muted">{nextBestAction.eyebrow}</Text>
                </HStack>
                <Heading level={3} className="font-editorial text-2xl leading-tight text-foreground">{nextBestAction.title}</Heading>
                <Text type="body" color="secondary">{nextBestAction.body}</Text>
              </VStack>
              <VStack gap={3}>
                <VStack gap={2} className="rounded-xl border border-border bg-surface-secondary/50 p-3">
                  <HStack gap={2} vAlign="center"><Clock3 size={14} className="text-subtle" /><Text type="supporting" color="secondary">Review queue: {priorityTotal} case{priorityTotal === 1 ? '' : 's'}</Text></HStack>
                  <HStack gap={2} vAlign="center"><Activity size={14} className="text-subtle" /><Text type="supporting" color="secondary">24h evaluations: {stats.recentActivity}</Text></HStack>
                </VStack>
                <Magnetic>
                  <AstryxButton variant="primary" size="md" label={nextBestAction.cta} endContent={<ArrowRight size={15} />} onClick={nextBestAction.onClick} className="w-full" />
                </Magnetic>
              </VStack>
            </VStack>
          </AstryxCard>
        </Grid>
      </Enter>

      {/* ── KPI strip: quiet hairline surfaces ─────────────────────────── */}
      <StaggerGrid className="order-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Patients', value: stats.totalPatients, sub: 'Active registry', icon: Users, iconClass: 'text-accent', badge: null },
          { label: 'Evaluations Run', value: stats.totalAnalyses, sub: 'Full multimodal runs', icon: FileText, iconClass: 'text-accent', badge: null },
          { label: 'Priority Triage', value: stats.highRiskCount, sub: stats.highRiskCount > 0 ? 'Requires immediate review' : 'All clear', icon: HeartPulse, iconClass: stats.highRiskCount > 0 ? 'text-risk-high' : 'text-accent', badge: stats.highRiskCount > 0 ? 'High Risk' : null },
          { label: '24h New Cases', value: stats.recentActivity, sub: 'Recent evaluations', icon: CalendarClock, iconClass: 'text-warning', badge: null },
        ].map((kpi, idx) => (
          <StaggerCell key={idx}>
            <AstryxCard padding={4} elevation="none" className="surface-luminous tactile-lift h-full border border-border bg-card hover:border-accent/30">
              <VStack gap={4} className="h-full justify-between">
                <HStack gap={2} justify="between" vAlign="center">
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-muted">{kpi.label}</Text>
                  <kpi.icon size={18} className={kpi.iconClass} aria-hidden="true" />
                </HStack>
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center">
                    <Text type="display-2" className="font-editorial text-3xl leading-none tabular-nums text-foreground">
                      {ready ? <CountUp value={kpi.value} duration={0.3} /> : <Skeleton width={64} height={34} rounded={8} />}
                    </Text>
                    {kpi.badge && <AstryxBadge variant="error" label={kpi.badge} />}
                  </HStack>
                  <Text type="supporting" color={idx === 2 && stats.highRiskCount > 0 ? 'secondary' : 'accent'}>
                    {kpi.sub}
                  </Text>
                </VStack>
              </VStack>
            </AstryxCard>
          </StaggerCell>
        ))}
      </StaggerGrid>

      {/* ── Compact analytics: disciplined panels, tokenized data ink ───── */}
      <Enter delay={0.14} className="order-4">
        <Grid columns={{ minWidth: 320, max: 3 }} gap={4}>
          {/* Longitudinal Progression Area Chart */}
          <VStack gap={0} className="lg:col-span-2">
            <AstryxCard padding={5} elevation="none" className="h-full border border-border bg-card">
              <VStack gap={4} className="h-full justify-between">
                <VStack gap={3}>
                  <HStack gap={3} justify="between" vAlign="start" wrap="wrap">
                    <VStack gap={0.5}>
                      <Heading level={3} className="font-editorial text-xl leading-tight text-foreground">
                        Diagnostic Progression Trajectories
                      </Heading>
                      <Text type="supporting" color="secondary">Cohort progression trends with multi-modal agreement</Text>
                    </VStack>
                    <Text type="code" className="whitespace-nowrap border border-border bg-surface px-3 py-1 text-subtle">
                      6-Month Window
                    </Text>
                  </HStack>

                  {trendData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={180}>
                      <AreaChart data={trendData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradNormal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_COLORS.Normal} stopOpacity={0.28} />
                            <stop offset="100%" stopColor={CHART_COLORS.Normal} stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="gradMild" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_COLORS.Mild} stopOpacity={0.28} />
                            <stop offset="100%" stopColor={CHART_COLORS.Mild} stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="gradModerate" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_COLORS.AD} stopOpacity={0.28} />
                            <stop offset="100%" stopColor={CHART_COLORS.AD} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                        <XAxis
                          dataKey="month"
                          tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip content={<ChartTooltip />} />
                        <Area type="monotone" dataKey="normal" name="Normal" stroke={CHART_COLORS.Normal} strokeWidth={2} fill="url(#gradNormal)" isAnimationActive={!reducedMotion} animationDuration={350} animationEasing="ease-out" />
                        <Area type="monotone" dataKey="mild" name="Mild (MCI)" stroke={CHART_COLORS.Mild} strokeWidth={2} fill="url(#gradMild)" isAnimationActive={!reducedMotion} animationDuration={350} animationEasing="ease-out" animationBegin={80} />
                        <Area type="monotone" dataKey="ad" name="Alzheimer's (AD)" stroke={CHART_COLORS.AD} strokeWidth={2} fill="url(#gradModerate)" isAnimationActive={!reducedMotion} animationDuration={350} animationEasing="ease-out" animationBegin={160} />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <HStack justify="center" className="py-10">
                      <Text type="body" color="secondary">No trend data available</Text>
                    </HStack>
                  )}
                </VStack>

                <HStack gap={4} justify="between" wrap="wrap" className="border-t border-border pt-3">
                  <HStack gap={4} wrap="wrap">
                    {[
                      { label: 'Typical (CN)', swatch: 'bg-accent' },
                      { label: 'Mild Changes (MCI)', swatch: 'bg-warning' },
                      { label: 'Notable (AD)', swatch: 'bg-danger' },
                    ].map((series) => (
                      <HStack key={series.label} gap={1.5} vAlign="center">
                        <VStack gap={0} className={`h-2.5 w-2.5 rounded-full ${series.swatch}`} aria-hidden="true" />
                        <Text type="supporting" color="secondary">{series.label}</Text>
                      </HStack>
                    ))}
                  </HStack>
                  <Text type="label" className="font-mono text-subtle">Tri-modal concordance tracking active</Text>
                </HStack>
              </VStack>
            </AstryxCard>
          </VStack>

          {/* Stage Spectrum Pie Chart */}
          <AstryxCard padding={5} elevation="none" className="h-full border border-border bg-card">
            <VStack gap={3} className="h-full justify-between">
              <Heading level={3} className="font-editorial text-xl leading-tight text-foreground">Cohort Risk Spectrum</Heading>

              {riskDistribution.length > 0 ? (
                <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
                  <VStack gap={0} className="h-32 w-32 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={riskDistribution}
                          cx="50%"
                          cy="50%"
                          innerRadius={32}
                          outerRadius={60}
                          dataKey="value"
                          strokeWidth={0}
                          isAnimationActive={!reducedMotion}
                          animationDuration={350}
                          animationEasing="ease-out"
                          animationBegin={60}
                        >
                          {riskDistribution.map((d, i) => (
                            <Cell key={i} fill={d.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </VStack>

                  <VStack gap={2} className="min-w-0 flex-1">
                    {riskDistribution.map((d) => (
                      <HStack key={d.name} gap={2} justify="between" vAlign="center">
                        <HStack gap={1.5} vAlign="center" className="min-w-0">
                          <VStack
                            gap={0}
                            className={`h-2.5 w-2.5 shrink-0 ${SWATCH_CLASSES[d.name] || 'bg-subtle'}`}
                            aria-hidden="true"
                          />
                          <Text type="supporting" color="secondary" className="truncate">{d.name}</Text>
                        </HStack>
                        <Text type="code" weight="semibold" color="primary" className="shrink-0 whitespace-nowrap">
                          {d.value}% ({d.count})
                        </Text>
                      </HStack>
                    ))}
                  </VStack>
                </HStack>
              ) : (
                <HStack justify="center" className="py-10">
                  <Text type="body" color="secondary">No distribution data</Text>
                </HStack>
              )}
            </VStack>
          </AstryxCard>
        </Grid>
      </Enter>

      {/* ── Recent Assessments (Structured Data Table) ───────────────────── */}
      <Enter delay={0.2} className="order-1">
        <AstryxCard padding={0} elevation="none" className="overflow-hidden border border-border bg-card" aria-label="Recent Patient Assessments">
          <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-border px-5 py-3.5">
            <VStack gap={0.5}>
              <Heading level={3} className="font-editorial text-xl leading-tight text-foreground">Recent assessment activity ({recentAnalyses.length})</Heading>
              <Text type="supporting" color="secondary">Latest evaluations with modality coverage and quick review actions.</Text>
            </VStack>
            <HStack gap={3} vAlign="center" wrap="wrap">
              {truncatedFeed && <Text type="supporting" className="text-subtle">KPIs &amp; charts cover the latest 1,000 sessions</Text>}
              <AstryxButton variant="ghost" size="sm" label="View all patients" endContent={<ArrowRight size={15} />} onClick={() => navigate('/patients')} />
            </HStack>
          </HStack>

          {recentAnalyses.length > 0 ? (
            <AstryxTable hasHover dividers="rows" density="compact" aria-label="Recent patient assessments">
              <TableHeader>
                <TableRow isHeaderRow>
                  <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('recent', 'name')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Patient</Text>{renderSortIcon(recentSort, 'name')}</button></TableHeaderCell>
                  <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('recent', 'stage')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Classification</Text>{renderSortIcon(recentSort, 'stage')}</button></TableHeaderCell>
                  <TableHeaderCell scope="col"><Text type="label" weight="semibold">Coverage</Text></TableHeaderCell>
                  <TableHeaderCell scope="col" className="text-right"><button type="button" onClick={() => handleSortToggle('recent', 'conf')} className="flex w-full items-center justify-end gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Confidence</Text>{renderSortIcon(recentSort, 'conf')}</button></TableHeaderCell>
                  <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('recent', 'risk')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Risk</Text>{renderSortIcon(recentSort, 'risk')}</button></TableHeaderCell>
                  <TableHeaderCell scope="col"><button type="button" onClick={() => handleSortToggle('recent', 'time')} className="flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground"><Text type="label" weight="semibold">Evaluated</Text>{renderSortIcon(recentSort, 'time')}</button></TableHeaderCell>
                  <TableHeaderCell scope="col" className="text-right"><Text type="label" weight="semibold">Action</Text></TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRecentAnalyses.map((item) => (
                  <TableRow key={item.id} tabIndex={0} role="button" onClick={() => { if (item.patientId) navigate(`/history/${item.patientId}`) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (item.patientId) navigate(`/history/${item.patientId}`) } }} className="cursor-pointer transition-colors duration-200 hover:bg-hover focus:bg-hover" aria-label={`Open history dossier for patient ${item.name}`}>
                    <TableCell>
                      <VStack gap={0.5}>
                        <Text weight="semibold" color="primary">{item.name}</Text>
                        <Text type="supporting" className="font-mono text-subtle">{item.patientId || '—'}</Text>
                      </VStack>
                    </TableCell>
                    <TableCell><Text color="secondary">{item.stage}</Text></TableCell>
                    <TableCell>
                      <HStack gap={1} wrap="wrap">
                        {item.modalities.map((m) => (
                          <Text key={m.key} type="label" className={`rounded-md border px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${m.present ? 'border-accent/20 bg-accent-muted/40 text-accent' : 'border-border bg-surface-secondary text-subtle'}`}>{m.label}</Text>
                        ))}
                      </HStack>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-foreground">{item.conf > 0 ? `${item.conf}%` : 'N/A'}</TableCell>
                    <TableCell><Badge variant={RISK_BADGE_VARIANT[item.risk] || 'neutral'}>{item.risk}</Badge></TableCell>
                    <TableCell className="text-subtle">{item.time}</TableCell>
                    <TableCell className="text-right">
                      <AstryxButton variant="ghost" size="sm" label="Review" endContent={<ChevronRight size={14} />} onClick={(e) => { e.stopPropagation(); if (item.sessionId) navigate(`/results/${item.sessionId}`); else if (item.patientId) navigate(`/history/${item.patientId}`); }} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </AstryxTable>
          ) : (
            <VStack gap={3} align="center" className="px-4 py-10 text-center">
              <VStack gap={0} className="h-12 w-12 items-center justify-center border border-border bg-surface text-accent" aria-hidden="true"><FileText size={22} /></VStack>
              <VStack gap={0.5}>
                <Heading level={4} className="font-editorial text-lg text-foreground">No recent assessments</Heading>
                <Text type="supporting" color="secondary">Run a new assessment to see results appear here.</Text>
              </VStack>
              <Button variant="outline" size="sm" icon={Plus} onClick={() => navigate('/analysis')}>Start New Assessment</Button>
            </VStack>
          )}
        </AstryxCard>
      </Enter>
    </VStack>
  );
}
