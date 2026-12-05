import React, { useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Brain,
  Calculator,
  Cpu,
  GitMerge,
  Layers,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Sliders,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Card from '../../../shared/components/ui/Card'
import Badge from '../../../shared/components/ui/Badge'
import {
  buildGaussianCurveData,
  DEFAULT_WEIGHTS,
  MODALITY_LABELS,
  simulateFusion,
  STAGE_ORDER,
  stageToIndex,
} from '../utils/fusionMath'

const PRESETS = {
  balanced_mci: {
    label: 'Balanced MCI',
    config: {
      mri: { enabled: true, stageIndex: 1, confidence: 76 },
      speech: { enabled: true, nlpProb: 0.56, acousticEnabled: true, acousticRisk: 0.48 },
      cognitive: { enabled: true, score: 58 },
      risk: { enabled: true, score: 44 },
    },
  },
  high_risk_ad: {
    label: 'High-Risk AD',
    config: {
      mri: { enabled: true, stageIndex: 2, confidence: 91 },
      speech: { enabled: true, nlpProb: 0.84, acousticEnabled: true, acousticRisk: 0.78 },
      cognitive: { enabled: true, score: 22 },
      risk: { enabled: true, score: 79 },
    },
  },
  conflicting: {
    label: 'Conflicting Modalities',
    config: {
      mri: { enabled: true, stageIndex: 2, confidence: 82 },
      speech: { enabled: true, nlpProb: 0.24, acousticEnabled: true, acousticRisk: 0.20 },
      cognitive: { enabled: true, score: 82 },
      risk: { enabled: true, score: 18 },
    },
  },
  healthy_cn: {
    label: 'Healthy Control (CN)',
    config: {
      mri: { enabled: true, stageIndex: 0, confidence: 89 },
      speech: { enabled: true, nlpProb: 0.14, acousticEnabled: true, acousticRisk: 0.15 },
      cognitive: { enabled: true, score: 91 },
      risk: { enabled: true, score: 11 },
    },
  },
}

const STAGE_BADGE_VARIANT = {
  CN: 'success',
  MCI: 'warning',
  AD: 'danger',
}

function FormulaCard({ title, badge, formula, notes }) {
  return (
    <div className="rounded-xl border border-border bg-surface-secondary/40 p-4 flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
          {title}
        </h4>
        {badge && <Badge variant="info">{badge}</Badge>}
      </div>
      <pre className="text-xs font-mono bg-surface border border-border rounded-lg p-3 text-primary overflow-x-auto whitespace-pre-wrap leading-relaxed">
        {formula}
      </pre>
      {notes && <p className="text-xs text-foreground-muted leading-relaxed">{notes}</p>}
    </div>
  )
}

function configFromAnalysisResult(analysis) {
  if (!analysis) return PRESETS.balanced_mci.config
  const mri = analysis.mri || {}
  const hasMri = Boolean(mri.stage && mri.success !== false && mri.stage !== 'Error')
  const mriStageIdx =
    mri.stage_index != null
      ? Math.max(0, Math.min(2, Number(mri.stage_index)))
      : stageToIndex(mri.stage)
  const mriConf =
    mri.confidence != null
      ? Math.min(99, Math.max(34, Number(mri.confidence)))
      : 75

  const speech = analysis.audio_transcription || {}
  const sent = analysis.sentiment || {}
  const speechProb = speech.dementia_probability ?? sent.dementia_probability
  const hasSpeech = speechProb != null
  const nlpProb = hasSpeech ? Math.min(1, Math.max(0, Number(speechProb))) : 0.5
  const vocalScore = speech.acoustic_features?.vocal_risk_score
  const hasAcoustic = vocalScore != null
  const acousticRisk = hasAcoustic ? Math.min(1, Math.max(0, Number(vocalScore) / 100)) : 0.4

  const cog = analysis.cognitive || {}
  const hasCog = cog.composite_score != null && (cog.tests_completed == null || cog.tests_completed > 0 || cog.composite_score > 0)
  const cogScore = hasCog ? Math.min(100, Math.max(0, Number(cog.composite_score))) : 60

  const risk = analysis.risk_profile || {}
  const hasRisk = risk.overall_risk_score != null && (risk.factors_assessed == null || risk.factors_assessed > 0 || risk.overall_risk_score > 0)
  const riskScore = hasRisk ? Math.min(100, Math.max(0, Number(risk.overall_risk_score))) : 35

  return {
    mri: { enabled: hasMri, stageIndex: mriStageIdx, confidence: mriConf },
    speech: { enabled: hasSpeech, nlpProb, acousticEnabled: hasAcoustic, acousticRisk },
    cognitive: { enabled: hasCog, score: cogScore },
    risk: { enabled: hasRisk, score: riskScore },
  }
}

export default function FusionArchitectureTab({ sessions = [], initialAnalysis = null }) {
  const [config, setConfig] = useState(() => configFromAnalysisResult(initialAnalysis))
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [curveMode, setCurveMode] = useState('cognitive')

  React.useEffect(() => {
    if (initialAnalysis) {
      setConfig(configFromAnalysisResult(initialAnalysis))
    }
  }, [initialAnalysis])

  const sim = useMemo(() => simulateFusion(config), [config])

  const probChartData = useMemo(() => {
    const rows = Object.values(sim.modalities).map((m) => ({
      name: m.key === 'sentiment' ? 'Speech' : m.key.toUpperCase(),
      CN: Number((m.probs[0] * 100).toFixed(1)),
      MCI: Number((m.probs[1] * 100).toFixed(1)),
      AD: Number((m.probs[2] * 100).toFixed(1)),
    }))
    if (!sim.empty) {
      rows.push({
        name: 'FUSED',
        CN: Number((sim.probs[0] * 100).toFixed(1)),
        MCI: Number((sim.probs[1] * 100).toFixed(1)),
        AD: Number((sim.probs[2] * 100).toFixed(1)),
      })
    }
    return rows
  }, [sim])

  const weightChartData = useMemo(() => {
    return Object.keys(DEFAULT_WEIGHTS).map((k) => {
      const w = sim.weights[k]
      return {
        name: k === 'sentiment' ? 'Speech' : k.toUpperCase(),
        BasePrior: Number((DEFAULT_WEIGHTS[k] * 100).toFixed(1)),
        EntropyGated: w ? Number((w.normalized * 100).toFixed(1)) : 0,
      }
    })
  }, [sim])

  const gaussianCurveData = useMemo(() => {
    return curveMode === 'cognitive'
      ? buildGaussianCurveData([90.0, 55.0, 15.0], 22.0, 5)
      : buildGaussianCurveData([7.0, 37.0, 80.0], 24.0, 5)
  }, [curveMode])

  const activeCurveMarker =
    curveMode === 'cognitive'
      ? config.cognitive.enabled
        ? config.cognitive.score
        : null
      : config.risk.enabled
        ? config.risk.score
        : null

  const applyPreset = (key) => {
    setSelectedSessionId('')
    setConfig(PRESETS[key].config)
  }

  const handleSessionReplay = (sessionId) => {
    setSelectedSessionId(sessionId)
    if (!sessionId) return
    const row = sessions.find((s) => String(s.id) === String(sessionId))
    if (!row) return

    const mriStageIdx = stageToIndex(row.mri_stage || row.final_stage)
    const hasMri = Boolean(row.mri_stage)
    const cogScore = row.cognitive_score != null ? Number(row.cognitive_score) : null
    const riskScore = row.risk_score != null ? Number(row.risk_score) : null

    setConfig({
      mri: {
        enabled: hasMri,
        stageIndex: mriStageIdx,
        confidence: row.confidence != null ? Math.min(99, Math.max(34, Number(row.confidence))) : 75,
      },
      speech: {
        enabled: false,
        nlpProb: 0.5,
        acousticEnabled: false,
        acousticRisk: 0.4,
      },
      cognitive: {
        enabled: cogScore != null,
        score: cogScore ?? 60,
      },
      risk: {
        enabled: riskScore != null,
        score: riskScore ?? 35,
      },
    })
  }

  const updateModality = (modKey, patch) => {
    setSelectedSessionId('')
    setConfig((prev) => ({
      ...prev,
      [modKey]: { ...prev[modKey], ...patch },
    }))
  }

  const actualFusion = initialAnalysis?.fusion || null
  const actualPatient = initialAnalysis?.patient_info || {}

  return (
    <div className="space-y-6">
      {actualFusion && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="font-extrabold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider block">
              Linked to Current Report{actualPatient.name ? ` · ${actualPatient.name}` : ''}
            </span>
            <p className="text-foreground-muted">
              Sliders below start from this patient’s actual test values.
              {actualFusion.stage_probabilities && (
                <span>
                  {' '}Actual result: <strong className="text-foreground">Normal {actualFusion.stage_probabilities.CN}%</strong> ·{' '}
                  <strong className="text-foreground">Mild Changes {actualFusion.stage_probabilities.MCI}%</strong> ·{' '}
                  <strong className="text-foreground">Higher Concern {actualFusion.stage_probabilities.AD}%</strong>.
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedSessionId('')
              setConfig(configFromAnalysisResult(initialAnalysis))
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-border text-foreground font-bold hover:bg-surface-hover cursor-pointer shrink-0"
          >
            <RotateCcw size={12} /> Reset to Actual Report
          </button>
        </div>
      )}
      {/* Header & Presets */}
      <Card className="p-5 rounded-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-subtle border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <GitMerge size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-foreground font-heading">
                Two-Tier Hybrid Calibrated Probability Fusion
              </h2>
              <p className="text-xs text-foreground-muted mt-0.5">
                Interactive architecture explorer &amp; exact mathematical reference for{' '}
                <span className="font-mono text-foreground">hybrid_attentive_evidential</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(PRESETS).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-surface-secondary hover:bg-primary-subtle border border-border hover:border-primary/30 text-foreground hover:text-primary transition-colors"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedSessionId('')
                setConfig(initialAnalysis ? configFromAnalysisResult(initialAnalysis) : PRESETS.balanced_mci.config)
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-foreground-muted hover:text-foreground border border-border"
              title={initialAnalysis ? 'Reset to this analysis result' : 'Reset simulator'}
            >
              <RotateCcw size={12} /> {initialAnalysis ? 'This Result' : 'Reset'}
            </button>
          </div>
        </div>

        {sessions.length > 0 && (
          <div className="mt-4 pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center gap-3">
            <label htmlFor="session-replay-select" className="text-xs font-bold text-foreground-muted uppercase tracking-wider shrink-0">
              Replay Real Session:
            </label>
            <select
              id="session-replay-select"
              value={selectedSessionId}
              onChange={(e) => handleSessionReplay(e.target.value)}
              className="w-full sm:max-w-md rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">— Custom What-If Simulation —</option>
              {sessions.slice(0, 25).map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.id} · {s.patient_name || s.patient_id} · Stage: {s.final_stage || s.mri_stage || 'N/A'} ({s.confidence ?? '—'}%)
                </option>
              ))}
            </select>
          </div>
        )}
      </Card>

      {/* Visual 4-Stage Pipeline Flowchart */}
      <Card className="p-5 rounded-2xl">
        <div className="flex items-center gap-2 mb-4">
          <Layers size={16} className="text-primary" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
            End-to-End Fusion Pipeline Flow
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
          {/* Stage 1 */}
          <div className="rounded-xl border border-border bg-surface-secondary/40 p-3.5 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                Stage 1 · Parallel
              </span>
              <h4 className="text-sm font-bold text-foreground mt-0.5">Modality Extractors</h4>
              <ul className="mt-2 space-y-1 text-xs text-foreground-muted">
                <li className="flex items-center justify-between">
                  <span>MRI (ResNet)</span>
                  <span className="font-mono text-foreground">{config.mri.enabled ? STAGE_ORDER[config.mri.stageIndex] : 'Off'}</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Speech NLP</span>
                  <span className="font-mono text-foreground">{config.speech.enabled ? config.speech.nlpProb.toFixed(2) : 'Off'}</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Cognitive</span>
                  <span className="font-mono text-foreground">{config.cognitive.enabled ? `${config.cognitive.score}/100` : 'Off'}</span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Risk Profile</span>
                  <span className="font-mono text-foreground">{config.risk.enabled ? `${config.risk.score}/100` : 'Off'}</span>
                </li>
              </ul>
            </div>
            <div className="mt-3 pt-2 border-t border-border text-[11px] text-foreground-subtle flex items-center justify-between">
              <span>ThreadPool (5 workers)</span>
              <ArrowRight size={13} className="hidden md:block text-primary" />
            </div>
          </div>

          {/* Stage 2 */}
          <div className="rounded-xl border border-border bg-surface-secondary/40 p-3.5 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                Stage 2 · Tier-1 Fusion
              </span>
              <h4 className="text-sm font-bold text-foreground mt-0.5">Speech Cross-Modal</h4>
              <p className="text-xs text-foreground-muted mt-1.5 leading-relaxed">
                Combines DistilBERT transcript probability with acoustic DSP biomarkers (jitter, shimmer, HNR, pause ratio).
              </p>
              <div className="mt-2.5 rounded-lg bg-surface border border-border p-2 font-mono text-xs text-foreground">
                {sim.speechTier1 ? (
                  sim.speechTier1.pAc !== null ? (
                    <>0.75({sim.speechTier1.pNlp.toFixed(2)}) + 0.25({sim.speechTier1.pAc.toFixed(2)}) = <strong className="text-primary">{sim.speechTier1.pFusedSpeech.toFixed(2)}</strong></>
                  ) : (
                    <>NLP only: <strong className="text-primary">{sim.speechTier1.pNlp.toFixed(2)}</strong></>
                  )
                ) : (
                  <span className="text-foreground-subtle">Speech disabled</span>
                )}
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-border text-[11px] text-foreground-subtle flex items-center justify-between">
              <span>nlp_classifier.py</span>
              <ArrowRight size={13} className="hidden md:block text-primary" />
            </div>
          </div>

          {/* Stage 3 */}
          <div className="rounded-xl border border-border bg-surface-secondary/40 p-3.5 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                Stage 3 · Calibration
              </span>
              <h4 className="text-sm font-bold text-foreground mt-0.5">3-Class Probability Vectors</h4>
              <div className="mt-2 space-y-1.5 text-[11px] font-mono">
                {Object.values(sim.modalities).map((m) => (
                  <div key={m.key} className="flex items-center justify-between bg-surface border border-border rounded-md px-2 py-1">
                    <span className="uppercase font-bold text-foreground-muted">{m.key === 'sentiment' ? 'SPEECH' : m.key}</span>
                    <span className="text-foreground">
                      [{(m.probs[0] * 100).toFixed(0)}, {(m.probs[1] * 100).toFixed(0)}, {(m.probs[2] * 100).toFixed(0)}]%
                    </span>
                  </div>
                ))}
                {sim.empty && <span className="text-foreground-subtle">No active modalities</span>}
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-border text-[11px] text-foreground-subtle flex items-center justify-between">
              <span>[P(CN), P(MCI), P(AD)]</span>
              <ArrowRight size={13} className="hidden md:block text-primary" />
            </div>
          </div>

          {/* Stage 4 */}
          <div className="rounded-xl border border-primary/30 bg-primary-subtle/30 p-3.5 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                Stage 4 · Tier-2 Fusion
              </span>
              <h4 className="text-sm font-bold text-foreground mt-0.5">Entropy-Gated Verdict</h4>
              {sim.empty ? (
                <p className="text-xs text-foreground-muted mt-3">Enable at least one modality.</p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-foreground-muted">Final Stage</span>
                    <Badge variant={STAGE_BADGE_VARIANT[sim.stage] || 'neutral'}>{sim.stage}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground-muted">Confidence</span>
                    <span className="font-mono font-extrabold text-foreground">{sim.confidence}%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground-muted">Agreement</span>
                    <span className="font-semibold text-foreground">{sim.agreement} (×{sim.agreementBonus})</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground-muted">JSD / Variance</span>
                    <span className="font-mono text-foreground">{sim.jsd} / {sim.epistemicUncertainty}</span>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-3 pt-2 border-t border-primary/20 text-[11px] font-mono text-primary">
              engine.py · MultimodalFusion
            </div>
          </div>
        </div>
      </Card>

      {/* Interactive Controls + Live Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Sliders Panel */}
        <Card className="xl:col-span-5 p-5 rounded-2xl space-y-4">
          <div className="flex items-center gap-2">
            <Sliders size={16} className="text-primary" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              Interactive Modality Simulator
            </h3>
          </div>

          {/* MRI */}
          <div className="rounded-xl border border-border p-3.5 space-y-2.5 bg-surface-secondary/30">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.mri.enabled}
                  onChange={(e) => updateModality('mri', { enabled: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <Brain size={14} className="text-primary" />
                {MODALITY_LABELS.mri}
              </label>
              <span className="text-[11px] font-mono text-foreground-muted">Prior: 40%</span>
            </div>
            {config.mri.enabled && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5">
                  {STAGE_ORDER.map((lbl, idx) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => updateModality('mri', { stageIndex: idx })}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold border transition-colors ${
                        config.mri.stageIndex === idx
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface border-border text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground-muted">MRI Confidence</span>
                  <span className="font-mono font-bold text-foreground">{config.mri.confidence}%</span>
                </div>
                <input
                  type="range"
                  min="34"
                  max="99"
                  value={config.mri.confidence}
                  onChange={(e) => updateModality('mri', { confidence: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
              </div>
            )}
          </div>

          {/* Speech */}
          <div className="rounded-xl border border-border p-3.5 space-y-2.5 bg-surface-secondary/30">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.speech.enabled}
                  onChange={(e) => updateModality('speech', { enabled: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <MessageSquare size={14} className="text-primary" />
                {MODALITY_LABELS.sentiment}
              </label>
              <span className="text-[11px] font-mono text-foreground-muted">Prior: 20%</span>
            </div>
            {config.speech.enabled && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground-muted">DistilBERT P(dementia)</span>
                  <span className="font-mono font-bold text-foreground">{config.speech.nlpProb.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={config.speech.nlpProb}
                  onChange={(e) => updateModality('speech', { nlpProb: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
                <label className="flex items-center justify-between text-xs text-foreground-muted cursor-pointer pt-1">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={config.speech.acousticEnabled}
                      onChange={(e) => updateModality('speech', { acousticEnabled: e.target.checked })}
                      className="rounded border-border text-primary focus:ring-primary"
                    />
                    Include Acoustic DSP Risk (25% weight)
                  </span>
                  {config.speech.acousticEnabled && (
                    <span className="font-mono font-bold text-foreground">{config.speech.acousticRisk.toFixed(2)}</span>
                  )}
                </label>
                {config.speech.acousticEnabled && (
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={config.speech.acousticRisk}
                    onChange={(e) => updateModality('speech', { acousticRisk: Number(e.target.value) })}
                    className="w-full accent-primary"
                  />
                )}
              </div>
            )}
          </div>

          {/* Cognitive */}
          <div className="rounded-xl border border-border p-3.5 space-y-2 bg-surface-secondary/30">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.cognitive.enabled}
                  onChange={(e) => updateModality('cognitive', { enabled: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <Activity size={14} className="text-primary" />
                {MODALITY_LABELS.cognitive}
              </label>
              <span className="text-[11px] font-mono text-foreground-muted">Prior: 25%</span>
            </div>
            {config.cognitive.enabled && (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground-muted">Composite Score (higher = healthier)</span>
                  <span className="font-mono font-bold text-foreground">{config.cognitive.score}/100</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={config.cognitive.score}
                  onChange={(e) => updateModality('cognitive', { score: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
              </>
            )}
          </div>

          {/* Risk */}
          <div className="rounded-xl border border-border p-3.5 space-y-2 bg-surface-secondary/30">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.risk.enabled}
                  onChange={(e) => updateModality('risk', { enabled: e.target.checked })}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <ShieldAlert size={14} className="text-primary" />
                {MODALITY_LABELS.risk}
              </label>
              <span className="text-[11px] font-mono text-foreground-muted">Prior: 15%</span>
            </div>
            {config.risk.enabled && (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground-muted">Overall Risk Score (higher = riskier)</span>
                  <span className="font-mono font-bold text-foreground">{config.risk.score}/100</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={config.risk.score}
                  onChange={(e) => updateModality('risk', { score: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
              </>
            )}
          </div>
        </Card>

        {/* Charts Panel */}
        <div className="xl:col-span-7 space-y-5">
          {/* Chart 1: Stage Probabilities */}
          <Card className="p-5 rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                  Calibrated Stage Probabilities [CN / MCI / AD]
                </h3>
                <p className="text-xs text-foreground-muted">
                  Each modality votes as a 3-class distribution before entropy-weighted fusion
                </p>
              </div>
              {!sim.empty && (
                <Badge variant={STAGE_BADGE_VARIANT[sim.stage] || 'neutral'}>
                  Fused: {sim.stage} ({sim.confidence}%)
                </Badge>
              )}
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={probChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => `${val}%`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="CN" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="MCI" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="AD" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Chart 2 & Chart 3 side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="p-5 rounded-2xl">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                Base Prior vs. Entropy-Gated Weights
              </h3>
              <p className="text-xs text-foreground-muted mb-3">
                Low-entropy (confident) modalities gain up to 1.25× relative attention
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weightChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => `${val}%`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="BasePrior" name="Base Prior" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="EntropyGated" name="Effective Weight" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 rounded-2xl">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                  Gaussian Calibration Curves
                </h3>
                <div className="flex items-center gap-1 rounded-lg bg-surface-secondary p-0.5 border border-border">
                  <button
                    type="button"
                    onClick={() => setCurveMode('cognitive')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      curveMode === 'cognitive' ? 'bg-surface text-primary shadow-xs' : 'text-foreground-muted'
                    }`}
                  >
                    Cognitive
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurveMode('risk')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      curveMode === 'risk' ? 'bg-surface text-primary shadow-xs' : 'text-foreground-muted'
                    }`}
                  >
                    Risk
                  </button>
                </div>
              </div>
              <p className="text-xs text-foreground-muted mb-2">
                {curveMode === 'cognitive'
                  ? 'Centers μ=(90, 55, 15), σ=22'
                  : 'Centers μ=(7, 37, 80), σ=24'}
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={gaussianCurveData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="score" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => `${val}%`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {activeCurveMarker !== null && (
                      <ReferenceLine
                        x={Math.round(activeCurveMarker / 5) * 5}
                        stroke="#6366f1"
                        strokeDasharray="4 4"
                        label={{ value: `${activeCurveMarker}`, position: 'top', fontSize: 10, fill: '#6366f1' }}
                      />
                    )}
                    <Line type="monotone" dataKey="CN" stroke="#10b981" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="MCI" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="AD" stroke="#ef4444" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      </div>

      {/* Complete Mathematical Formulas Reference */}
      <Card className="p-5 rounded-2xl space-y-4">
        <div className="flex items-center gap-2">
          <Calculator size={16} className="text-primary" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
            Mathematical Formulas Reference (Exact Implementation)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <FormulaCard
            title="1. Base Modality Priors"
            badge="DEFAULT_WEIGHTS"
            formula={`w_base = {\n  mri:       0.40,\n  cognitive: 0.25,\n  sentiment: 0.20,  // Speech NLP\n  risk:      0.15\n}`}
            notes="Display-only sentiment summaries never vote. Only active, valid modalities participate; weights renormalize over active modalities."
          />

          <FormulaCard
            title="2. MRI Temperature Scaling"
            badge="T = 1.15"
            formula={`P'_i = exp(ln(P_i) / T) / Σ_j exp(ln(P_j) / T)\n\nT = 1.15,  P_i = clip(P_i, 1e-9, 1.0)`}
            notes="Softens overconfident ResNet-18/50 softmax outputs so MRI does not drown out complementary clinical evidence."
          />

          <FormulaCard
            title="3. Speech Tier-1 Cross-Modal Fusion"
            badge="nlp_classifier.py"
            formula={`P_ac = 1 / (1 + exp(-2 · mean(acoustic_flags)))\nP_speech = 0.75 · P_nlp + 0.25 · P_ac\n\nP_vec ∝ [ (1 - P_speech)^1.5,\n          2 · P_speech · (1 - P_speech),\n          P_speech^1.5 ]`}
            notes="Acoustic flags normalize jitter (>1.04%), shimmer (>3.81%), HNR, pause ratio (>0.25), and vocal risk score. Falls back to P_nlp if audio DSP is absent."
          />

          <FormulaCard
            title="4. Cognitive & Risk Gaussian Kernels"
            badge="Soft Calibration"
            formula={`P_c(s) ∝ exp( -0.5 · ((s - μ_c) / σ)² )\n\nCognitive: μ = (90, 55, 15),  σ = 22.0\nRisk:      μ = ( 7, 37, 80),  σ = 24.0`}
            notes="Maps scalar 0–100 clinical scores smoothly onto [CN, MCI, AD] probability distributions instead of hard step thresholds."
          />

          <FormulaCard
            title="5. Shannon Entropy & Attention Gating"
            badge="Tier-2 Fusion"
            formula={`H_norm(P) = ( -Σ_i P_i · ln(P_i) ) / ln(3)\ncertainty_m = 1 - H_norm(P_m)\n\na_m = w_base,m · (0.75 + 0.50 · certainty_m)\nw_m = a_m / Σ_k a_k`}
            notes="Certainty ∈ [0, 1] scales each modality's prior between 0.75× (maximum uncertainty) and 1.25× (maximum certainty)."
          />

          <FormulaCard
            title="6. Fused Output, JSD & Confidence"
            badge="Final Verdict"
            formula={`P_fused = normalize( Σ_m w_m · P_m )\nJSD = max(0, H_norm(P_fused) - Σ_m w_m · H_norm(P_m))\n\nbonus = {0: 1.00, 1: 0.92, 2: 0.78, else: 0.65}[spread]\nConfidence = clamp(P_fused[stage] · bonus · 100, 10, 99)\nEpistemic Uncertainty = Var(stage_indices)`}
            notes="spread = max(stage_idx) - min(stage_idx) across active modalities. JSD measures distributional disagreement."
          />
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-foreground flex items-center gap-2.5">
          <Cpu size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            <strong>Clinical Disclaimer:</strong> This fusion engine is a research decision-support heuristic combining heuristic and ML signals—not a clinically validated diagnostic device.
          </span>
        </div>
      </Card>
    </div>
  )
}

