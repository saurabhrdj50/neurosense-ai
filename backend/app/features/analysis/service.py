import os
import time
import tempfile
import threading
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Dict, Any, Optional, Callable

from app.ml.contracts import (
    AnalysisInput,
    AnalysisResult,
    CognitiveResult,
    FusionResult,
    MRIResult,
    RiskResult,
    TranscriptionResult,
)
from app.shared.time_utils import utc_now_iso

logger = logging.getLogger(__name__)


class AnalysisOrchestrator:
    """Composition root for multimodal analysis.

    Coordinates the modality steps in ``features/analysis/<modality>/``,
    multimodal fusion in ``app/ml/fusion/``, and persistence/reporting.
    Contains no modality implementation itself.
    """
    
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance
    
    def __init__(self):
        if self._initialized:
            return
        self._initialized = True

        self._mri = None
        self._sentiment = None
        self._cognitive = None
        self._risk = None
        self._fusion = None
        self._speech = None
        self._session_repo = None
        # Guards lazy model loading: two concurrent first requests would
        # otherwise both construct the model (double memory), one discarded.
        self._lock = threading.Lock()
    
    def warmup(self) -> None:
        """Eagerly load and initialize ML models to eliminate first-request latency."""
        import gc
        try:
            logger.info("Starting AnalysisOrchestrator eager warmup...")
            t0 = time.time()
            loaders = [
                ("mri", self._get_mri),
                ("sentiment", self._get_sentiment),
                ("speech", self._get_speech),
                ("speech_nlp", self._get_speech_nlp),
                ("fusion", self._get_fusion),
                ("cognitive", self._get_cognitive),
                ("risk", self._get_risk),
            ]
            for step_name, loader in loaders:
                try:
                    loader()
                except Exception as ex:
                    logger.warning("Warmup step '%s' deferred to request time: %s", step_name, ex)
            gc.collect()
            logger.info("AnalysisOrchestrator warmup completed in %.2fs", time.time() - t0)
        except Exception as e:
            logger.warning("AnalysisOrchestrator warmup encountered non-fatal error: %s", e)

    def warmup_async(self) -> None:
        """Trigger warmup in a daemon thread so app startup remains non-blocking."""
        import threading
        thread = threading.Thread(target=self.warmup, daemon=True, name="ModelWarmupThread")
        thread.start()
    
    def _get_mri(self):
        if self._mri is None:
            with self._lock:
                if self._mri is None:
                    from app.config.settings import Config
                    from app.ml.mri.inference import MRIClassifier
                    self._mri = MRIClassifier(model_path=str(Config.MODEL_PATH))
        return self._mri
    
    def _get_sentiment(self):
        if self._sentiment is None:
            from app.ml.nlp.sentiment import SentimentAnalyzer
            self._sentiment = SentimentAnalyzer()
        return self._sentiment
    
    def _get_cognitive(self):
        if self._cognitive is None:
            from app.ml.cognitive.evaluator import CognitiveEvaluator
            self._cognitive = CognitiveEvaluator()
        return self._cognitive
    
    def _get_risk(self):
        if self._risk is None:
            from app.ml.risk.profiler import RiskProfiler
            self._risk = RiskProfiler()
        return self._risk
    
    def _get_fusion(self):
        if self._fusion is None:
            from app.ml.fusion.engine import MultimodalFusion
            self._fusion = MultimodalFusion()
        return self._fusion
    
    def _get_speech(self):
        if self._speech is None:
            with self._lock:
                if self._speech is None:
                    from app.ml.speech.transcriber import SpeechTranscriber
                    self._speech = SpeechTranscriber()
        return self._speech

    def _get_speech_nlp(self):
        # The classifier module owns its singleton and failure memo; this only
        # triggers (warmup-time) construction.
        from app.ml.speech.nlp_classifier import get_speech_nlp_classifier
        return get_speech_nlp_classifier()

    def _get_session_repo(self):
        if self._session_repo is None:
            from app.features.history.repository import SessionRepository
            self._session_repo = SessionRepository()
        return self._session_repo
    
    def analyze_mri(self, file, gradcam: bool = True) -> MRIResult:
        temp_path = self._save_temp_file(file)
        try:
            mri = self._get_mri()
            if gradcam:
                return mri.predict_with_gradcam(temp_path)
            return mri.predict(temp_path)
        finally:
            self._cleanup_temp_file(temp_path)

    def analyze_sentiment(self, text: str) -> Dict[str, Any]:
        return self._get_sentiment().analyze(text)

    def evaluate_cognitive(self, data: Dict[str, Any]) -> CognitiveResult:
        return self._get_cognitive().evaluate(data)

    def assess_risk(self, data: Dict[str, Any]) -> RiskResult:
        return self._get_risk().assess(data)

    def transcribe_audio(self, file) -> TranscriptionResult:
        temp_path = self._save_temp_file(file)
        try:
            return self._get_speech().transcribe_file(temp_path)
        finally:
            self._cleanup_temp_file(temp_path)
    
    def fuse_results(
        self,
        mri_result: Optional[MRIResult] = None,
        sentiment_result: Optional[Dict] = None,
        cognitive_result: Optional[CognitiveResult] = None,
        risk_result: Optional[RiskResult] = None,
        speech_nlp_result: Optional[Dict] = None,
    ) -> FusionResult:
        return self._get_fusion().predict(
            mri_result=mri_result,
            sentiment_result=sentiment_result,
            cognitive_result=cognitive_result,
            risk_result=risk_result,
            speech_nlp_result=speech_nlp_result,
        )
    
    def run_full_analysis(self, inputs: AnalysisInput, doctor_id: Optional[int] = None,
                          progress: Optional[Callable[[str, int], None]] = None) -> AnalysisResult:
        """Run every requested assessment and combine the outputs.

        Composition root: each modality step lives in its feature module
        (``features/analysis/<modality>/service.py``); fusion, explanation
        and recommendations are assembled here. Persistence is deliberately
        excluded — see :meth:`persist_analysis`.

        ``progress(stage, pct)`` is called between steps so background jobs
        can report real pipeline position instead of guessing.

        MRI, notes (sentiment), cognitive, and risk are independent and run
        in parallel via a thread pool. Speech transcription depends on notes
        only incidentally (same input text), so it also runs in parallel.
        Fusion runs after all modalities complete.
        """
        from app.features.analysis.mri.service import run_mri_step
        from app.features.analysis.speech.service import run_notes_step, run_speech_step
        from app.features.analysis.cognitive.service import run_cognitive_step
        from app.features.analysis.risk.service import run_risk_step

        def report(stage: str, pct: int) -> None:
            if progress is None:
                return
            try:
                progress(stage, pct)
            except Exception:
                logger.debug("progress callback failed", exc_info=True)

        results: AnalysisResult = {}
        patient_info = inputs.get('patient_info') or {}
        results['patient_info'] = patient_info
        pid = patient_info.get('patient_id', '')

        report('parallel', 5)

        # Run all independent modalities concurrently.
        # max_workers=5: MRI, notes, speech, cognitive, risk — each is I/O or
        # CPU-bound in its own model; they don't share mutable state.
        with ThreadPoolExecutor(max_workers=5, thread_name_prefix='modality') as ex:
            futures = {
                ex.submit(run_mri_step, self, inputs, results, pid, doctor_id): 'mri',
                ex.submit(run_notes_step, self, inputs, results): 'notes',
                ex.submit(run_speech_step, self, inputs, results, pid, doctor_id): 'speech',
                ex.submit(run_cognitive_step, self, inputs, results): 'cognitive',
                ex.submit(run_risk_step, self, inputs, results): 'risk',
            }
            completed = 0
            total = len(futures)
            for future in as_completed(futures):
                name = futures[future]
                completed += 1
                pct = 5 + int(completed / total * 60)  # 5 → 65 %
                try:
                    future.result()
                    report(name, pct)
                except Exception as exc:
                    logger.warning("Modality '%s' raised during parallel run: %s", name, exc)
                    report(name, pct)

        # --- Fusion ---
        # The speech NLP vote rides on the transcription dict; a transcription
        # without a classifier verdict (short text, model unavailable) must
        # not trigger or weight fusion by itself.
        speech_nlp = results.get('audio_transcription') or {}
        speech_has_vote = speech_nlp.get('dementia_probability') is not None
        if any([
            results.get('mri'), results.get('cognitive'), results.get('risk_profile'),
            results.get('sentiment')
        ]) or speech_has_vote:
            report('fusion', 72)
            try:
                results['final_stage'] = self.fuse_results(
                    mri_result=results.get('mri'),
                    sentiment_result=results.get('sentiment'),
                    cognitive_result=results.get('cognitive'),
                    risk_result=results.get('risk_profile'),
                    speech_nlp_result=speech_nlp if speech_has_vote else None,
                )
            except Exception as e:
                results['fusion_error'] = str(e)

        # AI Explanation & Recs
        report('explanation', 82)
        try:
            from app.ml.explainability.explanation import generate_explanation
            results['ai_explanation'] = generate_explanation(results)
        except Exception as e:
            results['explanation_error'] = str(e)

        report('recommendations', 90)
        try:
            from app.features.analysis.recommendation import generate_recommendations
            results['recommendations'] = generate_recommendations(results)
        except Exception as e:
            results['recommendations_error'] = str(e)

        return results

    def persist_analysis(
        self,
        patient_info: Dict[str, Any],
        results: AnalysisResult,
        doctor_id: Optional[int] = None,
    ) -> AnalysisResult:
        """Persist analysis outputs: patient upsert, session row, report PDF."""
        from app.features.patients.service import PatientService

        pid = (patient_info.get('patient_id') or '').strip()
        if not pid or not (patient_info.get('name') or '').strip():
            return results
        try:
            stage = results.get('final_stage', {}).get('stage') or results.get('mri', {}).get('stage')
            PatientService().upsert_from_analysis(patient_info, stage, doctor_id)
        except PermissionError:
            # Cross-tenant write attempt — abort the whole persist so no
            # session row is written against another doctor's patient.
            raise
        except Exception as e:
            logger.warning("Could not save patient: %s", e)

        try:
            sid = self.save_session(
                pid, results, patient_info.get('name', 'Anonymous'), created_by=doctor_id
            )
            results['session_id'] = sid
            # The freshly saved session's timestamp — the results page reads
            # this so a brand-new report never shows "Date not recorded".
            results['created_at'] = utc_now_iso()

            # Defer PDF generation to a background thread so the analysis response
            # returns immediately once session persistence succeeds.
            results_snapshot = dict(results)
            patient_snapshot = dict(patient_info)

            def _bg_save_pdf() -> None:
                try:
                    from app.features.analysis.reporting import ReportOrchestrator
                    pdf_bytes = ReportOrchestrator().generate_report(results_snapshot, patient_snapshot)
                    if pdf_bytes:
                        from app.shared.storage import StorageManager
                        from app.features.auth.repository import UserRepository
                        doc_name = None
                        user = UserRepository().get_by_id(doctor_id)
                        if user:
                            doc_name = user.username
                        saved_path = StorageManager.save_patient_pdf(
                            doctor_id=doctor_id,
                            patient_id=pid,
                            pdf_bytes=pdf_bytes,
                            filename=f"report_{sid}.pdf",
                            doctor_name=doc_name,
                            patient_name=patient_snapshot.get('name'),
                            session_id=sid,
                        )
                        logger.info("Auto-saved session report PDF to %s", saved_path)
                except Exception as ex:
                    logger.error("Failed to auto-save report PDF for session %s: %s", sid, ex)

            threading.Thread(
                target=_bg_save_pdf,
                daemon=True,
                name=f"ReportPDF-{sid}",
            ).start()
        except Exception as e:
            results['history_error'] = str(e)
        return results
    
    def save_session(self, patient_id: str, results: Dict, patient_name: str = 'Anonymous', created_by=None) -> int:
        session_id = self._get_session_repo().save(patient_id, results, patient_name, created_by=created_by)
        # New analysis data exists — other sessions' caches must pick it up.
        from app.shared.bootstrap import bump_data_version
        bump_data_version()
        return session_id
    
    def _save_temp_file(self, file) -> str:
        from app.config.settings import Config
        upload_dir = str(Config.UPLOAD_FOLDER)
        os.makedirs(upload_dir, exist_ok=True)
        # Keep the original extension so NIfTI/volume detection works on the
        # temp path (a bare NamedTemporaryFile loses it).
        filename = file.filename or ''
        low = filename.lower()
        if low.endswith('.nii.gz'):
            suffix = '.nii.gz'
        else:
            suffix = os.path.splitext(filename)[1] or '.tmp'
        temp = tempfile.NamedTemporaryFile(delete=False, dir=upload_dir, suffix=suffix)
        file.save(temp.name)
        temp.close()
        return temp.name
    
    def _cleanup_temp_file(self, path: str) -> None:
        try:
            if os.path.exists(path):
                os.remove(path)
        except Exception as e:
            logger.warning("Failed to cleanup temp file %s: %s", path, e)
