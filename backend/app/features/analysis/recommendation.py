"""
Smart Recommendation Service
Generates personalized medical and lifestyle recommendations based on 
the Alzheimer's risk assessment results.
"""

from typing import Dict, Any, List

from app.ml.stages import normalize_stage_name


class RecommendationService:
    """Generate personalized recommendations based on analysis results."""

    MEDICAL_REFERRALS = {
        'Cognitively Normal (CN)': [
            {'specialist': 'Primary Care Physician', 'reason': 'Regular wellness check', 'urgency': 'routine'},
            {'specialist': 'Neurologist', 'reason': 'Baseline cognitive evaluation', 'urgency': 'optional'}
        ],
        'Mild Cognitive Impairment (MCI)': [
            {'specialist': 'Neurologist', 'reason': 'Early-stage cognitive assessment and treatment planning', 'urgency': 'recommended'},
            {'specialist': 'Memory Clinic', 'reason': 'Comprehensive cognitive evaluation', 'urgency': 'recommended'},
            {'specialist': 'Geriatric Specialist', 'reason': 'Comprehensive geriatric assessment', 'urgency': 'recommended'},
            {'specialist': 'Psychiatrist', 'reason': 'Mood and behavioral assessment', 'urgency': 'optional'}
        ],
        "Alzheimer's Disease (AD)": [
            {'specialist': 'Neurologist', 'reason': 'Urgent neurological evaluation', 'urgency': 'urgent'},
            {'specialist': 'Memory Clinic', 'reason': 'Comprehensive assessment and care planning', 'urgency': 'urgent'},
            {'specialist': 'Geriatric Specialist', 'reason': 'Coordinate overall care', 'urgency': 'important'},
            {'specialist': 'Psychiatrist', 'reason': 'Manage behavioral symptoms', 'urgency': 'important'},
            {'specialist': 'Social Worker', 'reason': 'Caregiver support and resources', 'urgency': 'important'}
        ]
    }

    LIFESTYLE_TIPS = {
        'Cognitively Normal (CN)': [
            {'category': 'Cognitive', 'tip': 'Engage in regular mental stimulation - puzzles, reading, learning new skills'},
            {'category': 'Physical', 'tip': 'Maintain 150 minutes of moderate exercise per week'},
            {'category': 'Social', 'tip': 'Stay socially active with friends and family'},
            {'category': 'Diet', 'tip': 'Follow a Mediterranean-style diet rich in vegetables and fish'},
            {'category': 'Sleep', 'tip': 'Aim for 7-8 hours of quality sleep each night'}
        ],
        'Mild Cognitive Impairment (MCI)': [
            {'category': 'Cognitive', 'tip': 'Structured daily routines with meaningful activities and brain training'},
            {'category': 'Physical', 'tip': 'Regular aerobic exercise such as walking, swimming, or tai chi'},
            {'category': 'Diet', 'tip': 'Adopt MIND diet - leafy greens, berries, nuts, olive oil'},
            {'category': 'Memory', 'tip': 'Use memory aids - calendars, notes, phone reminders'},
            {'category': 'Safety', 'tip': 'Home safety evaluation and modifications'},
            {'category': 'Caregiver', 'tip': 'Involve family in care planning and daily support'}
        ],
        "Alzheimer's Disease (AD)": [
            {'category': 'Care', 'tip': 'Consider professional caregiving support'},
            {'category': 'Safety', 'tip': '24-hour supervision may be necessary'},
            {'category': 'Physical', 'tip': 'Assistive devices for mobility; regular gentle movement'},
            {'category': 'Communication', 'tip': 'Use simple, clear communication techniques'},
            {'category': 'Quality of Life', 'tip': 'Focus on comfort, dignity, and meaningful activities'}
        ]
    }

    ADDITIONAL_RESOURCES = [
        {'type': 'Organization', 'name': 'Alzheimer\'s Association', 'resource': 'Helpline: 800-272-3900'},
        {'type': 'Organization', 'name': 'Alzheimer\'s Foundation', 'resource': 'www.alzfdn.org'},
        {'type': 'Support', 'name': 'Caregiver Support Groups', 'resource': 'Local and online options available'},
        {'type': 'Research', 'name': 'Clinical Trials', 'resource': 'Visit clinicaltrials.gov for participation opportunities'}
    ]

    def generate_recommendations(self, results: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate comprehensive recommendations based on analysis results.
        
        Parameters
        ----------
        results : dict
            Complete analysis results
        
        Returns
        -------
        dict with medical, lifestyle, and resource recommendations
        """
        final_stage = results.get('final_stage', {})
        risk_profile = results.get('risk_profile', {})

        stage = normalize_stage_name(final_stage.get('stage'))
        confidence = final_stage.get('confidence', 0)

        if not stage:
            # A missing/failed fusion must NOT default to 'Cognitively Normal (CN)' — a
            # failed assessment silently producing healthy-patient advice is
            # the worst possible failure mode for a clinical tool.
            return {
                'stage': None,
                'confidence': confidence,
                'assessment_incomplete': True,
                'medical_recommendations': {
                    'referrals': [{
                        'specialist': 'Neurologist',
                        'reason': 'Assessment incomplete — no fused stage available; clinical review required',
                        'urgency': 'important',
                    }],
                    'urgency_level': 'Important',
                    'follow_up': 'Repeat the assessment once modality data is complete',
                },
                'lifestyle_recommendations': {
                    'tips': [],
                    'focus_areas': ['Complete the assessment before interpreting recommendations'],
                    'goals': [],
                },
                'resources': self.ADDITIONAL_RESOURCES,
                'summary': (
                    'The assessment did not produce a fused stage (missing or failed '
                    'modalities). Recommendations are withheld rather than defaulting '
                    'to a healthy interpretation.'
                ),
            }

        medical = self._get_medical_recommendations(stage, confidence, risk_profile, results)
        lifestyle = self._get_lifestyle_recommendations(stage, risk_profile, results)
        resources = self._get_resources(stage)
        
        return {
            'stage': stage,
            'confidence': confidence,
            'medical_recommendations': medical,
            'lifestyle_recommendations': lifestyle,
            'resources': resources,
            'summary': self._generate_summary(stage, confidence, medical, lifestyle)
        }

    def _get_medical_recommendations(
        self, 
        stage: str, 
        confidence: float,
        risk_profile: Dict,
        results: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """Generate medical referral recommendations."""
        results = results or {}
        final_stage = results.get('final_stage') or {}
        audio_tx = results.get('audio_transcription') or {}
        acoustic = audio_tx.get('acoustic_features') or {}

        referrals = self.MEDICAL_REFERRALS.get(stage, self.MEDICAL_REFERRALS['Cognitively Normal (CN)'])
        
        adjusted_referrals = []
        for ref in referrals:
            adjusted = ref.copy()
            adjusted.setdefault('reason_tag', f'{stage} Guideline')
            if confidence < 60:
                adjusted['note'] = 'Confirm with additional testing'
            adjusted_referrals.append(adjusted)
        
        modifiable_risk = risk_profile.get('modifiable_risk', 0)
        if modifiable_risk > 40:
            adjusted_referrals.append({
                'specialist': 'Lifestyle Medicine Physician',
                'reason': 'Target modifiable cardiovascular, sleep, and metabolic risk factors',
                'urgency': 'recommended',
                'reason_tag': f'Modifiable Risk ({modifiable_risk:.0f}%)',
            })

        agreement = final_stage.get('modality_agreement')
        if agreement in ('Moderate', 'Low'):
            adjusted_referrals.append({
                'specialist': 'Reversible-Cause Workup (PCP / Neuro)',
                'reason': 'Tests show mixed signals — screen Vitamin B12, Thyroid (TSH), sleep apnea, and current medications before concluding',
                'urgency': 'recommended',
                'reason_tag': f'Modality Disagreement ({agreement})',
            })

        missing = final_stage.get('missing_modalities') or []
        if 'mri' in missing and stage != 'Cognitively Normal (CN)':
            adjusted_referrals.append({
                'specialist': 'Structural Brain MRI',
                'reason': 'No MRI scan was included — imaging helps confirm cortical or hippocampal patterns',
                'urgency': 'recommended',
                'reason_tag': 'Missing MRI',
            })

        vocal_risk = acoustic.get('vocal_risk_score')
        speech_prob = audio_tx.get('dementia_probability')
        if (vocal_risk is not None and float(vocal_risk) >= 60) or (speech_prob is not None and float(speech_prob) >= 0.65):
            adjusted_referrals.append({
                'specialist': 'Speech-Language Pathologist (SLP)',
                'reason': 'Elevated speech pauses or vocal strain detected — evaluate word-finding and communication pacing',
                'urgency': 'recommended',
                'reason_tag': 'Vocal / Speech Biomarkers',
            })

        factor_details = risk_profile.get('factor_details') or {}
        if (factor_details.get('hearing_loss') or {}).get('risk_score', 0) > 50:
            adjusted_referrals.append({
                'specialist': 'Audiologist',
                'reason': 'Untreated hearing loss increases cognitive load — hearing evaluation and aid fitting can help protect memory',
                'urgency': 'recommended',
                'reason_tag': 'Hearing Loss Risk',
            })
        
        return {
            'referrals': adjusted_referrals,
            'urgency_level': self._get_urgency_level(stage),
            'follow_up': self._get_follow_up_schedule(stage)
        }

    def _get_urgency_level(self, stage: str) -> str:
        """Determine urgency level based on stage."""
        urgency_map = {
            'Cognitively Normal (CN)': 'Routine (annual)',
            'Mild Cognitive Impairment (MCI)': '6-12 months',
            "Alzheimer's Disease (AD)": 'Immediate'
        }
        return urgency_map.get(stage, 'Routine')

    def _get_follow_up_schedule(self, stage: str) -> str:
        """Get recommended follow-up schedule."""
        schedule_map = {
            'Cognitively Normal (CN)': 'Annual cognitive screening',
            'Mild Cognitive Impairment (MCI)': 'Every 6 months',
            "Alzheimer's Disease (AD)": 'As needed, or monthly'
        }
        return schedule_map.get(stage, 'As recommended by physician')

    def _get_lifestyle_recommendations(
        self, 
        stage: str,
        risk_profile: Dict,
        results: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """Generate lifestyle recommendations."""
        results = results or {}
        base_tips = self.LIFESTYLE_TIPS.get(stage, self.LIFESTYLE_TIPS['Cognitively Normal (CN)'])
        
        factor_details = risk_profile.get('factor_details', {})
        prioritized_tips = self._prioritize_by_risk_factors(base_tips, factor_details, results)
        
        return {
            'tips': prioritized_tips,
            'focus_areas': self._identify_focus_areas(stage, risk_profile),
            'goals': self._set_lifestyle_goals(stage)
        }

    def _prioritize_by_risk_factors(
        self, 
        tips: List[Dict],
        factor_details: Dict,
        results: Dict[str, Any] = None,
    ) -> List[Dict]:
        """Prioritize lifestyle tips and inject targeted, cause-linked actions."""
        results = results or {}
        high_risk_factors = [
            k for k, v in factor_details.items() 
            if v.get('risk_score', 0) > 50 and v.get('modifiable', False)
        ]
        
        # Keys must match the factor keys emitted by ml/risk (FACTOR_CONFIG /
        # LEGACY_FACTOR_CONFIG).
        category_priority = {
            'physical_inactivity': 'Physical',
            'physical_activity': 'Physical',   # legacy key
            'sleep_issues': 'Sleep',
            'social_isolation': 'Social',
            'smoking': 'Physical',
            'alcohol_excess': 'Diet',
            'hypertension': 'Medical',
            'diabetes': 'Diet',
            'obesity': 'Diet',
            'depression': 'Mental Health',
            'hearing_loss': 'Medical',
        }
        
        priority_categories = set()
        for factor in high_risk_factors:
            if factor in category_priority:
                priority_categories.add(category_priority[factor])

        # Add concrete cause-linked tips for factors that lacked category tips
        targeted_tips: List[Dict] = []
        factor_tip_map = {
            'hearing_loss': {
                'category': 'Medical',
                'tip': 'Schedule an audiology hearing check — treating hearing loss is one of the highest-impact steps to reduce brain fatigue',
                'priority': 'high',
                'reason_tag': 'Hearing Loss Risk',
            },
            'hypertension': {
                'category': 'Medical',
                'tip': 'Monitor blood pressure weekly and review vascular targets with your doctor to protect brain blood flow',
                'priority': 'high',
                'reason_tag': 'Blood Pressure Risk',
            },
            'diabetes': {
                'category': 'Diet',
                'tip': 'Keep blood sugar steady with balanced low-glycemic meals and regular HbA1c checks',
                'priority': 'high',
                'reason_tag': 'Metabolic Risk',
            },
            'depression': {
                'category': 'Mental Health',
                'tip': 'Discuss mood, stress, or low energy with your clinician (PHQ-9 check) — treating depression often improves memory',
                'priority': 'high',
                'reason_tag': 'Mood / Depression Risk',
            },
            'sleep_issues': {
                'category': 'Sleep',
                'tip': 'Ask about sleep apnea screening and keep a fixed bedtime — deep sleep clears brain waste overnight',
                'priority': 'high',
                'reason_tag': 'Sleep Quality Risk',
            },
        }
        for factor in high_risk_factors:
            if factor in factor_tip_map:
                targeted_tips.append(factor_tip_map[factor])

        # Cognitive domain triggers (reads CognitiveEvaluator's `domains`/`profile` + legacy `adl_score`)
        cog = results.get('cognitive') or {}
        domains = cog.get('domains') or cog.get('profile') or cog.get('domain_scores') or {}

        def _domain_pct(key: str):
            entry = domains.get(key)
            if isinstance(entry, dict):
                return entry.get('pct')
            return entry

        exec_pct = _domain_pct('executive_function') or _domain_pct('problem_solving')
        mem_pct = _domain_pct('delayed_memory') or _domain_pct('episodic_memory')
        adl_score = _domain_pct('adl') or _domain_pct('functional') or cog.get('adl_score')

        if (adl_score is not None and float(adl_score) < 70) or (exec_pct is not None and float(exec_pct) < 60):
            targeted_tips.append({
                'category': 'Safety',
                'tip': 'Use a 7-day pill organizer with phone alarms and simplify multi-step daily tasks (consider Occupational Therapy home check)',
                'priority': 'high',
                'reason_tag': 'Executive / Daily Function',
            })
        if mem_pct is not None and float(mem_pct) < 60:
            targeted_tips.append({
                'category': 'Memory',
                'tip': 'Use written daily calendars, labeled drawers, and spaced-repetition reminders to support delayed recall',
                'priority': 'high',
                'reason_tag': 'Memory Recall Domain',
            })

        prioritized = list(targeted_tips)
        for tip in tips:
            tip_copy = tip.copy()
            if tip['category'] in priority_categories:
                tip_copy['priority'] = 'high'
                tip_copy.setdefault('reason_tag', f"{tip['category']} Risk Factor")
            else:
                tip_copy['priority'] = 'normal'
                tip_copy.setdefault('reason_tag', 'Brain Health Support')
            prioritized.append(tip_copy)
        
        prioritized.sort(key=lambda x: 0 if x.get('priority') == 'high' else 1)
        
        return prioritized

    def _identify_focus_areas(
        self, 
        stage: str,
        risk_profile: Dict
    ) -> List[str]:
        """Identify key areas to focus on."""
        focus_areas = []
        
        modifiable = risk_profile.get('modifiable_risk', 0)
        
        if modifiable > 50:
            focus_areas.append('Significant lifestyle modifications needed')
        elif modifiable > 30:
            focus_areas.append('Moderate lifestyle changes recommended')
        
        if stage in ['Mild Cognitive Impairment (MCI)', "Alzheimer's Disease (AD)"]:
            focus_areas.append('Caregiver support and planning')
            focus_areas.append('Safety considerations')

        if stage == 'Cognitively Normal (CN)':
            focus_areas.append('Prevention and maintenance')

        return focus_areas if focus_areas else ['General wellness']

    def _set_lifestyle_goals(self, stage: str) -> List[Dict]:
        """Set achievable lifestyle goals."""
        goals_map = {
            'Cognitively Normal (CN)': [
                {'goal': 'Maintain cognitive engagement', 'timeline': 'Ongoing'},
                {'goal': 'Regular exercise routine', 'timeline': 'Weekly'},
                {'goal': 'Social activity participation', 'timeline': 'Weekly'}
            ],
            'Mild Cognitive Impairment (MCI)': [
                {'goal': 'Daily cognitive exercises', 'timeline': 'Daily'},
                {'goal': 'Increase physical activity', 'timeline': 'Within 1 month'},
                {'goal': 'Memory aid implementation', 'timeline': 'Within 2 weeks'},
                {'goal': 'Establish daily routine', 'timeline': 'Within 1 week'}
            ],
            "Alzheimer's Disease (AD)": [
                {'goal': 'Care plan implementation', 'timeline': 'Immediate'},
                {'goal': 'Safety modifications', 'timeline': 'Immediate'},
                {'goal': 'Caregiver support network', 'timeline': 'Immediate'}
            ]
        }
        return goals_map.get(stage, goals_map['Cognitively Normal (CN)'])

    def _get_resources(self, stage: str) -> List[Dict]:
        """Get helpful resources."""
        resources = self.ADDITIONAL_RESOURCES.copy()
        
        if stage in ['Mild Cognitive Impairment (MCI)', "Alzheimer's Disease (AD)"]:
            resources.append({
                'type': 'Caregiver',
                'name': 'Caregiver Training Programs',
                'resource': 'Available through local health services'
            })
            resources.append({
                'type': 'Financial',
                'name': 'Medicare/Medicaid Information',
                'resource': 'Coverage for dementia care'
            })
        
        return resources

    def _generate_summary(
        self,
        stage: str,
        confidence: float,
        medical: Dict,
        lifestyle: Dict
    ) -> str:
        """Generate a summary of recommendations."""
        urgency = medical.get('urgency_level', 'Routine')
        
        summary = f"Based on {stage} assessment with {confidence:.0f}% confidence. "
        
        if urgency == 'Immediate':
            summary += "Urgently recommended to seek medical consultation. "
        elif urgency == 'Important':
            summary += "Medical follow-up is important within the near future. "
        else:
            summary += "Routine follow-up recommended. "
        
        focus_areas = lifestyle.get('focus_areas', [])
        if focus_areas:
            summary += f"Primary focus: {', '.join(focus_areas[:2])}."
        
        return summary


_recommendation_service = None


def get_recommendation_service() -> RecommendationService:
    """Get singleton instance of recommendation service."""
    global _recommendation_service
    if _recommendation_service is None:
        _recommendation_service = RecommendationService()
    return _recommendation_service


def generate_recommendations(results: Dict[str, Any]) -> Dict[str, Any]:
    """Convenience function to generate recommendations."""
    return get_recommendation_service().generate_recommendations(results)
