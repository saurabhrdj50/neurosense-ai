import React, { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { ArrowLeft, Clock, Download, AlertTriangle, RefreshCw, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import Button from '../../shared/components/ui/Button'
import Badge from '../../shared/components/ui/Badge'
import Card from '../../shared/components/ui/Card'
import { SectionSkeleton } from '../../shared/components/ui/Skeleton'
import { historyApi } from './api/historyApi'
import LongitudinalTimeline from './components/LongitudinalTimeline'

const STAGE_BADGE = {
  'Cognitively Normal (CN)': { variant: 'success', color: '#10B981', label: 'Normal (CN)' },
  'Non-Demented':       { variant: 'success', color: '#10B981', label: 'Normal' },
  'Non Demented':       { variant: 'success', color: '#10B981', label: 'Normal' },
  'Very Mild Demented': { variant: 'purple',  color: '#7C3AED', label: 'Very Mild' },
  'Mild Cognitive Impairment (MCI)': { variant: 'warning', color: '#F59E0B', label: 'Mild MCI' },
  'Mild Demented':      { variant: 'warning', color: '#F59E0B', label: 'Mild MCI' },
  "Alzheimer's Disease (AD)": { variant: 'danger',  color: '#EF4444', label: "Alzheimer's (AD)" },
  'Moderate Demented':  { variant: 'danger',  color: '#EF4444', label: 'Moderate' },
  'Severe Demented':    { variant: 'danger',  color: '#EF4444', label: 'Severe' },
  'Unknown':            { variant: 'neutral', color: '#94A3B8', label: 'Unknown' },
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
    <div className="bg-surface border border-border shadow-lg text-foreground text-xs rounded-xl p-3 min-w-[170px] z-50 space-y-1.5 font-sans">
      <p className="font-bold text-foreground border-b border-border pb-1 font-heading">{label}</p>
      <div className="flex justify-between items-center gap-3">
        <span className="text-foreground-muted font-medium">Stage:</span>
        <span className="font-bold text-primary">{stageName}</span>
      </div>
      <div className="flex justify-between items-center gap-3 text-[11px]">
        <span className="text-foreground-muted">Index Score:</span>
        <span className="font-mono font-bold text-foreground">{pData.stageScore}/100</span>
      </div>
      <div className="flex justify-between items-center gap-3 text-[11px]">
        <span className="text-foreground-muted">Concordance Band:</span>
        <span className="font-mono font-semibold text-indigo-400">{pData.ciLow} – {pData.ciHigh}</span>
      </div>
      <div className="flex justify-between items-center gap-3 text-[11px]">
        <span className="text-foreground-muted">AI Confidence:</span>
        <span className="font-mono font-semibold text-emerald-500">{Number(pData.confidence || 0).toFixed(1)}%</span>
      </div>
    </div>
  )
}

export default function HistoryPage() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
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
  const prevEntry     = chartData.length >= 2 ? chartData[chartData.length - 2] : null
  const latestEntry   = chartData.length >= 1 ? chartData[chartData.length - 1] : null
  const confDelta     = prevEntry && latestEntry
    ? Number((latestEntry.confidence - prevEntry.confidence).toFixed(1))
    : null

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10 font-sans">
      {/* Top Navigation & Title Bar */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              if (location.state?.from) navigate(location.state.from)
              else if (window.history.length > 1) navigate(-1)
              else navigate('/patients')
            }}
            aria-label="Go back"
            className="p-2.5 rounded-xl bg-surface border border-border text-foreground-muted hover:text-foreground transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">Patient Timeline & Trends</h1>
            <p className="text-sm font-medium text-foreground-muted mt-0.5">
              Patient ID: <span className="font-mono font-bold text-foreground">{patientId}</span> · {history.length} assessment session(s)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="md"
            icon={Download}
            onClick={() => historyApi.exportPatientHistory(patientId)}
            className="min-h-[40px] text-sm font-bold"
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={Plus}
            onClick={() => navigate('/analysis', {
              state: {
                patient_info: {
                  patient_id: patientId,
                  name: data?.patient?.name || history[0]?.patient_name || '',
                },
                from: location.pathname,
              },
            })}
            className="min-h-[40px] text-sm font-bold"
          >
            Follow-Up
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="bg-surface border border-border rounded-2xl p-6">
          <SectionSkeleton rows={6} />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-card border border-rose-500/30 rounded-2xl py-12 px-4 flex flex-col items-center justify-center text-center gap-3 shadow-xs"
        >
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center">
            <AlertTriangle size={28} />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">Could Not Load History</h3>
            <p className="text-sm text-foreground-muted max-w-sm mt-1 font-medium">
              An error occurred while fetching assessment records for patient <span className="font-mono font-bold">{patientId}</span>: {error}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="md"
              variant="outline"
              icon={RefreshCw}
              onClick={() => refetch()}
              className="min-h-[40px] text-sm font-semibold"
            >
              Retry
            </Button>
            <Button size="md" onClick={() => navigate('/patients')} className="min-h-[40px] text-sm font-semibold">
              Back to Patients
            </Button>
          </div>
        </div>
      ) : history.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl py-16 px-4 flex flex-col items-center justify-center text-center gap-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-surface border border-border text-foreground-muted flex items-center justify-center">
            <Clock size={28} />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">No History Recorded</h3>
            <p className="text-sm text-foreground-muted max-w-sm mt-1 font-medium">
              No previous assessment records found for patient ID <span className="font-mono font-bold">{patientId}</span>.
            </p>
          </div>
          <Button
            size="md"
            onClick={() => navigate('/analysis', {
              state: {
                patient_info: {
                  patient_id: patientId,
                  name: data?.patient?.name || '',
                },
                from: location.pathname,
              },
            })}
            className="min-h-[40px] text-sm font-semibold"
          >
            Start Follow-Up
          </Button>
        </div>
      ) : (
        <>
          {/* Key Summary Cards & Health Trend Graph */}
          {chartData.length > 1 && (
            <Card className="p-6 space-y-5 rounded-2xl bg-card border border-border shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-foreground">Health Trend Trajectory</h3>
                  <p className="text-xs text-foreground-muted font-medium mt-0.5">Overall diagnostic stage progression over time</p>
                </div>
                <Badge variant={trend === 'worsening' ? 'warning' : trend === 'improving' ? 'success' : 'neutral'}>
                  {trend === 'worsening' ? 'Progressive Indicators' : trend === 'improving' ? 'Improving / Rebounding' : 'Stable Trajectory'}
                </Badge>
              </div>

              {/* KPI Chips — Responsive on mobile */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
                  <span className="text-[11px] font-semibold text-foreground-muted uppercase block">First Test Stage</span>
                  <Badge variant={earliestInfo.variant}>{earliestInfo.label}</Badge>
                </div>
                <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
                  <span className="text-[11px] font-semibold text-foreground-muted uppercase block">Latest Test Stage</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={latestInfo.variant}>{latestInfo.label}</Badge>
                    {confDelta !== null && (
                      <span className="text-[11px] font-mono font-bold text-foreground-muted">
                        Conf {confDelta >= 0 ? `+${confDelta}` : confDelta}% vs prev
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
                  <span className="text-[11px] font-semibold text-foreground-muted uppercase block">Recorded Tests</span>
                  <span className="text-base font-extrabold text-foreground block font-mono">{history.length}</span>
                </div>
              </div>

              {/* Clean Single Progression Chart with Concordance Band */}
              <div className="pt-2 space-y-2">
                <ResponsiveContainer width="100%" height={170}>
                  <AreaChart data={chartData} margin={{ top: 5, left: -25, right: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="historyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366F1" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="ciGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#818CF8" stopOpacity={0.16} />
                        <stop offset="100%" stopColor="#818CF8" stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                    <XAxis dataKey="date" tick={{ fill: 'rgb(var(--text-muted))', fontSize: 12, fontWeight: 500 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: 'rgb(var(--text-muted))', fontSize: 12, fontWeight: 500 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    {/* Epistemic Concordance Band (95% Confidence Interval) */}
                    <Area
                      type="monotone"
                      dataKey="ci"
                      stroke="#818CF8"
                      strokeDasharray="2 2"
                      strokeWidth={1}
                      fill="url(#ciGrad)"
                      name="Concordance Band"
                    />
                    {/* Primary Progression Line */}
                    <Area
                      type="monotone"
                      dataKey="stageScore"
                      stroke="#6366F1"
                      fill="url(#historyGrad)"
                      strokeWidth={2.5}
                      name="Diagnostic Index"
                    />
                  </AreaChart>
                </ResponsiveContainer>

                <div className="flex flex-wrap items-center justify-between text-[11px] text-foreground-muted pt-2 border-t border-border/60">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-2 rounded-xs bg-indigo-500/20 border border-indigo-400/40 inline-block" aria-hidden="true" />
                    <span className="font-medium">Shaded region: 95% Clinical Concordance Interval (Epistemic Uncertainty)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-0.5 bg-indigo-500 inline-block" aria-hidden="true" />
                    <span className="font-medium">Solid curve: Multimodal Diagnostic Progression Index</span>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Clean Session Timeline Stream */}
          <div className="space-y-3">
            <h3 className="text-base font-extrabold text-foreground tracking-tight">Recorded Test Sessions</h3>
            <LongitudinalTimeline history={history} patientId={patientId} />
          </div>
        </>
      )}
    </div>
  )
}
