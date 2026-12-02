import React, { useMemo } from 'react'
import {
  Sparkles,
  TrendingDown,
  TrendingUp,
  Scale,
  Lightbulb,
  MessageSquare,
  Brain,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react'
import { simulateFusion, stageToIndex } from '../../admin/utils/fusionMath'

const MARKER_SPLIT_REGEX = /\b(um+|uh+|er+|ah+|hmm+|like|well|maybe|forgot|forget|remember|confused|confusion|hard to|cannot|can't)\b/gi
const MARKER_EXACT_REGEX = /^(um+|uh+|er+|ah+|hmm+|like|well|maybe|forgot|forget|remember|confused|confusion|hard to|cannot|can't)$/i

function HighlightedTranscript({ text }) {
  if (!text) return null
  const parts = String(text).split(MARKER_SPLIT_REGEX)
  return (
    <p className="text-sm text-foreground leading-relaxed font-medium">
      “
      {parts.map((part, idx) => {
        if (!part) return null
        if (MARKER_EXACT_REGEX.test(part)) {
          return (
            <mark
              key={idx}
              className="px-1 py-0.5 mx-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold border border-amber-500/30"
              title="Speech hesitation or cognitive marker noticed by NLP"
            >
              {part}
            </mark>
          )
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>
      })}
      ”
    </p>
  )
}

export default function PlainEnglishXAI({ results = {}, fusion = {}, mri = {} }) {
  const speechText = results?.audio_transcription?.text || ''

  // Build Protective vs Risk tug-of-war drivers
  const drivers = useMemo(() => {
    const cog = results?.cognitive || {}
    const risk = results?.risk_profile || {}
    const speech = results?.audio_transcription || {}
    const acoustic = speech?.acoustic_features || {}
    const contributions = fusion?.modality_contributions || {}
    const list = []

    if (mri?.stage && mri.stage !== 'Error' && mri.success !== false) {
      const stageUpper = String(mri.stage).toUpperCase()
      const isProtective = stageUpper === 'CN' || stageUpper.includes('NORMAL')
      const weight = Number(contributions.mri || 40)
      list.push({
        label: 'Brain MRI Scan',
        detail: isProtective
          ? `Normal structure (${mri.stage}, ${Number(mri.confidence || 0).toFixed(0)}%)`
          : `Pattern linked to ${mri.stage} (${Number(mri.confidence || 0).toFixed(0)}%)`,
        side: isProtective ? 'protective' : 'risk',
        strength: Math.min(100, Math.max(20, weight * 2)),
        weight,
      })
    }

    if (cog?.composite_score != null) {
      const score = Number(cog.composite_score)
      const isProtective = score >= 75
      const weight = Number(contributions.cognitive || 25)
      list.push({
        label: 'Memory & Thinking',
        detail: isProtective
          ? `Strong cognitive score (${score.toFixed(0)}/100)`
          : `Lower cognitive score (${score.toFixed(0)}/100)`,
        side: isProtective ? 'protective' : 'risk',
        strength: Math.min(100, Math.max(20, isProtective ? score : 100 - score)),
        weight,
      })
    }

    if (speech?.dementia_probability != null || acoustic?.vocal_risk_score != null) {
      const p = speech?.dementia_probability != null
        ? Number(speech.dementia_probability)
        : Number(acoustic.vocal_risk_score) / 100
      const isProtective = p < 0.45
      const weight = Number(contributions.sentiment || 20)
      list.push({
        label: 'Voice & Speech Flow',
        detail: isProtective
          ? `Steady speech fluency (${Math.round((1 - p) * 100)}% healthy signal)`
          : `Speech pauses or word-finding strain (${Math.round(p * 100)}% risk signal)`,
        side: isProtective ? 'protective' : 'risk',
        strength: Math.min(100, Math.max(20, isProtective ? (1 - p) * 100 : p * 100)),
        weight,
      })
    }

    if (risk?.overall_risk_score != null) {
      const rScore = Number(risk.overall_risk_score)
      const isProtective = rScore < 35
      const weight = Number(contributions.risk || 15)
      list.push({
        label: 'Health & Lifestyle Risk',
        detail: isProtective
          ? `Low health risk profile (${rScore.toFixed(0)}/100)`
          : `Elevated health risk factors (${rScore.toFixed(0)}/100)`,
        side: isProtective ? 'protective' : 'risk',
        strength: Math.min(100, Math.max(20, isProtective ? 100 - rScore : rScore)),
        weight,
      })
    }

    return list
  }, [mri, results, fusion])

  const riskDrivers = drivers.filter((d) => d.side === 'risk')
  const protectiveDrivers = drivers.filter((d) => d.side === 'protective')

  // Counterfactual: "What would improve this result?"
  const counterfactual = useMemo(() => {
    const cog = results?.cognitive || {}
    const risk = results?.risk_profile || {}
    const speech = results?.audio_transcription || {}
    const acoustic = speech?.acoustic_features || {}
    const rawStage = fusion?.stage || mri?.stage
    const stageIdx = stageToIndex(rawStage)
    if (!rawStage || stageIdx === 0) {
      return null
    }

    const hasCog = cog?.composite_score != null
    const hasRisk = risk?.overall_risk_score != null
    if (!hasCog && !hasRisk) return null

    const currentConfig = {
      mri: {
        enabled: Boolean(mri?.stage && mri.stage !== 'Error'),
        stageIndex: mri?.stage_index != null ? Number(mri.stage_index) : stageToIndex(mri?.stage),
        confidence: Number(mri?.confidence || 75),
      },
      speech: {
        enabled: speech?.dementia_probability != null,
        nlpProb: Number(speech?.dementia_probability ?? 0.5),
        acousticEnabled: acoustic?.vocal_risk_score != null,
        acousticRisk: Number(acoustic?.vocal_risk_score ?? 40) / 100,
      },
      cognitive: {
        enabled: hasCog,
        score: Number(cog?.composite_score ?? 55),
      },
      risk: {
        enabled: hasRisk,
        score: Number(risk?.overall_risk_score ?? 55),
      },
    }

    const improvedCog = hasCog ? Math.min(92, Math.max(Number(cog.composite_score) + 18, 78)) : 80
    const improvedRisk = hasRisk ? Math.max(12, Number(risk.overall_risk_score) - 25) : 20

    const improvedSim = simulateFusion({
      ...currentConfig,
      cognitive: { enabled: true, score: improvedCog },
      risk: { enabled: true, score: improvedRisk },
    })

    return {
      currentStage: fusion?.stage || mri?.stage,
      targetStage: improvedSim.stage,
      improvedCog: Math.round(improvedCog),
      improvedRisk: Math.round(improvedRisk),
      currentCog: hasCog ? Math.round(Number(cog.composite_score)) : null,
      currentRisk: hasRisk ? Math.round(Number(risk.overall_risk_score)) : null,
      shifted: improvedSim.stage !== (fusion?.stage || mri?.stage),
    }
  }, [fusion, mri, results])

  // Cognitive domain pillars (reads CognitiveEvaluator's `domains` / `profile` or legacy `domain_scores`)
  const cogPillars = useMemo(() => {
    const cog = results?.cognitive || {}
    const rawDomains = cog?.domains || cog?.profile || cog?.domain_scores || {}
    const items = []
    for (const [key, val] of Object.entries(rawDomains)) {
      const pct = typeof val === 'object' && val !== null ? val.pct : val
      if (pct == null || Number.isNaN(Number(pct))) continue
      const label =
        (typeof val === 'object' && val?.label) ||
        key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      items.push({ label, value: Number(pct) })
    }
    if (items.length === 0 && cog?.adl_score != null) {
      items.push({ label: 'Daily Function (ADL)', value: Number(cog.adl_score) })
    }
    return items.sort((a, b) => a.value - b.value).slice(0, 6)
  }, [results])

  if (drivers.length === 0) return null

  const agreement = fusion?.modality_agreement

  return (
    <div className="space-y-5">
      {/* 1. Plain-English "Why the AI Said This" Story Card */}
      <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
            <Sparkles size={16} />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-foreground">
              Why the AI Reached This Result (Plain English)
            </h3>
            <p className="text-xs text-foreground-muted">
              Simple breakdown of what raised concern, what looked reassuring, and whether the tests agree
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Concerns */}
          <div className="rounded-xl border border-rose-500/20 bg-surface p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-500 uppercase tracking-wider">
              <TrendingUp size={13} /> Main Concerns
            </div>
            {riskDrivers.length > 0 ? (
              <ul className="space-y-1 text-xs text-foreground leading-relaxed">
                {riskDrivers.map((d, i) => (
                  <li key={i}>
                    <strong>{d.label}:</strong> {d.detail}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-foreground-muted">No major risk signals were flagged across active tests.</p>
            )}
          </div>

          {/* Reassuring */}
          <div className="rounded-xl border border-emerald-500/20 bg-surface p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-500 uppercase tracking-wider">
              <ShieldCheck size={13} /> Reassuring Signs
            </div>
            {protectiveDrivers.length > 0 ? (
              <ul className="space-y-1 text-xs text-foreground leading-relaxed">
                {protectiveDrivers.map((d, i) => (
                  <li key={i}>
                    <strong>{d.label}:</strong> {d.detail}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-foreground-muted">No strongly protective test scores were recorded in this session.</p>
            )}
          </div>

          {/* Agreement */}
          <div className="rounded-xl border border-border bg-surface p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-primary uppercase tracking-wider">
              <Scale size={13} /> Do the Tests Agree?
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              {agreement === 'Full' || agreement === 'High' ? (
                <>
                  <strong>Yes ({agreement} agreement).</strong> Your active tests point in a consistent direction, making this result more reliable.
                </>
              ) : agreement === 'Moderate' || agreement === 'Low' ? (
                <>
                  <strong>Mixed signals ({agreement} agreement).</strong> Some tests look healthy while others show strain—checking reversible causes (sleep, B12, thyroid, hearing) is especially important.
                </>
              ) : (
                <>
                  <strong>Single-test result.</strong> Adding another test (like an MRI or memory check) will make the result much more reliable.
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Visual Tug-of-War Chart (Protective vs Risk) */}
      <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              Protective vs. Risk Tug-of-War
            </h4>
            <p className="text-xs text-foreground-muted">
              Green pulls toward Healthy (CN) · Amber/Red pulls toward Cognitive Change (MCI / AD)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 text-emerald-500">
              <TrendingDown size={12} /> Protective
            </span>
            <span className="inline-flex items-center gap-1 text-rose-500">
              <TrendingUp size={12} /> Risk Signal
            </span>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {drivers.map((d, idx) => {
            const isProt = d.side === 'protective'
            return (
              <div key={idx} className="grid grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-12 sm:col-span-4">
                  <span className="font-bold text-foreground block">{d.label}</span>
                  <span className="text-[11px] text-foreground-muted">{d.detail}</span>
                </div>

                <div className="col-span-10 sm:col-span-7 flex items-center">
                  {/* Left half = Protective, Right half = Risk */}
                  <div className="w-1/2 flex justify-end pr-0.5 bg-surface-secondary/50 rounded-l-md h-4 items-center overflow-hidden">
                    {isProt && (
                      <div
                        className="h-3 rounded-l-md bg-emerald-500 transition-all"
                        style={{ width: `${d.strength}%` }}
                      />
                    )}
                  </div>
                  <div className="w-0.5 h-5 bg-border shrink-0" />
                  <div className="w-1/2 flex justify-start pl-0.5 bg-surface-secondary/50 rounded-r-md h-4 items-center overflow-hidden">
                    {!isProt && (
                      <div
                        className="h-3 rounded-r-md bg-rose-500 transition-all"
                        style={{ width: `${d.strength}%` }}
                      />
                    )}
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-1 text-right font-mono text-[11px] font-bold text-foreground-muted">
                  {Number(d.weight).toFixed(0)}%
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 3. Counterfactual XAI: What Would Improve This Result? */}
      {counterfactual && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-start gap-3">
          <Lightbulb size={18} className="text-emerald-500 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-extrabold text-foreground">
              What Would Improve This Result? (Counterfactual Guide)
            </p>
            <p className="text-foreground-muted">
              {counterfactual.currentRisk !== null && (
                <>
                  Reducing modifiable health risks (blood pressure, sleep quality, hearing, physical activity) from{' '}
                  <strong className="text-foreground">{counterfactual.currentRisk}/100</strong> toward{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.improvedRisk}/100</strong>{' '}
                </>
              )}
              {counterfactual.currentCog !== null && (
                <>
                  alongside improving cognitive engagement from{' '}
                  <strong className="text-foreground">{counterfactual.currentCog}/100</strong> toward{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.improvedCog}/100</strong>{' '}
                </>
              )}
              {counterfactual.shifted ? (
                <>
                  would shift the fused assessment from <strong>{counterfactual.currentStage}</strong> toward{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.targetStage}</strong>.
                </>
              ) : (
                <>
                  would meaningfully lower overall risk burden and strengthen protective reserve.
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {/* 4. Highlighted Speech Transcript + Cognitive Domain Pillars */}
      {(speechText || cogPillars.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {speechText && (
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-foreground">
                  <MessageSquare size={14} className="text-purple-500" /> Speech Marker Highlights
                </span>
                <span className="text-[11px] text-foreground-muted">Highlighted = hesitation / recall words</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-secondary/40 border border-border max-h-40 overflow-y-auto">
                <HighlightedTranscript text={speechText} />
              </div>
            </div>
          )}

          {cogPillars.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-foreground">
                <Brain size={14} className="text-cyan-500" /> Cognitive Domain Breakdown
              </div>
              <div className="space-y-2">
                {cogPillars.map((p) => {
                  const isLow = p.value < 70
                  return (
                    <div key={p.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          {isLow && <AlertTriangle size={11} className="text-amber-500" />}
                          {p.label}
                        </span>
                        <span className="font-mono font-bold text-foreground">{Math.round(p.value)}/100</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isLow ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${Math.min(100, Math.max(0, p.value))}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
