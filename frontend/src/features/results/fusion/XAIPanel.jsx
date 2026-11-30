import React, { useState } from 'react'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles, Brain, TrendingUp, TrendingDown, Minus,
  ChevronDown, Activity, Zap, Eye, MessageSquare, HeartPulse,
  CheckCircle2, AlertTriangle, Info, ArrowRight
} from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { ProgressBar as AstryxProgressBar } from '@astryxdesign/core/ProgressBar'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionVStack = Motion.create(VStack)

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function modIcon(source = '') {
  const s = source.toLowerCase()
  if (s.includes('mri') || s.includes('neuro')) return Brain
  if (s.includes('cognitive') || s.includes('memory')) return Activity
  if (s.includes('speech') || s.includes('audio') || s.includes('phonet')) return MessageSquare
  if (s.includes('risk') || s.includes('clinical') || s.includes('health')) return HeartPulse
  return Sparkles
}

/* Modality identity is carried by the visible source label; color is a quiet
   token-backed secondary cue instead of a four-color categorical rainbow. */
function modTone(source = '') {
  const s = source.toLowerCase()
  if (s.includes('mri') || s.includes('neuro')) return { chip: 'border-border bg-accent/10 text-accent', border: 'border-border', text: 'text-accent', bar: 'accent' }
  if (s.includes('cognitive') || s.includes('memory')) return { chip: 'border-border bg-info/10 text-info', border: 'border-border', text: 'text-info', bar: 'accent' }
  if (s.includes('speech') || s.includes('audio') || s.includes('phonet')) return { chip: 'border-border bg-warning/10 text-warning', border: 'border-border', text: 'text-warning', bar: 'warning' }
  if (s.includes('risk') || s.includes('clinical') || s.includes('health')) return { chip: 'border-border bg-risk-high-bg text-risk-high', border: 'border-risk-high-border', text: 'text-risk-high', bar: 'error' }
  return { chip: 'border-border bg-surface text-muted', border: 'border-border', text: 'text-muted', bar: 'neutral' }
}

function DirectionChip({ direction }) {
  const d = (direction || '').toLowerCase()
  if (d.includes('increase') || d.includes('risk')) {
    return (
      <Text as="span" className="inline-flex items-center gap-1 rounded-full border border-risk-high-border bg-risk-high-bg px-2 py-0.5 text-xs font-semibold text-risk-high">
        <TrendingUp size={9} aria-hidden="true" /> Risk Factor
      </Text>
    )
  }
  if (d.includes('decrease') || d.includes('protect')) {
    return (
      <Text as="span" className="inline-flex items-center gap-1 rounded-full border border-risk-low-border bg-risk-low-bg px-2 py-0.5 text-xs font-semibold text-risk-low">
        <TrendingDown size={9} aria-hidden="true" /> Protective
      </Text>
    )
  }
  return (
    <Text as="span" className="inline-flex items-center gap-1 rounded-full border border-risk-moderate-border bg-risk-moderate-bg px-2 py-0.5 text-xs font-semibold text-risk-moderate">
      <Minus size={9} aria-hidden="true" /> Mixed
    </Text>
  )
}

/* ─── Section A: Factor Attribution Bars ───────────────────────────────── */

