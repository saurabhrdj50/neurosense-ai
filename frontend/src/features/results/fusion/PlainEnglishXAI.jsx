import React, { useMemo } from 'react'
import {
  Sparkles,
  TrendingUp,
  Scale,
  Lightbulb,
  ShieldCheck,
} from 'lucide-react'
import { simulateFusion, stageToIndex } from '../../admin/utils/fusionMath'

export default function PlainEnglishXAI({ results = {}, fusion = {}, mri = {} }) {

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
      const weight = Number(contributions.mri ?? 0)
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
      const weight = Number(contributions.cognitive ?? 0)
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
      const weight = Number(contributions.sentiment ?? 0)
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
      const weight = Number(contributions.risk ?? 0)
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
        confidence: Number(mri?.confidence ?? 0),
      },
      speech: {
        enabled: speech?.dementia_probability != null,
        nlpProb: Number(speech?.dementia_probability ?? 0),
        acousticEnabled: acoustic?.vocal_risk_score != null,
        acousticRisk: Number(acoustic?.vocal_risk_score ?? 0) / 100,
      },
      cognitive: {
        enabled: hasCog,
        score: Number(cog?.composite_score ?? 0),
      },
      risk: {
        enabled: hasRisk,
        score: Number(risk?.overall_risk_score ?? 0),
      },
    }

    const improvedCog = hasCog ? Math.min(92, Math.max(Number(cog.composite_score) + 18, 78)) : null
    const improvedRisk = hasRisk ? Math.max(12, Number(risk.overall_risk_score) - 25) : null

    const improvedSim = simulateFusion({
      ...currentConfig,
      cognitive: hasCog ? { enabled: true, score: improvedCog } : currentConfig.cognitive,
      risk: hasRisk ? { enabled: true, score: improvedRisk } : currentConfig.risk,
    })

    return {
      currentStage: fusion?.stage || mri?.stage,
      targetStage: improvedSim.stage,
      improvedCog: improvedCog !== null ? Math.round(improvedCog) : null,
      improvedRisk: improvedRisk !== null ? Math.round(improvedRisk) : null,
      currentCog: hasCog ? Math.round(Number(cog.composite_score)) : null,
      currentRisk: hasRisk ? Math.round(Number(risk.overall_risk_score)) : null,
      shifted: improvedSim.stage !== (fusion?.stage || mri?.stage),
    }
  }, [fusion, mri, results])

  if (drivers.length === 0) return null

  const agreement = fusion?.modality_agreement

  return (
    <div className="space-y-4">
      {/* 1. Plain-English 3-Box Summary */}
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
            <p className="text-xs text-foreground-muted">No major concerns flagged.</p>
          )}
        </div>

        {/* Good Signs */}
        <div className="rounded-xl border border-emerald-500/20 bg-surface p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-500 uppercase tracking-wider">
            <ShieldCheck size={13} /> Good Signs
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
            <p className="text-xs text-foreground-muted">No strong reassuring signals recorded.</p>
          )}
        </div>

        {/* Agreement */}
        <div className="rounded-xl border border-border bg-surface p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-primary uppercase tracking-wider">
            <Scale size={13} /> Do Tests Agree?
          </div>
          <p className="text-xs text-foreground leading-relaxed">
            {agreement === 'Full' || agreement === 'High' ? (
              <>
                <strong>Yes ({agreement}).</strong> Tests point in the same direction.
              </>
            ) : agreement === 'Moderate' || agreement === 'Low' ? (
              <>
                <strong>Mixed ({agreement}).</strong> Some tests look healthy while others show strain.
              </>
            ) : (
              <>
                <strong>Single test.</strong> Adding more tests improves reliability.
              </>
            )}
          </p>
        </div>
      </div>

      {/* 2. How to Improve */}
      {counterfactual && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-start gap-3">
          <Lightbulb size={18} className="text-emerald-500 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs leading-relaxed">
            <p className="font-extrabold text-foreground">How to Improve This</p>
            <p className="text-foreground-muted">
              {counterfactual.currentRisk !== null && (
                <>
                  Lowering health risks from <strong className="text-foreground">{counterfactual.currentRisk}/100</strong> to{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.improvedRisk}/100</strong>{' '}
                </>
              )}
              {counterfactual.currentCog !== null && (
                <>
                  and boosting memory score from <strong className="text-foreground">{counterfactual.currentCog}/100</strong> to{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.improvedCog}/100</strong>{' '}
                </>
              )}
              {counterfactual.shifted ? (
                <>
                  could move the result from <strong>{counterfactual.currentStage}</strong> toward{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">{counterfactual.targetStage}</strong>.
                </>
              ) : (
                <>would further lower overall risk.</>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
