"""
Hybrid Calibrated Probability Fusion Engine for Alzheimer's Disease Assessment.
Combines 3-class probability distributions [P(CN), P(MCI), P(AD)] across
active modalities using normalized Shannon-entropy gating and Jensen-Shannon
divergence agreement.

Note: This is a clinical decision-support heuristic, NOT a clinically validated
diagnostic device.
"""

import math
import numpy as np

from app.ml.stages import STAGE_ORDER, STAGE_INDEX, risk_to_stage_index, cog_to_stage_index

# Base prior weights — sum to 1.0. Speech evidence votes through 'sentiment'
# (the Speech NLP channel); display-only sentiment objects never vote.
DEFAULT_WEIGHTS = {
    'mri':       0.35,
    'cognitive': 0.20,
    'sentiment': 0.35,
    'risk':      0.10,
}

_EPS = 1e-9
_LN3 = math.log(3.0)


def _normalize_probs(probs) -> np.ndarray:
    arr = np.clip(np.asarray(probs, dtype=float), _EPS, None)
    total = float(arr.sum())
    if total <= 0:
        return np.array([1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0], dtype=float)
    return arr / total


def _temperature_scale(probs: np.ndarray, temp: float = 1.15) -> np.ndarray:
    logits = np.log(np.clip(probs, _EPS, 1.0)) / max(temp, 0.1)
    logits -= np.max(logits)
    exp = np.exp(logits)
    return exp / float(exp.sum())


def _shannon_entropy_norm(probs: np.ndarray) -> float:
    p = np.clip(probs, _EPS, 1.0)
    h = -float(np.sum(p * np.log(p)))
    return max(0.0, min(h / _LN3, 1.0))


def _gaussian_stage_probs(score: float, centers=(90.0, 55.0, 15.0), sigma: float = 22.0) -> np.ndarray:
    vals = [math.exp(-0.5 * ((score - c) / sigma) ** 2) for c in centers]
    return _normalize_probs(vals)