function FactorAttributionPanel({ featureAttribution, fusion = {}, mri = {}, results = {} }) {
  const [expanded, setExpanded] = useState(null)
  const reduced = useReducedMotionPref()
  const interactionMotion = reduced ? '' : 'transition-colors duration-200 ease-out'

  let factors = []
  const rawAttrs = featureAttribution || {}
  if (Array.isArray(rawAttrs)) {
    factors = rawAttrs
  } else if (rawAttrs && Array.isArray(rawAttrs.factors)) {
    factors = rawAttrs.factors
  }

  // If featureAttribution is not explicitly provided, synthesize clinical factors from multimodal signals
  if (factors.length === 0) {
    const contributions = fusion?.modality_contributions || {}
    const mriData = mri || results?.mri || {}
    const cog = results?.cognitive || {}
    const speechNlp = results?.audio_transcription || {}
    const sentiment = results?.sentiment || {}
    const risk = results?.risk_profile || {}

    if (mriData?.stage && mriData.stage !== 'Error') {
      const isImpaired = !mriData.stage.toLowerCase().includes('normal') && !mriData.stage.toLowerCase().includes('non')
      factors.push({
        source: 'MRI Scan',
        modality: 'mri',
        feature: `Structural Brain Pattern (${mriData.stage})`,
        importance: Number(contributions.mri || 40.0),
        direction: isImpaired ? 'Risk Factor' : 'Protective',
        rationale: `Deep neural network feature representation of cortical and hippocampal structures indicating ${mriData.stage}.`,
        value: `${mriData.stage} (${Number(mriData.confidence || 0).toFixed(1)}% model certainty)`,
      })
    }

    if (cog.composite_score !== undefined) {
      const score = Number(cog.composite_score)
      factors.push({
        source: 'Cognitive',
        modality: 'cognitive',
        feature: 'Cognitive Screening Composite',
        importance: Number(contributions.cognitive || 25.0),
        direction: score < 70 ? 'Risk Factor' : 'Protective',
        rationale: 'Standardized questionnaire testing multi-domain cognitive faculties including orientation, memory, and task execution.',
        value: `${score}/100 score`,
      })
    }

    if (speechNlp.dementia_probability !== undefined && speechNlp.dementia_probability !== null) {
      const p = Number(speechNlp.dementia_probability)
      factors.push({
        source: 'Speech & Language',
        modality: 'speech',
        feature: 'Speech NLP Linguistic Classifier',
        importance: Number(contributions.sentiment || contributions.speech || 20.0),
        direction: p >= 0.5 ? 'Risk Factor' : 'Protective',
        rationale: 'Language model analysis of transcribed speech evaluating syntactic complexity, hesitation, and semantic coherence.',
        value: `P(dementia) = ${p.toFixed(2)}`,
      })
    } else if (sentiment?.cognitive_marker_count) {
      factors.push({
        source: 'Speech & Language',
        modality: 'speech',
        feature: 'Acoustic & Lexical Markers',
        importance: Number(contributions.sentiment || 20.0),
        direction: sentiment.cognitive_marker_count > 2 ? 'Risk Factor' : 'Protective',
        rationale: 'Acoustic pause rate, pitch variability, and hesitation marker analysis extracted from patient voice recording.',
        value: `${sentiment.cognitive_marker_count} markers detected`,
      })
    }

    if (risk.overall_risk_score !== undefined) {
      const score = Number(risk.overall_risk_score)
      factors.push({
        source: 'Clinical Risk',
        modality: 'risk',
        feature: 'Clinical Risk Factor Profile',
        importance: Number(contributions.risk || 15.0),
        direction: score > 35 ? 'Risk Factor' : 'Protective',
        rationale: 'Cardiovascular, lifestyle, and demographic risk factors evaluated against clinical dementia progression thresholds.',
        value: `${score}/100 cumulative risk (${risk.risk_label || 'Evaluated'})`,
      })
    }
  }

  if (factors.length === 0) {
    return (
      <HStack gap={2} padding={4} className="rounded-xl border border-border bg-surface text-muted">
        <Info size={14} aria-hidden="true" className="shrink-0 text-accent" />
        <Text type="supporting">No clinical evidence modalities completed yet. Complete an assessment to see multimodal attribution.</Text>
      </HStack>
    )
  }

  const maxImp = Math.max(...factors.map(f => parseFloat(f.importance || f.weight || 0)))

  return (
    <VStack gap={3}>
      {factors.slice(0, 8).map((f, idx) => {
        const source = f.source || f.modality || 'Multimodal'
        const feature = f.feature || f.name || 'Clinical Signal'
        const importance = parseFloat(f.importance ?? f.weight ?? 0)
        const tone = modTone(source)
        const Icon = modIcon(source)
        const isOpen = expanded === idx

        return (
          <MotionVStack
            key={idx}
            role="button"
            tabIndex={0}
            aria-expanded={isOpen}
            aria-label={`${feature}: ${importance.toFixed(1)}% importance, ${f.direction}. Press Enter or Space to toggle details.`}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                setExpanded(isOpen ? null : idx)
              }
            }}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduced ? 0 : idx * 0.04, duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
            onClick={() => setExpanded(isOpen ? null : idx)}
            gap={0}
            className={`cursor-pointer overflow-hidden rounded-xl border ${interactionMotion} focus-visible:outline-2 focus-visible:outline-accent ${
              isOpen ? `${tone.chip}` : 'border-border bg-surface hover:border-border-strong'
            }`}
          >
            {/* Row header */}
            <HStack gap={3} padding={4}>
              <VStack
                gap={0}
                hAlign="center"
                vAlign="center"
                className={`h-8 w-8 shrink-0 rounded-lg border ${tone.chip}`}
              >
                <Icon size={14} aria-hidden="true" />
              </VStack>

              <VStack gap={0} className="min-w-0 flex-1">
                <HStack gap={2} justify="between" wrap="wrap" className="mb-1.5">
                  <Text type="supporting" className="truncate font-semibold text-foreground">{feature}</Text>
                  <HStack gap={1.5} className="shrink-0">
                    <DirectionChip direction={f.direction} />
                    <Text as="span" className={`font-mono text-xs font-bold ${tone.text}`}>
                      {importance.toFixed(1)}%
                    </Text>
                  </HStack>
                </HStack>
                <AstryxProgressBar
                  label={`${feature} contribution: ${importance.toFixed(1)}%`}
                  value={importance}
                  max={maxImp > 0 ? maxImp : 100}
                  isLabelHidden
                  variant={tone.bar}
                />
                <Text as="span" className={`mt-0.5 text-xs font-semibold ${tone.text}`}>{source}</Text>
              </VStack>

              <MotionVStack
                gap={0}
                animate={{ rotate: isOpen ? 180 : 0 }}
                transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                className="shrink-0 text-muted"
              >
                <ChevronDown size={14} aria-hidden="true" />
              </MotionVStack>
            </HStack>

            {/* Expanded rationale */}
            <AnimatePresence>
              {isOpen && (
                <MotionVStack
                  gap={0}
                  initial={reduced ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <VStack
                    gap={0}
                    paddingInline={4}
                    paddingBlockStart={1}
                    paddingBlockEnd={4}
                    className={`border-t ${tone.border}`}
                  >
                    <Text type="supporting" className="leading-relaxed text-foreground">
                      {f.rationale || 'This feature contributed to the final diagnostic assessment based on its measured deviation from normative reference values.'}
                    </Text>
                    {f.value !== undefined && f.value !== null && (
                      <Text as="span" className={`mt-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${tone.chip}`}>
                        <Zap size={9} aria-hidden="true" /> Observed Value: {String(f.value)}
                      </Text>
                    )}
                  </VStack>
                </MotionVStack>
              )}
            </AnimatePresence>
          </MotionVStack>
        )
      })}
    </VStack>
  )
}

