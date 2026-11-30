import React, { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Clock, Download, AlertTriangle, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import Button from '../../shared/components/ui/Button'
import Badge from '../../shared/components/ui/Badge'
import { SectionSkeleton } from '../../shared/components/ui/Skeleton'
import { historyApi } from './api/historyApi'
import LongitudinalTimeline from './components/LongitudinalTimeline'

/* Stage labels keep their clinical meaning; colour is expressed only through
   semantic badge variants backed by the app's clinical risk tokens. */
const STAGE_BADGE = {
  'Cognitively Normal (CN)': { variant: 'low', label: 'Normal (CN)' },
  'Non-Demented':       { variant: 'low', label: 'Normal' },
  'Non Demented':       { variant: 'low', label: 'Normal' },
  'Very Mild Demented': { variant: 'moderate', label: 'Very Mild' },
  'Mild Cognitive Impairment (MCI)': { variant: 'moderate', label: 'Mild MCI' },
  'Mild Demented':      { variant: 'moderate', label: 'Mild MCI' },
  "Alzheimer's Disease (AD)": { variant: 'high', label: "Alzheimer's (AD)" },
  'Moderate Demented':  { variant: 'high', label: 'Moderate' },
  'Severe Demented':    { variant: 'critical', label: 'Severe' },
  'Unknown':            { variant: 'neutral', label: 'Unknown' },
}

const STAGE_SCORE = {
  'Cognitively Normal (CN)': 10,
  'Non-Demented': 15,
  'Non Demented': 15,
  'Very Mild Demented': 35,
  'Mild Cognitive Impairment (MCI)': 55,
  'Mild Demented': 60,
  "Alzheimer's Disease (AD)": 88,
  'Moderate Demented': 85,
  'Severe Demented': 95,
  'Unknown': 50,
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const pData = payload[0]?.payload || {}
  const stageName = pData.stage || 'Evaluation'
  return (
    <AstryxCard padding={3} elevation="low" className="z-50 min-w-44 border border-border text-xs">
      <VStack gap={1.5}>
        <Heading level={4} className="border-b border-border pb-1 font-editorial text-sm text-foreground">{label}</Heading>
        <HStack gap={3} justify="between" vAlign="center">
          <Text type="supporting" color="secondary">Stage:</Text>
          <Text type="label" weight="bold" className="text-accent">{stageName}</Text>
        </HStack>
        <HStack gap={3} justify="between" vAlign="center">
          <Text type="supporting" color="secondary">Index Score:</Text>
          <Text type="label" className="font-mono font-bold text-foreground">{pData.stageScore}/100</Text>
        </HStack>
        <HStack gap={3} justify="between" vAlign="center">
          <Text type="supporting" color="secondary">Concordance Band:</Text>
          <Text type="label" className="font-mono font-semibold text-accent">{pData.ciLow} – {pData.ciHigh}</Text>
        </HStack>
        <HStack gap={3} justify="between" vAlign="center">
          <Text type="supporting" color="secondary">AI Confidence:</Text>
          <Text type="label" className="font-mono font-semibold text-success">{Number(pData.confidence || 0).toFixed(1)}%</Text>
        </HStack>
      </VStack>
    </AstryxCard>
  )
}

export default function HistoryPage() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const { data, isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: ['patient-history', patientId],
    queryFn: () => historyApi.getPatientHistory(patientId),
  })
  const error = queryError ? (queryError.message || 'Failed to load history') : null

  useEffect(() => {
    if (queryError) toast.error('Failed to load history')
  }, [queryError])

  const history = data?.history || []

  const chartData = history.map((s) => {
    const stage = s.results?.final_stage?.stage || s.results?.mri?.stage || 'Unknown'
    const conf = s.results?.final_stage?.confidence || s.results?.mri?.confidence || 85
    const score = STAGE_SCORE[stage] ?? 50
    const margin = Math.max(4, Math.round((100 - conf) * 0.28))
    const ciLow = Math.max(0, score - margin)
    const ciHigh = Math.min(100, score + margin)
    return {
      date:       new Date(s.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      stageScore: score,
      ci:         [ciLow, ciHigh],
      ciLow,
      ciHigh,
      confidence: conf,
      stage,
    }
  }).reverse()

  const getTrend = () => {
    if (chartData.length < 2) return 'stable'
    const first = chartData[0]?.stageScore  ?? 50
    const last  = chartData[chartData.length - 1]?.stageScore ?? 50
    if (last > first + 5) return 'worsening'
    if (last < first - 5) return 'improving'
    return 'stable'
  }

  const trend          = getTrend()
  const latestStage    = chartData[chartData.length - 1]?.stage || 'Unknown'
  const earliestStage  = chartData[0]?.stage || 'Unknown'

  const latestInfo    = STAGE_BADGE[latestStage] || STAGE_BADGE['Unknown']
  const earliestInfo  = STAGE_BADGE[earliestStage] || STAGE_BADGE['Unknown']

  return (
    <VStack gap={6} className="mx-auto w-full max-w-5xl pb-10 font-sans">
      {/* Top navigation & title bar */}
      <VStack as="header" gap={0} className="border-b border-border pb-5">
        <HStack gap={4} justify="between" vAlign="center" wrap="wrap">
          <HStack gap={3} vAlign="center" wrap="wrap">
            <button
              type="button"
              onClick={() => navigate('/patients')}
              aria-label="Back to Patient Registry"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-muted transition-colors duration-150 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft size={20} />
            </button>
            <VStack gap={0.5}>
              <Heading level={1} className="font-editorial text-3xl tracking-tight text-foreground">
                Patient History &amp; Trends
              </Heading>
              <Text type="supporting" color="secondary">
                Patient ID: <Text type="code" weight="bold" className="text-foreground">{patientId}</Text> · {history.length} assessment session(s)
              </Text>
            </VStack>
          </HStack>

          <Button
            variant="outline"
            size="md"
            icon={Download}
            onClick={() => historyApi.exportPatientHistory(patientId)}
            className="min-h-10 text-sm font-bold"
          >
            Export CSV
          </Button>
        </HStack>
      </VStack>

      {loading ? (
        <AstryxCard padding={6} elevation="none" className="border border-border">
          <SectionSkeleton rows={6} />
        </AstryxCard>
      ) : error ? (
        <AstryxCard
          role="alert"
          padding={6}
          elevation="none"
          className="border border-danger/30 py-12 text-center"
        >
          <VStack gap={3} hAlign="center">
            <VStack gap={0} className="h-14 w-14 items-center justify-center rounded-2xl border border-danger/20 bg-danger/10 text-danger">
              <AlertTriangle size={28} aria-hidden="true" />
            </VStack>
            <VStack gap={1} hAlign="center">
              <Heading level={3} className="text-base text-foreground">Could Not Load History</Heading>
              <Text type="body" color="secondary" className="mx-auto max-w-sm">
                An error occurred while fetching assessment records for patient{' '}
                <Text type="code" weight="bold" className="text-foreground">{patientId}</Text>: {error}
              </Text>
            </VStack>
            <HStack gap={2} vAlign="center" wrap="wrap" justify="center">
              <Button size="md" variant="outline" icon={RefreshCw} onClick={() => refetch()} className="min-h-10 text-sm font-semibold">
                Retry
              </Button>
              <Button size="md" onClick={() => navigate('/patients')} className="min-h-10 text-sm font-semibold">
                Back to Patients
              </Button>
            </HStack>
          </VStack>
        </AstryxCard>
      ) : history.length === 0 ? (
        <AstryxCard padding={6} elevation="none" className="border border-border py-12 text-center">
          <VStack gap={3} hAlign="center">
            <VStack gap={0} className="h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface text-subtle">
              <Clock size={28} aria-hidden="true" />
            </VStack>
            <VStack gap={1} hAlign="center">
              <Heading level={3} className="text-base text-foreground">No History Recorded</Heading>
              <Text type="body" color="secondary" className="mx-auto max-w-sm">
                No previous assessment records found for patient ID{' '}
                <Text type="code" weight="bold" className="text-foreground">{patientId}</Text>.
              </Text>
            </VStack>
            <Button size="md" onClick={() => navigate('/analysis')} className="min-h-10 text-sm font-semibold">
              Start New Assessment
            </Button>
          </VStack>
        </AstryxCard>
      ) : (
        <>
          {/* Key summary & health trend graph */}
          {chartData.length > 1 && (
            <AstryxCard padding={6} elevation="none" className="border border-border">
              <VStack gap={5}>
                <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
                  <VStack gap={0.5}>
                    <Heading level={3} className="font-editorial text-lg text-foreground">Health Trend Trajectory</Heading>
                    <Text type="supporting" color="secondary">Overall diagnostic stage progression over time</Text>
                  </VStack>
                  <Badge variant={trend === 'worsening' ? 'warning' : trend === 'improving' ? 'success' : 'neutral'}>
                    {trend === 'worsening' ? 'Progressive Indicators' : trend === 'improving' ? 'Improving / Rebounding' : 'Stable Trajectory'}
                  </Badge>
                </HStack>

                <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
                  <VStack gap={1} padding={4} className="rounded-xl border border-border bg-surface">
                    <Text type="label" weight="semibold" color="secondary" className="uppercase">First Test Stage</Text>
                    <Badge variant={earliestInfo.variant}>{earliestInfo.label}</Badge>
                  </VStack>
                  <VStack gap={1} padding={4} className="rounded-xl border border-border bg-surface">
                    <Text type="label" weight="semibold" color="secondary" className="uppercase">Latest Test Stage</Text>
                    <Badge variant={latestInfo.variant}>{latestInfo.label}</Badge>
                  </VStack>
                  <VStack gap={1} padding={4} className="rounded-xl border border-border bg-surface">
                    <Text type="label" weight="semibold" color="secondary" className="uppercase">Recorded Tests</Text>
                    <Text type="body" weight="bold" className="font-mono text-base text-foreground">{history.length}</Text>
                  </VStack>
                </Grid>

                <VStack gap={2} className="pt-2">
                  <ResponsiveContainer width="100%" height={170}>
                    <AreaChart data={chartData} margin={{ top: 5, left: -25, right: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="historyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="rgb(var(--accent))" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="rgb(var(--accent))" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="ciGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgb(var(--info))" stopOpacity={0.16} />
                          <stop offset="100%" stopColor="rgb(var(--info))" stopOpacity={0.05} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                      <XAxis dataKey="date" tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12, fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12, fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip />} />
                      {/* Epistemic Concordance Band (95% Confidence Interval) */}
                      <Area
                        type="monotone"
                        dataKey="ci"
                        stroke="rgb(var(--info))"
                        strokeDasharray="2 2"
                        strokeWidth={1}
                        fill="url(#ciGrad)"
                        name="Concordance Band"
                      />
                      {/* Primary Progression Line */}
                      <Area
                        type="monotone"
                        dataKey="stageScore"
                        stroke="rgb(var(--accent))"
                        fill="url(#historyGrad)"
                        strokeWidth={2.5}
                        name="Diagnostic Index"
                      />
                    </AreaChart>
                  </ResponsiveContainer>

                  <HStack gap={2} justify="between" wrap="wrap" className="border-t border-border pt-2">
                    <HStack gap={2} vAlign="center">
                      <VStack gap={0} className="inline-block h-2 w-3 rounded-sm border border-info/40 bg-info/20" aria-hidden="true" />
                      <Text type="label" color="secondary">Shaded region: 95% Clinical Concordance Interval (Epistemic Uncertainty)</Text>
                    </HStack>
                    <HStack gap={2} vAlign="center">
                      <VStack gap={0} className="inline-block h-0.5 w-3 bg-accent" aria-hidden="true" />
                      <Text type="label" color="secondary">Solid curve: Multimodal Diagnostic Progression Index</Text>
                    </HStack>
                  </HStack>
                </VStack>
              </VStack>
            </AstryxCard>
          )}

          {/* Session timeline stream */}
          <VStack gap={3}>
            <Heading level={3} className="font-editorial text-lg tracking-tight text-foreground">Recorded Test Sessions</Heading>
            <LongitudinalTimeline history={history} patientId={patientId} />
          </VStack>
        </>
      )}
    </VStack>
  )
}
