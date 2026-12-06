import React, { useState } from 'react'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles, Brain, TrendingUp, TrendingDown, Minus,
  Activity, Eye, MessageSquare, HeartPulse,
  Info
} from 'lucide-react'

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function modIcon(source = '') {
  const s = source.toLowerCase()
  if (s.includes('mri') || s.includes('neuro')) return Brain
  if (s.includes('cognitive') || s.includes('memory')) return Activity
  if (s.includes('speech') || s.includes('audio') || s.includes('phonet')) return MessageSquare
  if (s.includes('risk') || s.includes('clinical') || s.includes('health')) return HeartPulse
  return Sparkles
}

function modColor(source = '') {
  const s = source.toLowerCase()
  if (s.includes('mri') || s.includes('neuro')) return { bg: 'bg-indigo-500/10', border: 'border-indigo-500/20', text: 'text-indigo-400', bar: 'bg-indigo-500', hex: '#6366f1' }
  if (s.includes('cognitive') || s.includes('memory')) return { bg: 'bg-cyan-500/10', border: 'border-cyan-500/20', text: 'text-cyan-400', bar: 'bg-cyan-500', hex: '#06b6d4' }
  if (s.includes('speech') || s.includes('audio') || s.includes('phonet')) return { bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400', bar: 'bg-purple-500', hex: '#a855f7' }
  if (s.includes('risk') || s.includes('clinical') || s.includes('health')) return { bg: 'bg-rose-500/10', border: 'border-rose-500/20', text: 'text-rose-400', bar: 'bg-rose-500', hex: '#f43f5e' }
  return { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', bar: 'bg-emerald-500', hex: '#10b981' }
}

function DirectionChip({ direction }) {
  const d = (direction || '').toLowerCase()
  if (d.includes('increase') || d.includes('risk')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
        <TrendingUp size={9} /> Risk Factor
      </span>
    )
  }
  if (d.includes('decrease') || d.includes('protect')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <TrendingDown size={9} /> Protective
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
      <Minus size={9} /> Mixed
    </span>
  )
}

/* ─── Section A: Factor Attribution Bars ───────────────────────────────── */

function FactorAttributionPanel({ featureAttribution, fusion = {}, mri = {}, results = {} }) {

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
        importance: Number(contributions.mri ?? 0),
        direction: isImpaired ? 'Risk Factor' : 'Protective',
        value: `${mriData.stage} (${Number(mriData.confidence || 0).toFixed(1)}% confidence)`,
      })
    }

    if (cog.composite_score !== undefined) {
      const score = Number(cog.composite_score)
      factors.push({
        source: 'Cognitive',
        modality: 'cognitive',
        feature: 'Memory Test Score',
        importance: Number(contributions.cognitive ?? 0),
        direction: score < 70 ? 'Risk Factor' : 'Protective',
        value: `${score}/100`,
      })
    }

    if (speechNlp.dementia_probability !== undefined && speechNlp.dementia_probability !== null) {
      const p = Number(speechNlp.dementia_probability)
      factors.push({
        source: 'Speech & Language',
        modality: 'speech',
        feature: 'Speech Analysis',
        importance: Number(contributions.sentiment ?? contributions.speech ?? 0),
        direction: p >= 0.5 ? 'Risk Factor' : 'Protective',
        value: `${Math.round(p * 100)}% risk signal`,
      })
    } else if (sentiment?.cognitive_marker_count) {
      factors.push({
        source: 'Speech & Language',
        modality: 'speech',
        feature: 'Speech Markers',
        importance: Number(contributions.sentiment ?? 0),
        direction: sentiment.cognitive_marker_count > 2 ? 'Risk Factor' : 'Protective',
        value: `${sentiment.cognitive_marker_count} markers`,
      })
    }

    if (risk.overall_risk_score !== undefined) {
      const score = Number(risk.overall_risk_score)
      factors.push({
        source: 'Clinical Risk',
        modality: 'risk',
        feature: 'Health Risk Score',
        importance: Number(contributions.risk ?? 0),
        direction: score > 35 ? 'Risk Factor' : 'Protective',
        value: `${score}/100`,
      })
    }
  }

  if (factors.length === 0) {
    return (
      <div className="flex items-center gap-2 p-4 rounded-xl border border-border bg-background/50 text-foreground-muted text-xs">
        <Info size={14} className="shrink-0 text-indigo-400" />
        No clinical evidence modalities completed yet. Complete an assessment to see multimodal attribution.
      </div>
    )
  }

  const maxImp = Math.max(...factors.map(f => parseFloat(f.importance || f.weight || 0)))

  return (
    <div className="space-y-2.5">
      {factors.slice(0, 8).map((f, idx) => {
        const source = f.source || f.modality || 'Multimodal'
        const feature = f.feature || f.name || 'Clinical Signal'
        const importance = parseFloat(f.importance ?? f.weight ?? 0)
        const barWidth = maxImp > 0 ? Math.round((importance / maxImp) * 100) : importance
        const colors = modColor(source)
        const Icon = modIcon(source)

        return (
          <Motion.div
            key={idx}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04, duration: 0.3 }}
            className="rounded-xl border border-border bg-background/50 overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${colors.bg} border ${colors.border}`}>
                <Icon size={14} style={{ color: colors.hex }} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-bold text-foreground truncate">
                    {feature}
                    {f.value !== undefined && f.value !== null && (
                      <span className="font-normal text-foreground-muted"> · {String(f.value)}</span>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <DirectionChip direction={f.direction} />
                    <span className={`text-xs font-mono font-extrabold ${colors.text}`}>
                      {importance.toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(importance)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${feature} contribution: ${importance.toFixed(0)}%`}
                  className="w-full bg-border rounded-full h-1.5 overflow-hidden"
                >
                  <Motion.div
                    className={`h-full ${colors.bar} rounded-full`}
                    initial={{ width: 0 }}
                    animate={{ width: `${barWidth}%` }}
                    transition={{ delay: idx * 0.04 + 0.1, duration: 0.6, ease: 'easeOut' }}
                  />
                </div>
              </div>
            </div>
          </Motion.div>
        )
      })}
    </div>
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

  const colorLegend = [
    { color: '#ef4444', label: 'High Activation', desc: 'Strongest influence on model decision' },
    { color: '#f97316', label: 'Moderate-High', desc: 'Significant activation region' },
    { color: '#eab308', label: 'Moderate', desc: 'Secondary influence area' },
    { color: '#22c55e', label: 'Low', desc: 'Minimal influence' },
    { color: '#3b82f6', label: 'Inactive', desc: 'No decision influence' },
  ]

  const VIEW_MODES = interactive
    ? [
        { id: 'overlay', label: 'Overlay' },
        { id: 'heatmap', label: 'Heatmap' },
        { id: 'original', label: 'Original' },
      ]
    : []

  return (
    <div className="space-y-4">
      {gradcamImage ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Heatmap Image */}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider flex items-center gap-1.5">
                <Eye size={11} className="text-indigo-400" /> Grad-CAM Activation Overlay
              </p>
              {interactive && (
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-surface border border-border" role="group" aria-label="Grad-CAM view mode">
                  {VIEW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setView(m.id)}
                      aria-pressed={view === m.id}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-colors min-h-[30px] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        view === m.id
                          ? 'bg-indigo-500 text-white shadow-xs'
                          : 'text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative rounded-2xl overflow-hidden border border-indigo-500/30 bg-black group">
              {interactive && view !== 'heatmap' && (
                <img
                  src={`data:image/png;base64,${originalImage}`}
                  alt="Original MRI scan"
                  className="w-full object-contain max-h-72"
                />
              )}
              {interactive && view !== 'original' && (
                <img
                  src={`data:image/png;base64,${heatmapLayer}`}
                  alt="Grad-CAM activation heatmap layer"
                  className={view === 'overlay'
                    ? 'absolute inset-0 w-full h-full object-contain'
                    : 'w-full object-contain max-h-72'}
                  style={view === 'overlay' ? { opacity: opacity / 100 } : undefined}
                />
              )}
              {!interactive && (
                <img
                  src={`data:image/png;base64,${gradcamImage}`}
                  alt="Grad-CAM brain activation heatmap"
                  className="w-full object-contain max-h-72 transform group-hover:scale-[1.02] transition-transform duration-500"
                />
              )}

              {/* Opacity slider (overlay mode only) */}
              {interactive && view === 'overlay' && (
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent px-4 pb-3.5 pt-8">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10px] font-bold text-white/80 uppercase tracking-wider shrink-0">
                      Heat intensity
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={opacity}
                      aria-label="Heatmap overlay opacity"
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      className="flex-1 h-1.5 accent-indigo-400 cursor-pointer"
                    />
                    <span className="text-[10px] font-mono font-bold text-indigo-300 w-9 text-right">
                      {opacity}%
                    </span>
                  </div>
                </div>
              )}

              {/* Badges overlay */}
              <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-indigo-300 border border-indigo-500/40 backdrop-blur-sm">
                  {mri?.model || 'ResNet-50'} · Layer4
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-emerald-300 border border-emerald-500/40 backdrop-blur-sm">
                  {confidence.toFixed(1)}% Confidence
                </span>
              </div>
              {(!interactive || view !== 'overlay') && (
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-6">
                  <p className="text-[11px] font-semibold text-white/90">Prediction: <span className="text-indigo-300">{stage}</span></p>
                </div>
              )}
            </div>
          </div>

          {/* Color Legend + Explanation */}
          <div className="space-y-3">
            <div>
              <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider mb-2">Activation Legend</p>
              <div className="space-y-1.5">
                {colorLegend.map(item => (
                  <div key={item.label} className="flex items-center gap-2">
                    <div className="w-3.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-foreground block">{item.label}</span>
                      <span className="text-[10px] text-foreground-muted truncate block">{item.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-background/60 space-y-1.5">
              <p className="text-[10px] font-bold text-foreground uppercase tracking-wider flex items-center gap-1">
                <Info size={10} className="text-indigo-400" /> How to Read This
              </p>
              <p className="text-[11px] text-foreground-muted leading-relaxed">{explanation}</p>
              {interactive && (
                <p className="text-[11px] text-foreground-muted leading-relaxed">
                  Switch between Overlay, Heatmap and Original, and drag the heat-intensity slider to inspect how much the model relied on each region.
                </p>
              )}
            </div>

            {/* Anatomical Context Reference */}
            <div className="p-3 rounded-xl border border-indigo-500/20 bg-indigo-500/5 space-y-2">
              <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                <Brain size={12} /> Anatomical Regions of Clinical Interest
              </p>
              <div className="space-y-1.5 text-[11px] text-foreground-muted leading-relaxed">
                <p><strong className="text-foreground">Hippocampus & Medial Temporal:</strong> Primary center for memory consolidation. High activation indicates focal atrophy patterns.</p>
                <p><strong className="text-foreground">Lateral Ventricles:</strong> Fluid spaces that enlarge compensatory to surrounding gray matter changes.</p>
                <p><strong className="text-foreground">Temporoparietal Cortex:</strong> Governs word retrieval, language fluency, and spatial reasoning.</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-border bg-background/40 text-center">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <Brain size={24} className="text-indigo-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Grad-CAM Not Available</p>
            <p className="text-xs text-foreground-muted mt-1 max-w-xs">
              Grad-CAM heatmap is generated only when an MRI image is uploaded. Upload a brain scan in the analysis to see which brain regions the model focused on.
            </p>
          </div>
        </div>
      )}

      {/* Short MRI prediction summary */}
      {mri?.stage && (
        <div className="px-3.5 py-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-indigo-400 flex items-center gap-1.5">
            <Sparkles size={12} /> MRI Prediction
          </span>
          <span className="font-semibold text-foreground">
            {mri.stage} ({Math.round(Number(mri.confidence) || 0)}%)
          </span>
        </div>
      )}
    </div>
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

function DecisionNarrativePanel({ aiExplanation, mri, fusion, results = {} }) {
  const steps = []
  const cog = results?.cognitive || {}
  const risk = results?.risk_profile || {}
  const audioTx = results?.audio_transcription || {}
  const sentiment = results?.sentiment || {}

  // Step 1: MRI
  if (mri?.stage || aiExplanation?.mri_explanation) {
    steps.push({
      num: steps.length + 1,
      label: 'Brain Scan',
      icon: Brain,
      color: '#6366f1',
      colorClass: 'text-indigo-400',
      borderClass: 'border-indigo-500/20',
      bgClass: 'bg-indigo-500/5',
      text: mri?.stage
        ? `${mri.stage} (${Math.round(Number(mri.confidence) || 0)}% confidence)`
        : extractText(aiExplanation.mri_explanation),
    })
  }

  // Step 2: Cognitive
  if (cog?.composite_score != null || aiExplanation?.cognitive_explanation) {
    steps.push({
      num: steps.length + 1,
      label: 'Memory Test',
      icon: Activity,
      color: '#06b6d4',
      colorClass: 'text-cyan-400',
      borderClass: 'border-cyan-500/20',
      bgClass: 'bg-cyan-500/5',
      text: cog?.composite_score != null
        ? `Score: ${cog.composite_score} / 100 (${cog.impairment_level || 'Completed'})`
        : extractText(aiExplanation.cognitive_explanation),
    })
  }

  // Step 3: Speech
  const speechWords = audioTx?.text ? audioTx.text.trim().split(/\s+/).filter(Boolean).length : 0
  const speechSummary = audioTx?.dementia_probability != null
    ? `Speech risk signal: ${Math.round(Number(audioTx.dementia_probability) * 100)}%${speechWords > 0 ? ` (${speechWords} words spoken)` : ''}`
    : speechWords > 0
      ? `${speechWords} words spoken`
      : sentiment?.clinical_summary || null

  if (speechSummary) {
    steps.push({
      num: steps.length + 1,
      label: 'Speech',
      icon: MessageSquare,
      color: '#a855f7',
      colorClass: 'text-purple-400',
      borderClass: 'border-purple-500/20',
      bgClass: 'bg-purple-500/5',
      text: speechSummary,
    })
  }

  // Step 4: Risk
  const riskExp = aiExplanation?.risk_factors
  if (risk?.overall_risk_score != null || riskExp) {
    steps.push({
      num: steps.length + 1,
      label: 'Health Risks',
      icon: HeartPulse,
      color: '#f43f5e',
      colorClass: 'text-rose-400',
      borderClass: 'border-rose-500/20',
      bgClass: 'bg-rose-500/5',
      text: risk?.overall_risk_score != null
        ? `Risk score: ${risk.overall_risk_score} / 100 (${risk.risk_category || risk.risk_label || 'Evaluated'})`
        : (Array.isArray(riskExp) ? `${riskExp.length} risk factors checked` : extractText(riskExp)),
    })
  }

  // Step 5: Final combined result
  const finalStage = fusion?.stage || mri?.stage
  if (finalStage) {
    steps.push({
      num: steps.length + 1,
      label: 'Final Result',
      icon: Sparkles,
      color: '#10b981',
      colorClass: 'text-emerald-400',
      borderClass: 'border-emerald-500/20',
      bgClass: 'bg-emerald-500/5',
      text: finalStage,
    })
  }

  if (steps.length === 0) {
    return (
      <div className="flex items-center gap-2 p-4 rounded-xl border border-border bg-background/50 text-foreground-muted text-xs">
        <Info size={14} className="shrink-0 text-indigo-400" />
        Step-by-step summary not available yet.
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {/* Step-by-step reasoning */}
      {steps.map((step, idx) => {
        const Icon = step.icon
        return (
          <Motion.div
            key={idx}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.06, duration: 0.3 }}
            className={`p-3.5 rounded-xl border ${step.borderClass} ${step.bgClass}`}
          >
            <div className="flex items-start gap-3">
              {/* Step number + icon */}
              <div className="flex flex-col items-center shrink-0">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-extrabold"
                  style={{ background: `${step.color}1A`, border: `1px solid ${step.color}30`, color: step.color }}
                >
                  {step.num}
                </div>
                {idx < steps.length - 1 && (
                  <div className="w-px flex-1 mt-1.5 bg-border min-h-[16px]" />
                )}
              </div>

              <div className="flex-1 min-w-0 pb-1">
                <div className="flex items-center gap-1.5 mb-1">
                  <Icon size={12} style={{ color: step.color }} />
                  <span className={`text-[11px] font-bold uppercase tracking-wide ${step.colorClass}`}>{step.label}</span>
                </div>
                <p className="text-xs text-foreground leading-relaxed">{extractText(step.text)}</p>
              </div>
            </div>
          </Motion.div>
        )
      })}
    </div>
  )
}

/* ─── Main XAI Panel ─────────────────────────────────────────────────────── */

const SECTIONS = [
  { id: 'attribution', label: 'Top Factors',   icon: Activity, desc: 'Which test signals mattered most' },
  { id: 'gradcam',     label: 'Brain Heatmap', icon: Brain,    desc: 'Where the AI looked in the scan' },
  { id: 'narrative',   label: 'Step-by-Step',  icon: Sparkles, desc: 'How the final answer was reached' },
]

export default function XAIPanel({ aiExplanation, mri, fusion, results = {} }) {
  const [activeSection, setActiveSection] = useState('attribution')

  const featureAttribution = aiExplanation?.feature_attribution

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0">
          <Sparkles size={18} className="text-violet-400" />
        </div>
        <div>
          <h3 className="text-sm font-extrabold text-foreground">AI Visual Proof</h3>
          <p className="text-xs text-foreground-muted mt-0.5">
            Where the AI looked and which factors mattered most.
          </p>
        </div>
      </div>

      {/* Section selector tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Explainability sections">
        {SECTIONS.map(s => {
          const Icon = s.icon
          const isActive = activeSection === s.id
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveSection(s.id)}
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                isActive
                  ? 'bg-violet-500/10 border-violet-500/30 shadow-sm'
                  : 'bg-background/50 border-border hover:border-border hover:bg-surface-hover'
              }`}
            >
              <Icon size={16} className={isActive ? 'text-violet-400 shrink-0 mt-0.5' : 'text-foreground-muted shrink-0 mt-0.5'} />
              <div>
                <p className={`text-xs font-bold ${isActive ? 'text-violet-300' : 'text-foreground'}`}>{s.label}</p>
                <p className="text-[10px] text-foreground-muted">{s.desc}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Section content */}
      <AnimatePresence mode="wait">
        <Motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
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
              results={results}
            />
          )}
        </Motion.div>
      </AnimatePresence>
    </div>
  )
}