/* ─── Section B: Grad-CAM Brain Activation Map ──────────────────────────── */

function GradCAMPanel({ mri }) {
  const gradcamImage = mri?.gradcam_image_base64 || mri?.gradcam_image
  const heatmapLayer = mri?.gradcam_heatmap
  const originalImage = mri?.mri_image
  const interactive = Boolean(heatmapLayer && originalImage)

  // 'overlay' blends the transparent heat layer over the original scan with a
  // live opacity slider; 'heatmap' and 'original' show the raw layers.
  const [view, setView] = useState('overlay')
  const [opacity, setOpacity] = useState(55)

  const explanation = mri?.heatmap_explanation || 'Warmer (red/orange) regions indicate areas where the model placed the most attention when classifying this scan. Cooler (blue) regions had minimal influence on the decision.'
  const stage = mri?.stage || 'Unknown'
  const confidence = parseFloat(mri?.confidence || 0)

  /* Labelled token swatches replace the decorative rainbow heat-scale; the
     real heatmap images and their native colors are left untouched. */
  const colorLegend = [
    { tone: 'bg-danger', label: 'High Activation', desc: 'Strongest influence on model decision' },
    { tone: 'bg-warning', label: 'Moderate-High', desc: 'Significant activation region' },
    { tone: 'bg-warning/60', label: 'Moderate', desc: 'Secondary influence area' },
    { tone: 'bg-accent', label: 'Low', desc: 'Minimal influence' },
    { tone: 'bg-border', label: 'Inactive', desc: 'No decision influence' },
  ]

  const VIEW_MODES = interactive
    ? [
        { id: 'overlay', label: 'Overlay' },
        { id: 'heatmap', label: 'Heatmap' },
        { id: 'original', label: 'Original' },
      ]
    : []

  return (
    <VStack gap={4}>
      {gradcamImage ? (
        <Grid columns={{ minWidth: 320, max: 3 }} gap={4}>
          {/* Heatmap Image */}
          <VStack gap={2} className="sm:col-span-2">
            <HStack gap={2} justify="between" wrap="wrap">
              <HStack gap={1.5}>
                <Eye size={11} aria-hidden="true" className="text-accent" />
                <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
                  Grad-CAM Activation Overlay
                </Text>
              </HStack>
              {interactive && (
                <HStack
                  gap={0.5}
                  padding={0.5}
                  role="group"
                  aria-label="Grad-CAM view mode"
                  className="rounded-lg border border-border bg-surface"
                >
                  {VIEW_MODES.map((m) => (
                    <AstryxButton
                      key={m.id}
                      label={m.label}
                      size="sm"
                      variant={view === m.id ? 'primary' : 'ghost'}
                      aria-pressed={view === m.id}
                      onClick={() => setView(m.id)}
                    />
                  ))}
                </HStack>
              )}
            </HStack>

            <VStack
              gap={0}
              hAlign="center"
              vAlign="center"
              className="relative overflow-hidden rounded-xl border border-border bg-surface"
            >
              {interactive && view !== 'heatmap' && (
                <img
                  src={`data:image/png;base64,${originalImage}`}
                  alt="Original MRI scan"
                  className="max-h-72 w-full object-contain"
                />
              )}
              {/* Genuine dynamic image opacity: the heat layer tracks the slider. */}
              {interactive && view !== 'original' && (
                <img
                  src={`data:image/png;base64,${heatmapLayer}`}
                  alt="Grad-CAM activation heatmap layer"
                  className={view === 'overlay'
                    ? 'absolute inset-0 h-full w-full object-contain'
                    : 'max-h-72 w-full object-contain'}
                  style={view === 'overlay' ? { opacity: opacity / 100 } : undefined}
                />
              )}
              {!interactive && (
                <img
                  src={`data:image/png;base64,${gradcamImage}`}
                  alt="Grad-CAM brain activation heatmap"
                  className="max-h-72 w-full object-contain"
                />
              )}

              {/* Opacity slider (overlay mode only) */}
              {interactive && view === 'overlay' && (
                <VStack
                  gap={2}
                  padding={3}
                  className="absolute inset-x-0 bottom-0 border-t border-border bg-card/95"
                >
                  <HStack gap={2}>
                    <Text type="label" weight="semibold" className="shrink-0 uppercase tracking-wider text-muted">
                      Heat intensity
                    </Text>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={opacity}
                      aria-label="Heatmap overlay opacity"
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-accent"
                    />
                    <Text as="span" className="w-9 shrink-0 text-right font-mono text-xs font-bold text-accent">
                      {opacity}%
                    </Text>
                  </HStack>
                </VStack>
              )}

              {/* Badges overlay */}
              <VStack gap={1} className="absolute left-3 top-3">
                <Text as="span" className="rounded-full border border-border bg-card/95 px-2 py-0.5 text-xs font-semibold text-accent">
                  {mri?.model || 'ResNet-50'} · Layer4
                </Text>
                <Text as="span" className="rounded-full border border-border bg-card/95 px-2 py-0.5 text-xs font-semibold text-success">
                  {confidence.toFixed(1)}% Confidence
                </Text>
              </VStack>
              {(!interactive || view !== 'overlay') && (
                <HStack
                  gap={1}
                  paddingInline={3}
                  paddingBlock={2}
                  className="absolute inset-x-0 bottom-0 border-t border-border bg-card/95"
                >
                  <Text type="supporting" className="font-semibold text-foreground">Prediction: </Text>
                  <Text as="span" className="text-accent">{stage}</Text>
                </HStack>
              )}
            </VStack>
          </VStack>

          {/* Color Legend + Explanation */}
          <VStack gap={3}>
            <VStack gap={1.5}>
              <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
                Activation Legend
              </Text>
              {colorLegend.map(item => (
                <HStack key={item.label} gap={2}>
                  <VStack gap={0} className={`h-3.5 w-3.5 shrink-0 rounded-sm border border-border ${item.tone}`} />
                  <VStack gap={0} className="min-w-0">
                    <Text as="span" className="block text-xs font-semibold text-foreground">{item.label}</Text>
                    <Text as="span" className="block truncate text-xs text-muted">{item.desc}</Text>
                  </VStack>
                </HStack>
              ))}
            </VStack>

            <VStack gap={1.5} padding={3} className="rounded-xl border border-border bg-surface">
              <HStack gap={1}>
                <Info size={10} aria-hidden="true" className="text-accent" />
                <Text type="label" weight="semibold" className="uppercase tracking-wider text-foreground">
                  How to Read This
                </Text>
              </HStack>
              <Text type="supporting" className="leading-relaxed text-muted">{explanation}</Text>
              {interactive && (
                <Text type="supporting" className="leading-relaxed text-muted">
                  Switch between Overlay, Heatmap and Original, and drag the heat-intensity slider to inspect how much the model relied on each region.
                </Text>
              )}
            </VStack>

            {/* Anatomical Context Reference */}
            <VStack gap={2} padding={3} className="rounded-xl border border-border bg-surface">
              <HStack gap={1.5}>
                <Brain size={12} aria-hidden="true" className="text-accent" />
                <Text type="label" weight="semibold" className="uppercase tracking-wider text-accent">
                  Anatomical Regions of Clinical Interest
                </Text>
              </HStack>
              <VStack gap={1.5}>
                <Text type="supporting" className="leading-relaxed text-muted">
                  <Text as="span" weight="bold" className="text-foreground">Hippocampus &amp; Medial Temporal:</Text> Primary center for memory consolidation. High activation indicates focal atrophy patterns.
                </Text>
                <Text type="supporting" className="leading-relaxed text-muted">
                  <Text as="span" weight="bold" className="text-foreground">Lateral Ventricles:</Text> Fluid spaces that enlarge compensatory to surrounding gray matter changes.
                </Text>
                <Text type="supporting" className="leading-relaxed text-muted">
                  <Text as="span" weight="bold" className="text-foreground">Temporoparietal Cortex:</Text> Governs word retrieval, language fluency, and spatial reasoning.
                </Text>
              </VStack>
            </VStack>
          </VStack>
        </Grid>
      ) : (
        <VStack gap={3} hAlign="center" vAlign="center" padding={8} className="rounded-xl border border-border bg-surface text-center">
          <VStack gap={0} hAlign="center" vAlign="center" className="h-14 w-14 rounded-2xl border border-border bg-surface text-accent">
            <Brain size={24} aria-hidden="true" />
          </VStack>
          <VStack gap={0}>
            <Text type="body" weight="semibold" className="text-foreground">Grad-CAM Not Available</Text>
            <Text type="supporting" className="mt-1 max-w-xs text-muted">
              Grad-CAM heatmap is generated only when an MRI image is uploaded. Upload a brain scan in the analysis to see which brain regions the model focused on.
            </Text>
          </VStack>
        </VStack>
      )}

      {/* Decision Summary from model */}
      {mri?.decision_summary && (
        <VStack gap={1} padding={3} className="rounded-xl border border-border bg-surface">
          <HStack gap={1.5}>
            <Sparkles size={10} aria-hidden="true" className="text-accent" />
            <Text type="label" weight="semibold" className="uppercase tracking-wider text-accent">
              Model Decision Summary
            </Text>
          </HStack>
          <Text type="supporting" className="leading-relaxed text-foreground">{mri.decision_summary}</Text>
        </VStack>
      )}
    </VStack>
  )
}

