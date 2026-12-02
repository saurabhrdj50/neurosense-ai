// Exact JavaScript mirror of backend/app/ml/fusion/engine.py
// Used by the Admin "Fusion & Formulas" interactive simulator & explainer.

export const STAGE_ORDER = ['CN', 'MCI', 'AD']

export const DEFAULT_WEIGHTS = {
  mri: 0.40,
  cognitive: 0.25,
  sentiment: 0.20,
  risk: 0.15,
}

export const MODALITY_LABELS = {
  mri: 'MRI (ResNet-18/50)',
  cognitive: 'Cognitive (MMSE/MoCA/CDR)',
  sentiment: 'Speech (Tier-1 NLP + DSP)',
  risk: 'Clinical Risk Profile',
}

const EPS = 1e-9
const LN3 = Math.log(3.0)

export function normalizeProbs(probs) {
  const clipped = probs.map((v) => Math.max(EPS, Number(v) || 0))
  const total = clipped.reduce((a, b) => a + b, 0)
  if (total <= 0) return [1 / 3, 1 / 3, 1 / 3]
  return clipped.map((v) => v / total)
}

export function temperatureScale(probs, temp = 1.15) {
  const t = Math.max(temp, 0.1)
  const logits = probs.map((p) => Math.log(Math.min(Math.max(p, EPS), 1.0)) / t)
  const maxL = Math.max(...logits)
  const exp = logits.map((l) => Math.exp(l - maxL))
  const sumExp = exp.reduce((a, b) => a + b, 0)
  return exp.map((e) => e / sumExp)
}

export function shannonEntropyNorm(probs) {
  let h = 0
  for (const raw of probs) {
    const p = Math.min(Math.max(raw, EPS), 1.0)
    h -= p * Math.log(p)
  }
  return Math.max(0.0, Math.min(h / LN3, 1.0))
}

export function gaussianStageProbs(score, centers = [90.0, 55.0, 15.0], sigma = 22.0) {
  const vals = centers.map((c) => Math.exp(-0.5 * ((score - c) / sigma) ** 2))
  return normalizeProbs(vals)
}

export function cogToStageIndex(score) {
  // Matches backend/app/ml/stages.py::cog_to_stage_index
  if (score >= 80) return 0
  if (score >= 30) return 1
  return 2
}

export function riskToStageIndex(score) {
  // Matches backend/app/ml/stages.py::risk_to_stage_index
  if (score >= 60) return 2
  if (score >= 15) return 1
  return 0
}

export function stageToIndex(stage) {
  if (!stage) return 0
  const s = String(stage).trim().toUpperCase()
  if (s === 'AD' || s.includes('ALZHEIMER') || s.includes('(AD)') || s.includes('MODERATE DEMENTED') || s.includes('SEVERE DEMENTED')) {
    return 2
  }
  if (s === 'MCI' || s.includes('MILD') || s.includes('(MCI)') || s.includes('VERY MILD')) {
    return 1
  }
  return 0
}

export function buildGaussianCurveData(centers, sigma, step = 5) {
  const rows = []
  for (let s = 0; s <= 100; s += step) {
    const [cn, mci, ad] = gaussianStageProbs(s, centers, sigma)
    rows.push({
      score: s,
      CN: Number((cn * 100).toFixed(1)),
      MCI: Number((mci * 100).toFixed(1)),
      AD: Number((ad * 100).toFixed(1)),
    })
  }
  return rows
}

/**
 * Simulate the full Two-Tier Hybrid Calibrated Probability Fusion pipeline.
 *
 * @param {object} config
 * @param {object} config.mri       { enabled, stageIndex (0|1|2), confidence (34..99) }
 * @param {object} config.speech    { enabled, nlpProb (0..1), acousticEnabled, acousticRisk (0..1) }
 * @param {object} config.cognitive { enabled, score (0..100) }
 * @param {object} config.risk      { enabled, score (0..100) }
 */
