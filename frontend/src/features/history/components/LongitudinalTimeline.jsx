import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { motion } from 'framer-motion'
import { historyApi } from '../api/historyApi'
import {
  Brain, FileText, ChevronDown, ChevronUp,
  Search, Sparkles, MessageSquare, HeartPulse
} from 'lucide-react'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { List as AstryxList, ListItem as AstryxListItem } from '@astryxdesign/core/List'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import Badge from '../../../shared/components/ui/Badge'
import Button from '../../../shared/components/ui/Button'
import { useReducedMotionPref } from '../../../shared/motion'

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies a short, reduced-motion-aware entrance for expanded details. */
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
  'Unknown':            { label: 'Under Clinical Evaluation', variant: 'neutral' },
}

const MODALITY_FILTERS = [
  { id: 'all', label: 'All Modalities' },
  { id: 'mri', label: 'MRI Scans' },
  { id: 'speech', label: 'Acoustic Speech' },
  { id: 'cognitive', label: 'Cognitive' },
  { id: 'highrisk', label: 'High Risk' },
]

export default function LongitudinalTimeline({ history }) {
  const navigate = useNavigate()
  const reduced = useReducedMotionPref()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedModality, setSelectedModality] = useState('all') // 'all' | 'mri' | 'speech' | 'cognitive' | 'highrisk'
  const [expandedSessions, setExpandedSessions] = useState({})

  // Sort history chronologically (newest first)
  const sortedHistory = useMemo(() => {
    return [...history].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
  }, [history])

  // Filtered history list with modality and keyword filtering
  const filteredHistory = useMemo(() => {
    let list = sortedHistory

    if (selectedModality !== 'all') {
      list = list.filter(session => {
        const results = session.results || {}
        if (selectedModality === 'mri') return Boolean(results.mri)
        if (selectedModality === 'speech') return Boolean(results.speech || results.sentiment)
        if (selectedModality === 'cognitive') return Boolean(results.cognitive)
        if (selectedModality === 'highrisk') {
          const stage = (results.final_stage?.stage || results.mri?.stage || '').toLowerCase()
          return stage.includes('alzheimer') || stage.includes('mild') || stage.includes('ad') || stage.includes('mci')
        }
        return true
      })
    }

    if (!searchQuery.trim()) return list

    const q = searchQuery.toLowerCase()
    return list.filter(session => {
      const stage = session.results?.final_stage?.stage || session.results?.mri?.stage || ''
      const user = session.user_name || ''
      const date = new Date(session.timestamp).toLocaleDateString()
      return stage.toLowerCase().includes(q) || user.toLowerCase().includes(q) || date.includes(q)
    })
  }, [sortedHistory, searchQuery, selectedModality])

  const toggleExpand = (id) => {
    setExpandedSessions(prev => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <VStack gap={4} className="font-sans">
      {/* Search & modality filter bar — a disciplined toolbar, not a card grid */}
      <AstryxCard padding={4} elevation="none" className="border border-border">
        <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
          <HStack gap={0} vAlign="center" className="relative w-full sm:w-80">
            <Search size={16} className="pointer-events-none absolute left-3.5 text-subtle" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search test history by stage, date..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Search test history by stage or date"
              className="w-full rounded-xl border border-border bg-background py-2 pl-10 pr-4 text-sm font-medium text-foreground placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </HStack>

          <HStack gap={1.5} vAlign="center" wrap="wrap" role="group" aria-label="Filter by Modality">
            {MODALITY_FILTERS.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModality(m.id)}
                aria-pressed={selectedModality === m.id}
                className={`min-h-8 shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  selectedModality === m.id
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-surface text-muted hover:text-foreground'
                }`}
              >
                {m.label}
              </button>
            ))}
          </HStack>

          <Text type="label" color="secondary" className="shrink-0">
            Showing <Text weight="bold" className="text-foreground">{filteredHistory.length}</Text> of <Text weight="bold" className="text-foreground">{history.length}</Text> sessions
          </Text>
        </HStack>
      </AstryxCard>

      {/* Session rows — hairline-separated records with expandable snapshots */}
      {filteredHistory.length === 0 ? (
        <AstryxCard padding={8} elevation="none" className="border border-border text-center">
          <Text type="body" color="secondary" justify="center">No test sessions match your search criteria.</Text>
        </AstryxCard>
      ) : (
        <AstryxList density="balanced" hasDividers className="overflow-hidden rounded-2xl border border-border bg-card">
          {filteredHistory.map((session, idx) => {
            const dateObj = new Date(session.timestamp)
            const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            const timeStr = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

            const mri = session.results?.mri || {}
            const cog = session.results?.cognitive || {}
            const speech = session.results?.speech || session.results?.sentiment || {}
            const risk = session.results?.risk_profile || {}

            const rawStage = session.results?.final_stage?.stage || mri.stage || session.final_stage || session.mri_stage || 'Unknown'
            const stageInfo = STAGE_CONFIG[rawStage] || STAGE_CONFIG['Unknown']
            const confidence = Number(
              session.results?.final_stage?.confidence ?? mri.confidence ?? session.final_confidence ?? session.mri_confidence ?? 0
            )
            const cogScore = cog.composite_score ?? session.cognitive_score
            const riskScore = risk.overall_risk_score ?? session.risk_score
            const mriLabel = mri.hippocampalVolume
              ? `${mri.hippocampalVolume} cm³`
              : (mri.stage || session.mri_stage || 'Scan Completed')

            const isExpanded = !!expandedSessions[session.id || idx]

            return (
              <AstryxListItem
                key={session.id || idx}
                itemKey={session.id || idx}
                startContent={
                  <VStack gap={0} className="h-10 w-10 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                    <Brain size={20} aria-hidden="true" />
                  </VStack>
                }
                label={
                  <VStack gap={2} className="min-w-0 py-1">
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Heading level={4} className="font-editorial text-base text-foreground">{dateStr}</Heading>
                      <Badge variant={stageInfo.variant}>{stageInfo.label}</Badge>
                    </HStack>
                    <Text type="supporting" color="secondary">
                      {timeStr} · Evaluated by{' '}
                      <Text weight="semibold" className="text-foreground">{session.user_name || 'Clinical Team'}</Text>
                    </Text>

                    <Grid columns={{ minWidth: 150, max: 4 }} gap={3} className="pt-1">
                      <VStack gap={1} padding={3} className="rounded-xl border border-border bg-surface">
                        <HStack gap={1.5} vAlign="center" className="text-accent">
                          <Brain size={13} aria-hidden="true" />
                          <Text type="label" weight="semibold">Brain Scan (MRI)</Text>
                        </HStack>
                        <Text type="body" weight="bold" className="text-foreground">{mriLabel}</Text>
                      </VStack>

                      <VStack gap={1} padding={3} className="rounded-xl border border-border bg-surface">
                        <HStack gap={1.5} vAlign="center" className="text-warning">
                          <Sparkles size={13} aria-hidden="true" />
                          <Text type="label" weight="semibold">Memory Score</Text>
                        </HStack>
                        <Text type="body" weight="bold" className="text-foreground">
                          {cogScore != null ? `${cogScore}/100` : 'Not assessed'}
                        </Text>
                      </VStack>

                      <VStack gap={1} padding={3} className="rounded-xl border border-border bg-surface">
                        <HStack gap={1.5} vAlign="center" className="text-info">
                          <MessageSquare size={13} aria-hidden="true" />
                          <Text type="label" weight="semibold">Speech Pattern</Text>
                        </HStack>
                        <Text type="body" weight="bold" className="text-foreground">
                          {speech.pause_frequency && speech.pause_frequency !== 'Not available' ? `Pauses: ${speech.pause_frequency}` : (speech.clinical_summary ? 'Transcript available' : (session.sentiment_risk != null ? 'Assessed' : 'Not assessed'))}
                        </Text>
                      </VStack>

                      <VStack gap={1} padding={3} className="rounded-xl border border-border bg-surface">
                        <HStack gap={1.5} vAlign="center" className="text-danger">
                          <HeartPulse size={13} aria-hidden="true" />
                          <Text type="label" weight="semibold">Health Risk</Text>
                        </HStack>
                        <Text type="body" weight="bold" className="text-foreground">
                          {risk.risk_category || (riskScore != null ? `${Math.round(riskScore)}/100` : 'Not Assessed')}
                        </Text>
                      </VStack>
                    </Grid>
                  </VStack>
                }
                description={
                  isExpanded ? (
                    <MotionVStack
                      gap={3}
                      padding={4}
                      initial={reduced ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduced ? 0 : 0.22, ease: EASE }}
                      className="mt-3 rounded-xl border border-border bg-surface"
                    >
                      <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                        <Heading level={5} className="font-editorial text-xs uppercase tracking-wider text-foreground">
                          Detailed Diagnostic Snapshot
                        </Heading>
                        <Text type="label" className="font-mono text-subtle">
                          Session Ref: {session.id ? session.id.slice(0, 8) : idx}
                        </Text>
                      </HStack>
                      <Divider />
                      <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">Memory Center (Hippocampus):</Text>
                          <Text type="body" weight="bold" className="text-foreground">{mri.hippocampalVolume ? `${mri.hippocampalVolume} cm³` : 'Not measured'}</Text>
                        </HStack>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">Total Brain Volume:</Text>
                          <Text type="body" weight="bold" className="text-foreground">{mri.brainVolume ? `${mri.brainVolume} cm³` : 'Not measured'}</Text>
                        </HStack>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">Cognitive Recall Score:</Text>
                          <Text type="body" weight="bold" className="text-foreground">{cog.memory_recall != null ? `${cog.memory_recall}` : (cog.recall ? `${cog.recall}/3` : 'Not assessed')}</Text>
                        </HStack>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">ApoE4 Genetic Indicator:</Text>
                          <Text type="body" weight="bold" className="text-foreground">{risk.genetics?.apoe4 ? 'Present (e3/e4)' : 'Unknown'}</Text>
                        </HStack>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">Uncertainty margin (derived):</Text>
                          <Text type="body" weight="bold" className="font-mono text-accent">±{Math.max(2, Math.round((100 - confidence) * 0.28))}%</Text>
                        </HStack>
                        <HStack gap={2} justify="between" vAlign="center" className="border-b border-border py-1.5">
                          <Text type="supporting" color="secondary">Concordance (heuristic):</Text>
                          <Text type="body" weight="bold" className="font-mono text-success">
                            {confidence >= 80 ? 'High Agreement' : confidence >= 60 ? 'Moderate Concordance' : 'Single-Modality Driven'}
                          </Text>
                        </HStack>
                      </Grid>
                    </MotionVStack>
                  ) : undefined
                }
                endContent={
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <VStack gap={0.5} className="hidden pr-2 text-right sm:block">
                      <HStack gap={1.5} justify="end" vAlign="center">
                        <Text type="body" weight="bold" className="font-mono text-foreground">{confidence.toFixed(1)}%</Text>
                        <Text type="label" className="rounded border border-accent/20 bg-accent/10 px-1.5 py-0.5 font-mono font-bold text-accent">
                          ±{Math.max(2, Math.round((100 - confidence) * 0.28))}% derived
                        </Text>
                      </HStack>
                      <Text type="label" color="secondary" className="uppercase tracking-wider">Confidence (uncalibrated)</Text>
                    </VStack>

                    <Button
                      size="sm"
                      variant="outline"
                      icon={FileText}
                      onClick={async () => {
                        let resolved = session.results || session.full_results || null
                        const sid = session.session_id || session.id
                        if (!resolved && sid) {
                          const tid = toast.loading('Loading report…')
                          try {
                            const detail = await historyApi.getSessionDetail(sid)
                            const obj = detail?.analysis || detail
                            resolved = obj?.results || obj?.full_results || null
                          } catch {
                            toast.dismiss(tid)
                            toast.error('Failed to load report details.')
                            return
                          }
                          toast.dismiss(tid)
                        }
                        navigate(sid ? `/results/${sid}` : '/results', { state: { results: resolved } })
                      }}
                      className="min-h-10 text-xs font-bold"
                    >
                      View Report
                    </Button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(session.id || idx)}
                      title={isExpanded ? 'Hide details' : 'Show details'}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'Hide diagnostic snapshot details' : 'Show diagnostic snapshot details'}
                      className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-border bg-surface text-muted transition-colors duration-150 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </HStack>
                }
              />
            )
          })}
        </AstryxList>
      )}
    </VStack>
  )
}