/* ─── Section C: Decision Narrative ─────────────────────────────────────── */

function extractText(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (typeof val === 'object') {
    return val.description || val.summary || val.status || JSON.stringify(val)
  }
  return String(val)
}

function DecisionNarrativePanel({ aiExplanation, mri, fusion }) {
  const reduced = useReducedMotionPref()
  const steps = []

  // Step 1: MRI
  const mriExp = aiExplanation?.mri_explanation
  if (mriExp) {
    steps.push({
      num: 1,
      label: 'MRI Classifier Output',
      icon: Brain,
      tone: 'text-accent',
      text: extractText(mriExp),
    })
  }

  // Step 2: Cognitive
  const cogExp = aiExplanation?.cognitive_explanation
  if (cogExp) {
    steps.push({
      num: 2,
      label: 'Cognitive Screening Composite',
      icon: Activity,
      tone: 'text-info',
      text: extractText(cogExp),
    })
  }

  // Step 3: Speech
  const speechExp = aiExplanation?.sentiment_explanation
  if (speechExp) {
    const isSpeechFused = fusion?.active_modalities?.includes('sentiment') || fusion?.active_modalities?.includes('speech')
    steps.push({
      num: 3,
      label: isSpeechFused ? 'Speech NLP & Acoustic Biomarkers (Fused)' : 'Speech & Language Analysis',
      icon: MessageSquare,
      tone: 'text-warning',
      text: extractText(speechExp),
    })
  }

  // Step 4: Risk
  const riskExp = aiExplanation?.risk_factors
  if (typeof riskExp === 'string' && riskExp) {
    steps.push({
      num: 4,
      label: 'Clinical Risk Factors',
      icon: HeartPulse,
      tone: 'text-risk-high',
      text: riskExp,
    })
  } else if (Array.isArray(riskExp) && riskExp.length > 0) {
    steps.push({
      num: 4,
      label: 'Clinical Risk Factors',
      icon: HeartPulse,
      tone: 'text-risk-high',
      text: `${riskExp.length} clinical risk factor(s) assessed: ${riskExp.slice(0, 3).join(', ')}${riskExp.length > 3 ? ', and more' : ''}.`,
    })
  } else if (riskExp && typeof riskExp === 'object') {
    steps.push({
      num: 4,
      label: 'Clinical Risk Factors',
      icon: HeartPulse,
      tone: 'text-risk-high',
      text: extractText(riskExp),
    })
  }

  // Step 5: Fusion
  const fusionExp = aiExplanation?.fusion_explanation
  if (fusionExp || fusion?.method) {
    steps.push({
      num: steps.length + 1,
      label: 'Hybrid Multimodal Fusion',
      icon: Sparkles,
      tone: 'text-success',
      text: fusion?.summary || extractText(fusionExp) || 'Hybrid attentive evidential fusion consensus reached across active modalities.',
    })
  }

  // Final stage verdict
  const finalStage = fusion?.stage || mri?.stage
  const finalConf = parseFloat(fusion?.confidence || mri?.confidence || 0)
  const overallExp = aiExplanation?.overall_explanation

  if (steps.length === 0 && !overallExp) {
    return (
      <HStack gap={2} padding={4} className="rounded-xl border border-border bg-surface text-muted">
        <Info size={14} aria-hidden="true" className="shrink-0 text-accent" />
        <Text type="supporting">Decision narrative not available. Run the full multimodal analysis to generate a step-by-step explanation.</Text>
      </HStack>
    )
  }

  return (
    <VStack gap={3}>
      {/* Overall Verdict */}
      {(finalStage || overallExp) && (
        <MotionVStack
          gap={1.5}
          padding={4}
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
          className="rounded-xl border border-success/20 bg-success/5"
        >
          <HStack gap={2} justify="between" wrap="wrap">
            <HStack gap={1.5}>
              <CheckCircle2 size={11} aria-hidden="true" />
              <Text type="label" weight="semibold" className="uppercase tracking-wider text-success">
                Backend Output
              </Text>
            </HStack>
            {finalStage && (
              <Text as="span" className="rounded-full border border-success/20 bg-success/10 px-2 py-0.5 font-mono text-xs font-bold text-success">
                {finalStage} · {finalConf.toFixed(1)}% confidence
              </Text>
            )}
          </HStack>
          <Text type="supporting" className="leading-relaxed text-foreground">
            {overallExp || aiExplanation?.summary || `The multimodal analysis reached a consensus of ${finalStage} with ${finalConf.toFixed(1)}% confidence.`}
          </Text>
        </MotionVStack>
      )}

      {/* Step-by-step reasoning */}
      {steps.map((step, idx) => {
        const Icon = step.icon
        return (
          <MotionVStack
            key={idx}
            gap={0}
            padding={3}
            initial={reduced ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduced ? 0 : idx * 0.06, duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
            className="rounded-xl border border-border bg-surface"
          >
            <HStack gap={3} align="start">
              <VStack gap={0} className="shrink-0 items-center">
                <VStack
                  gap={0}
                  hAlign="center"
                  vAlign="center"
                  className={`h-7 w-7 rounded-lg border border-border bg-surface text-xs font-bold ${step.tone}`}
                >
                  {step.num}
                </VStack>
                {idx < steps.length - 1 && (
                  <Divider orientation="vertical" variant="subtle" className="w-px flex-1" />
                )}
              </VStack>

              <VStack gap={1} className="min-w-0 flex-1 pb-1">
                <HStack gap={1.5}>
                  <Icon size={12} aria-hidden="true" className={step.tone} />
                  <Text type="label" weight="semibold" className={`uppercase tracking-wide ${step.tone}`}>{step.label}</Text>
                </HStack>
                <Text type="supporting" className="leading-relaxed text-foreground">{extractText(step.text)}</Text>
              </VStack>
            </HStack>
          </MotionVStack>
        )
      })}

      {/* Key Indicators */}
      {Array.isArray(aiExplanation?.key_indicators) && aiExplanation.key_indicators.length > 0 && (
        <VStack gap={2} padding={3} className="rounded-xl border border-warning/20 bg-warning/5">
          <HStack gap={1.5}>
            <AlertTriangle size={10} aria-hidden="true" className="text-warning" />
            <Text type="label" weight="semibold" className="uppercase tracking-wider text-warning">
              Key Clinical Indicators
            </Text>
          </HStack>
          <VStack as="ul" gap={1}>
            {aiExplanation.key_indicators.slice(0, 6).map((indicator, i) => (
              <HStack as="li" key={i} gap={1.5} align="start">
                <ArrowRight size={10} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
                <Text type="supporting" className="text-foreground">
                  {typeof indicator === 'string' ? indicator : JSON.stringify(indicator)}
                </Text>
              </HStack>
            ))}
          </VStack>
        </VStack>
      )}
    </VStack>
  )
}

/* ─── Main XAI Panel ─────────────────────────────────────────────────────── */

const SECTIONS = [
  { id: 'attribution', label: 'Multimodal Attribution', icon: Activity, desc: 'Modality & clinical feature weighting' },
  { id: 'gradcam',     label: 'Grad-CAM Overlay', icon: Brain,    desc: 'Image regions affecting classification' },
  { id: 'narrative',   label: 'Decision Narrative',  icon: Sparkles,  desc: 'Step-by-step diagnostic reasoning' },
]

export default function XAIPanel({ aiExplanation, mri, fusion, results = {} }) {
  const [activeSection, setActiveSection] = useState('attribution')
  const reduced = useReducedMotionPref()

  const featureAttribution = aiExplanation?.feature_attribution

  return (
    <VStack gap={5}>
      {/* Header */}
      <HStack gap={3} align="start">
        <VStack
          gap={0}
          hAlign="center"
          vAlign="center"
          className="h-10 w-10 shrink-0 rounded-xl border border-border bg-accent/10 text-accent"
        >
          <Sparkles size={18} aria-hidden="true" />
        </VStack>
        <VStack gap={0.5}>
          <Heading level={3} className="font-editorial text-lg text-foreground">
            Diagnostic Explainability &amp; Provenance
          </Heading>
          <Text type="supporting" className="text-muted">
            Hybrid multimodal fusion weights, Grad-CAM visual attention, and clinical decision narrative.
          </Text>
        </VStack>
      </HStack>

      {/* Section selector tabs */}
      <Grid columns={{ minWidth: 200, max: 3 }} gap={2} role="group" aria-label="Explainability sections">
        {SECTIONS.map(s => {
          const Icon = s.icon
          const isActive = activeSection === s.id
          return (
            <AstryxButton
              key={s.id}
              label={s.label}
              type="button"
              variant={isActive ? 'primary' : 'secondary'}
              aria-pressed={isActive}
              onClick={() => setActiveSection(s.id)}
              className="h-auto w-full justify-start py-2 text-left"
            >
              <Text as="span" className="flex w-full items-start gap-3">
                <Icon size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${isActive ? '' : 'text-muted'}`} />
                <Text as="span" className="flex min-w-0 flex-col gap-0.5">
                  <Text as="span" type="supporting" weight="semibold" className={isActive ? '' : 'text-foreground'}>{s.label}</Text>
                  <Text as="span" type="supporting" className="text-muted">{s.desc}</Text>
                </Text>
              </Text>
            </AstryxButton>
          )
        })}
      </Grid>

      {/* Section content */}
      <AnimatePresence mode="wait">
        <MotionVStack
          key={activeSection}
          gap={0}
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }}
        >
          {activeSection === 'attribution' && (
            <FactorAttributionPanel
              featureAttribution={featureAttribution}
              fusion={fusion}
              mri={mri}
              results={results}
            />
          )}
          {activeSection === 'gradcam' && (
            <GradCAMPanel mri={mri} />
          )}
          {activeSection === 'narrative' && (
            <DecisionNarrativePanel
              aiExplanation={aiExplanation}
              mri={mri}
              fusion={fusion}
            />
          )}
        </MotionVStack>
      </AnimatePresence>

      {/* Data quality notice */}
      {aiExplanation?.data_quality && (
        <HStack gap={2} align="start" padding={3} className="rounded-xl border border-border bg-surface">
          <Info size={12} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
          <Text type="supporting" className="leading-relaxed text-muted">
            <Text as="span" weight="semibold" className="text-foreground">Data Quality:</Text>{' '}
            {typeof aiExplanation.data_quality === 'string'
              ? aiExplanation.data_quality
              : Object.entries(aiExplanation.data_quality)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' · ')
            }
          </Text>
        </HStack>
      )}
    </VStack>
  )
}