export function simulateFusion(config) {
  const modalities = {}

  if (config.mri?.enabled) {
    const stageIdx = Math.max(0, Math.min(2, Number(config.mri.stageIndex) || 0))
    const rawConf = Math.max(34, Math.min(99, Number(config.mri.confidence) || 50))
    const confNorm = Math.max(0.34, Math.min(rawConf / 100.0, 0.95))
    const rem = 1.0 - confNorm
    let rawProbs
    if (stageIdx === 0) rawProbs = [confNorm, rem * 0.8, rem * 0.2]
    else if (stageIdx === 1) rawProbs = [rem * 0.5, confNorm, rem * 0.5]
    else rawProbs = [rem * 0.2, rem * 0.8, confNorm]

    // Mirror temperature scaling (T = 1.15)
    const probs = temperatureScale(normalizeProbs(rawProbs), 1.15)
    modalities.mri = {
      key: 'mri',
      label: MODALITY_LABELS.mri,
      stageIndex: stageIdx,
      confidence: rawConf / 100.0,
      rawSummary: `${STAGE_ORDER[stageIdx]} (${rawConf.toFixed(0)}%)`,
      probs,
      entropy: shannonEntropyNorm(probs),
    }
  }

  let speechTier1 = null
  if (config.speech?.enabled) {
    const pNlp = Math.max(0, Math.min(1, Number(config.speech.nlpProb) || 0))
    const hasAcoustic = Boolean(config.speech.acousticEnabled)
    const pAc = Math.max(0, Math.min(1, Number(config.speech.acousticRisk) || 0))
    const pFusedSpeech = hasAcoustic ? 0.75 * pNlp + 0.25 * pAc : pNlp
    speechTier1 = { pNlp, pAc: hasAcoustic ? pAc : null, pFusedSpeech }

    const probs = normalizeProbs([
      (1.0 - pFusedSpeech) ** 1.5,
      2.0 * pFusedSpeech * (1.0 - pFusedSpeech),
      pFusedSpeech ** 1.5,
    ])
    const speechConf = Math.max(0.1, Math.min(Math.abs(pFusedSpeech - 0.5) * 2.0, 0.9))
    modalities.sentiment = {
      key: 'sentiment',
      label: MODALITY_LABELS.sentiment,
      stageIndex: riskToStageIndex(pFusedSpeech * 100.0),
      confidence: speechConf,
      rawSummary: `P(dementia)=${pFusedSpeech.toFixed(2)}`,
      probs,
      entropy: shannonEntropyNorm(probs),
    }
  }

  if (config.cognitive?.enabled) {
    const score = Math.max(0, Math.min(100, Number(config.cognitive.score) || 0))
    const cogIdx = cogToStageIndex(score)
    const cogConf = Math.abs(score - cogIdx * 33.3) / 100.0
    const probs = gaussianStageProbs(score, [90.0, 55.0, 15.0], 22.0)
    modalities.cognitive = {
      key: 'cognitive',
      label: MODALITY_LABELS.cognitive,
      stageIndex: cogIdx,
      confidence: Math.max(0.3, Math.min(cogConf + 0.4, 0.9)),
      rawSummary: `${score.toFixed(0)}/100`,
      probs,
      entropy: shannonEntropyNorm(probs),
    }
  }

  if (config.risk?.enabled) {
    const score = Math.max(0, Math.min(100, Number(config.risk.score) || 0))
    const probs = gaussianStageProbs(score, [7.0, 37.0, 80.0], 24.0)
    modalities.risk = {
      key: 'risk',
      label: MODALITY_LABELS.risk,
      stageIndex: riskToStageIndex(score),
      confidence: Math.min(Math.max(score / 100.0, 0.0), 1.0),
      rawSummary: `${score.toFixed(0)}/100`,
      probs,
      entropy: shannonEntropyNorm(probs),
    }
  }

  const activeKeys = Object.keys(modalities)
  if (activeKeys.length === 0) {
    return {
      empty: true,
      stage: null,
      stageIndex: null,
      confidence: 0,
      probs: [1 / 3, 1 / 3, 1 / 3],
      agreement: 'N/A',
      agreementBonus: 0,
      jsd: 0,
      epistemicUncertainty: 0,
      modalities: {},
      weights: {},
      speechTier1,
    }
  }

  if (activeKeys.length === 1) {
    const only = modalities[activeKeys[0]]
    const safeConf = Math.max(0.0, Math.min((Number(only.confidence) || 0) * 100.0, 100.0))
    return {
      empty: false,
      singleModality: true,
      stage: STAGE_ORDER[only.stageIndex],
      stageIndex: only.stageIndex,
      confidence: Number(safeConf.toFixed(1)),
      probs: only.probs,
      agreement: 'N/A (Single Modality)',
      agreementBonus: 1.0,
      jsd: 0,
      epistemicUncertainty: 0,
      modalities,
      weights: {
        [only.key]: {
          base: DEFAULT_WEIGHTS[only.key],
          certainty: 1 - only.entropy,
          attentive: 1.0,
          normalized: 1.0,
        },
      },
      speechTier1,
    }
  }

  // Tier 2: Entropy-Gated Calibrated Probability Fusion
  const atten = {}
  let totalAtten = 0
  for (const k of activeKeys) {
    const base = DEFAULT_WEIGHTS[k] ?? 0.10
    const certainty = 1.0 - modalities[k].entropy
    const a = base * (0.75 + 0.50 * certainty)
    atten[k] = { base, certainty, attentive: a, normalized: 0 }
    totalAtten += a
  }
  for (const k of activeKeys) {
    atten[k].normalized = atten[k].attentive / totalAtten
  }

  let fused = [0, 0, 0]
  for (const k of activeKeys) {
    const w = atten[k].normalized
    fused = fused.map((acc, idx) => acc + w * modalities[k].probs[idx])
  }
  fused = normalizeProbs(fused)
  const fusedIdx = fused.indexOf(Math.max(...fused))

  const meanEntropy = activeKeys.reduce(
    (sum, k) => sum + atten[k].normalized * modalities[k].entropy,
    0,
  )
  const jsd = Math.max(0.0, shannonEntropyNorm(fused) - meanEntropy)

  const indices = activeKeys.map((k) => modalities[k].stageIndex)
  const spread = Math.max(...indices) - Math.min(...indices)
  let agreement = 'Low'
  let agreementBonus = 0.65
  if (spread === 0) {
    agreement = 'Full'
    agreementBonus = 1.0
  } else if (spread === 1) {
    agreement = 'High'
    agreementBonus = 0.92
  } else if (spread === 2) {
    agreement = 'Moderate'
    agreementBonus = 0.78
  }

  const rawConf = fused[fusedIdx] * agreementBonus * 100.0
  const confidence = Number(Math.max(10.0, Math.min(rawConf, 99.0)).toFixed(1))

  const meanIdx = indices.reduce((a, b) => a + b, 0) / indices.length
  const variance = indices.reduce((sum, x) => sum + (x - meanIdx) ** 2, 0) / indices.length

  return {
    empty: false,
    singleModality: false,
    stage: STAGE_ORDER[fusedIdx],
    stageIndex: fusedIdx,
    confidence,
    probs: fused,
    agreement,
    agreementBonus,
    jsd: Number(jsd.toFixed(4)),
    epistemicUncertainty: Number(variance.toFixed(3)),
    modalities,
    weights: atten,
    speechTier1,
  }
}