class MultimodalFusion:
    def predict(
        self,
        mri_result=None,
        sentiment_result=None,
        cognitive_result=None,
        risk_result=None,
        speech_nlp_result=None,
        **kwargs,
    ) -> dict:
        modalities = {}

        # --- MRI ---
        if mri_result and mri_result.get('stage') and mri_result.get('success') is not False and mri_result.get('stage') != 'Error':
            stage_idx = int(mri_result.get('stage_index', STAGE_INDEX.get(mri_result['stage'], 0)))
            stage_idx = max(0, min(stage_idx, 2))
            raw_conf = float(mri_result.get('confidence', 50))
            conf_norm = max(0.34, min(raw_conf / 100.0, 0.95))

            raw_probs = mri_result.get('probabilities')
            if isinstance(raw_probs, (list, tuple)) and len(raw_probs) == 3:
                probs = _temperature_scale(_normalize_probs(raw_probs), temp=1.15)
            elif isinstance(raw_probs, dict):
                ordered = [
                    raw_probs.get('CN', raw_probs.get(STAGE_ORDER[0], 0.0)),
                    raw_probs.get('MCI', raw_probs.get(STAGE_ORDER[1], 0.0)),
                    raw_probs.get('AD', raw_probs.get(STAGE_ORDER[2], 0.0)),
                ]
                probs = _temperature_scale(_normalize_probs(ordered), temp=1.15)
            else:
                rem = 1.0 - conf_norm
                if stage_idx == 0:
                    probs = _normalize_probs([conf_norm, rem * 0.8, rem * 0.2])
                elif stage_idx == 1:
                    probs = _normalize_probs([rem * 0.5, conf_norm, rem * 0.5])
                else:
                    probs = _normalize_probs([rem * 0.2, rem * 0.8, conf_norm])

            modalities['mri'] = {
                'stage_index': stage_idx,
                'confidence': raw_conf / 100.0,
                'probs': probs,
                'label': f"MRI: {mri_result['stage']} ({raw_conf:.1f}%)",
            }

        # --- Speech NLP (research classifier over the transcript) ---
        # Display-only sentiment objects never vote; only speech_nlp_result votes.
        if speech_nlp_result and speech_nlp_result.get('dementia_probability') is not None:
            p = max(0.0, min(float(speech_nlp_result['dementia_probability']), 1.0))
            speech_conf = max(0.1, min(abs(p - 0.5) * 2.0, 0.9))
            probs = _normalize_probs([
                (1.0 - p) ** 1.5,
                2.0 * p * (1.0 - p),
                p ** 1.5,
            ])
            modalities['sentiment'] = {
                'stage_index': risk_to_stage_index(p * 100.0),
                'confidence': speech_conf,
                'probs': probs,
                'label': f"Speech NLP: P(dementia)={p:.2f} (research model)",
            }

        # --- Cognitive ---
        if cognitive_result and cognitive_result.get('composite_score') is not None:
            tests_completed = cognitive_result.get('tests_completed')
            cog_assessed = (tests_completed > 0) if tests_completed is not None else (cognitive_result.get('composite_score', 0) > 0)
            if cog_assessed:
                cog_score = float(cognitive_result['composite_score'])
                cog_idx = cognitive_result.get('stage_index')
                if cog_idx is None:
                    cog_idx = self._cog_to_stage_index(cog_score)
                cog_conf = abs(cog_score - (cog_idx * 33.3)) / 100.0
                raw_cog_probs = cognitive_result.get('stage_probabilities')
                if isinstance(raw_cog_probs, dict) and all(k in raw_cog_probs for k in ('CN', 'MCI', 'AD')):
                    probs = _normalize_probs([raw_cog_probs['CN'], raw_cog_probs['MCI'], raw_cog_probs['AD']])
                else:
                    probs = _gaussian_stage_probs(cog_score, centers=(90.0, 55.0, 15.0), sigma=22.0)
                modalities['cognitive'] = {
                    'stage_index': int(cog_idx),
                    'confidence': max(0.3, min(cog_conf + 0.4, 0.9)),
                    'probs': probs,
                    'label': f"Cognitive Score: {cog_score:.0f}/100" if cog_score.is_integer() else f"Cognitive Score: {cog_score}/100",
                }

        # --- Risk ---
        if risk_result and risk_result.get('overall_risk_score') is not None:
            factors_assessed = risk_result.get('factors_assessed')
            risk_assessed = (factors_assessed > 0) if factors_assessed is not None else (risk_result.get('overall_risk_score', 0) > 0)
            if risk_assessed:
                risk_val = float(risk_result['overall_risk_score'])
                risk_idx = risk_result.get('stage_index')
                if risk_idx is None:
                    risk_idx = self._risk_to_stage_index(risk_val)
                raw_risk_probs = risk_result.get('stage_probabilities')
                if isinstance(raw_risk_probs, dict) and all(k in raw_risk_probs for k in ('CN', 'MCI', 'AD')):
                    probs = _normalize_probs([raw_risk_probs['CN'], raw_risk_probs['MCI'], raw_risk_probs['AD']])
                else:
                    probs = _gaussian_stage_probs(risk_val, centers=(7.0, 37.0, 80.0), sigma=24.0)
                modalities['risk'] = {
                    'stage_index': int(risk_idx),
                    'confidence': min(max(risk_val / 100.0, 0.0), 1.0),
                    'probs': probs,
                    'label': f"Risk Score: {int(risk_val)}/100" if risk_val.is_integer() else f"Risk Score: {risk_val}/100",
                }

        if not modalities:
            return self._empty_result()

        if len(modalities) == 1:
            key, mod = next(iter(modalities.items()))
            safe_idx = max(0, min(int(mod['stage_index']), len(STAGE_ORDER) - 1))
            safe_conf = max(0.0, min(float(mod['confidence']) * 100, 100.0))
            probs = mod['probs']
            return {
                'stage': STAGE_ORDER[safe_idx],
                'stage_index': safe_idx,
                'confidence': round(safe_conf, 1),
                'stage_probabilities': {
                    'CN': round(float(probs[0]) * 100, 1),
                    'MCI': round(float(probs[1]) * 100, 1),
                    'AD': round(float(probs[2]) * 100, 1),
                },
                'summary': f"Stage interpreted from {key.upper()} analysis only. Not a clinical diagnosis.",
                'method': f'{key.upper()} Only',
                'modality_contributions': {key: 100},
                'modality_agreement': 'N/A',
                'evidence_summary': [mod['label']],
                'active_modalities': list(modalities.keys()),
                'missing_modalities': [k for k in DEFAULT_WEIGHTS if k not in modalities],
                'uncertainty_factors': ['Only one modality available. Add more evidence before clinical interpretation.'],
                'explanation': f"Stage interpreted from {key.upper()} analysis only. Not a clinical diagnosis.",
            }

        # --- Tier 2: Entropy-Gated Calibrated Probability Fusion ---
        base_weights = {k: DEFAULT_WEIGHTS.get(k, 0.10) for k in modalities}
        atten_weights = {}
        for k, mod in modalities.items():
            certainty = 1.0 - _shannon_entropy_norm(mod['probs'])
            atten_weights[k] = base_weights[k] * (0.75 + 0.50 * certainty)

        total_atten = sum(atten_weights.values())
        norm_weights = {k: atten_weights[k] / total_atten for k in modalities}

        fused_probs = np.zeros(3, dtype=float)
        for k, mod in modalities.items():
            fused_probs += norm_weights[k] * mod['probs']
        fused_probs = _normalize_probs(fused_probs)
        fused_idx = int(np.argmax(fused_probs))

        # Jensen-Shannon divergence (normalized) + vote spread for agreement
        mean_entropy = sum(norm_weights[k] * _shannon_entropy_norm(mod['probs']) for k, mod in modalities.items())
        jsd = max(0.0, _shannon_entropy_norm(fused_probs) - mean_entropy)

        indices = [m['stage_index'] for m in modalities.values()]
        max_spread = max(indices) - min(indices)
        if max_spread == 0:
            agreement = 'Full'
            agreement_bonus = 1.0
        elif max_spread == 1:
            agreement = 'High'
            agreement_bonus = 0.92
        elif max_spread == 2:
            agreement = 'Moderate'
            agreement_bonus = 0.78
        else:
            agreement = 'Low'
            agreement_bonus = 0.65

        fused_conf = round(float(fused_probs[fused_idx]) * agreement_bonus * 100.0, 1)
        fused_conf = max(10.0, min(fused_conf, 99.0))

        epistemic_uncertainty = round(float(np.var(indices)) if len(indices) > 1 else 0.0, 3)

        contributions = {k: round(norm_weights[k] * 100, 1) for k in modalities}
        evidence = [m['label'] for m in modalities.values()]

        method_parts = [k.upper() for k in modalities]
        method = f"Multimodal Fusion ({' + '.join(method_parts)})"

        explanation = (
            f"Calibrated Multimodal Fusion: '{STAGE_ORDER[fused_idx]}' from "
            f"{len(modalities)} modalities. Modality Agreement: {agreement}. "
            + '; '.join(evidence) + '. '
            + 'Note: Heuristic interpretation only, not a medical diagnosis.'
        )

        return {
            'stage': STAGE_ORDER[fused_idx],
            'stage_index': fused_idx,
            'confidence': fused_conf,
            'stage_probabilities': {
                'CN': round(float(fused_probs[0]) * 100, 1),
                'MCI': round(float(fused_probs[1]) * 100, 1),
                'AD': round(float(fused_probs[2]) * 100, 1),
            },
            'js_divergence': round(jsd, 4),
            'summary': explanation,
            'epistemic_uncertainty': epistemic_uncertainty,
            'method': method,
            'fusion_architecture': 'hybrid_attentive_evidential',
            'modality_contributions': contributions,
            'modality_agreement': agreement,
            'evidence_summary': evidence,
            'active_modalities': list(modalities.keys()),
            'missing_modalities': [k for k in DEFAULT_WEIGHTS if k not in modalities],
            'uncertainty_factors': self._uncertainty_factors(modalities, agreement),
            'explanation': explanation,
        }

    @staticmethod
    def _risk_to_stage_index(risk_score: float) -> int:
        return risk_to_stage_index(risk_score)

    @staticmethod
    def _cog_to_stage_index(composite: float) -> int:
        return cog_to_stage_index(composite)

    @staticmethod
    def _empty_result() -> dict:
        return {
            'stage': None,
            'stage_index': None,
            'confidence': 0,
            'summary': 'No modality data available for fusion.',
            'method': 'No Data',
            'modality_contributions': {},
            'modality_agreement': 'N/A',
            'evidence_summary': [],
            'active_modalities': [],
            'missing_modalities': list(DEFAULT_WEIGHTS.keys()),
            'uncertainty_factors': ['No modality data available.'],
            'explanation': 'No modality data available for fusion.',
        }

    @staticmethod
    def _uncertainty_factors(modalities: dict, agreement: str) -> list:
        factors = []
        if len(modalities) < 3:
            factors.append('Fewer than three modalities were available.')
        if 'mri' not in modalities:
            factors.append('MRI evidence was not available.')
        if 'cognitive' not in modalities:
            factors.append('Cognitive evidence was not available.')
        if 'risk' not in modalities:
            factors.append('Clinical risk profile was not available.')
        if 'sentiment' not in modalities:
            factors.append('Speech NLP evidence was not available.')
        if agreement in ('Moderate', 'Low'):
            factors.append(f'Modality agreement is {agreement.lower()}.')
        return factors
