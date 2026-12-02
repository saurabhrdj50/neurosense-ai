import itertools
import logging
import os
import threading
import time
from typing import Optional, Dict, Any, List

logger = logging.getLogger(__name__)

# Primary backend: faster-whisper (CTranslate2) — ~4x faster and lighter than
# openai-whisper on CPU, same fully-local transcription (no PHI leaves the box).
try:
    from faster_whisper import WhisperModel as FasterWhisperModel
    HAS_FASTER_WHISPER = True
except ImportError:
    HAS_FASTER_WHISPER = False
    FasterWhisperModel = None

# Legacy fallback kept for environments that already have openai-whisper.
try:
    import whisper
    HAS_WHISPER = True
except ImportError:
    HAS_WHISPER = False
    whisper = None


try:
    import librosa
    import numpy as np
    HAS_LIBROSA = True
except ImportError:
    HAS_LIBROSA = False
    librosa = None
    np = None

try:
    import httpx
    HAS_HTTPX = True
except ImportError:
    HAS_HTTPX = False
    httpx = None


class SpeechTranscriber:
    """
    Research-grade Speech Analysis Module using local Whisper transcription.
    Extracts transcript, speech rate, pause frequency, pitch variation, and acoustic biomarkers.
    """
    def __init__(self, model_size: str = None) -> None:
        self.whisper_model = None
        self.whisper_impl = None  # 'faster' | 'openai' | None
        # Why no backend loaded, when the libraries themselves are installed —
        # surfaced verbatim so a "no backend" report is diagnosable (a cache
        # permission error must not masquerade as a missing dependency).
        self._init_error = None
        # Whisper-turbo on CPU burns minutes per clip and blew through the
        # request timeout; pick the model by accelerator unless the operator
        # pins one via WHISPER_MODEL.
        if model_size is None:
            model_size = os.environ.get('WHISPER_MODEL')
        if not model_size:
            try:
                import torch
                model_size = 'turbo' if torch.cuda.is_available() else 'base'
            except ImportError:
                model_size = 'base'
        self.model_size = model_size

        requested = os.environ.get('WHISPER_BACKEND', 'auto').strip().lower()
        if requested in ('', 'auto', 'faster', 'openai'):
            want_faster = requested in ('', 'auto', 'faster')
            want_openai = requested in ('', 'auto', 'openai')
        else:
            logger.warning("Unknown WHISPER_BACKEND '%s' — using auto.", requested)
            want_faster, want_openai = True, True

        if want_faster and HAS_FASTER_WHISPER:
            try:
                import torch
                device = 'cuda' if torch.cuda.is_available() else 'cpu'
                compute = 'float16' if device == 'cuda' else 'int8'
                self.whisper_model = FasterWhisperModel(model_size, device=device, compute_type=compute)
                self.whisper_impl = 'faster'
                logger.info("faster-whisper (%s, %s/%s) initialized.", model_size, device, compute)
            except Exception as e:
                # A pinned size this faster-whisper build doesn't ship (e.g. 'turbo')
                # must not take transcription down — fall back to a known-good one.
                logger.warning("faster-whisper '%s' failed (%s); retrying 'base'.", model_size, e)
                try:
                    self.whisper_model = FasterWhisperModel('base', device='cpu', compute_type='int8')
                    self.whisper_impl = 'faster'
                    self.model_size = 'base'
                except Exception as e2:
                    self._init_error = e2
                    logger.warning("faster-whisper unavailable: %s", e2)

        if self.whisper_impl is None and want_openai and HAS_WHISPER and whisper is not None:
            try:
                self.whisper_model = whisper.load_model(model_size)
                self.whisper_impl = 'openai'
                logger.info("OpenAI Whisper (%s) initialized.", model_size)
            except Exception as e:
                self._init_error = e
                logger.warning("Could not load Whisper model '%s': %s", model_size, e)

    def _try_load_audio(self, audio_path: str):
        """Load audio with librosa; decode webm/ogg/mp3 to WAV via ffmpeg first if unavailable.

        Returns (y, sr_rate, converted_path) where converted_path is set only
        when an ffmpeg sibling WAV was created (caller must delete it).
        """
        try:
            y, sr_rate = librosa.load(audio_path, sr=16000)
            return y, sr_rate, None
        except Exception as e:
            logger.warning("Librosa could not open '%s' (%s) — attempting ffmpeg conversion.", audio_path, e)
            wav_path = audio_path.rsplit('.', 1)[0] + '.wav'
            try:
                import subprocess
                res = subprocess.run(
                    ['ffmpeg', '-y', '-i', audio_path, '-ar', '16000', '-ac', '1', wav_path],
                    capture_output=True,
                    timeout=120,  # a hung decode must not block the worker forever
                )
                if res.returncode != 0:
                    raise RuntimeError(res.stderr.decode(errors='replace'))
                y, sr_rate = librosa.load(wav_path, sr=16000)
                return y, sr_rate, wav_path
            except Exception as conv_e:
                logger.warning("ffmpeg conversion failed for '%s': %s", audio_path, conv_e)
                raise

    def _extract_acoustic_from(self, y, sr_rate) -> dict:
        """Extract rich clinical acoustic summaries from an already-decoded signal."""
        features = {}
        if not HAS_LIBROSA or librosa is None or y is None or sr_rate is None:
            return features
        try:
            from app.ml.speech.acoustic_biomarkers import AcousticBiomarkerExtractor
            extractor = AcousticBiomarkerExtractor()
            features = extractor.extract(y, sr_rate)
            # Map backward-compatible aliases for historical consumers
            if 'f0_mean_hz' in features:
                features['mean_f0_hz'] = features['f0_mean_hz']
            if 'pause_ratio' in features:
                features['silent_pause_ratio'] = features['pause_ratio']
        except Exception as e:
            logger.warning("Acoustic extraction warning: %s", e)
        return features

    def _extract_acoustic_biomarkers(self, audio_path: str) -> dict:
        """Extract acoustic summaries for an audio file path (decodes via librosa/ffmpeg)."""
        features = {}
        if not HAS_LIBROSA or librosa is None:
            return features

        converted_path = None
        try:
            y, sr_rate, converted_path = self._try_load_audio(audio_path)
            features = self._extract_acoustic_from(y, sr_rate)
        except Exception as e:
            logger.warning("Librosa acoustic extraction warning: %s", e)
        finally:
            if converted_path:
                try:
                    os.remove(converted_path)
                except OSError:
                    pass

        return features

    @staticmethod
    def _voiced_ratio(y, sr_rate) -> float:
        """Fraction of the clip that is non-silent (energy above top_db=25)."""
        if y is None or sr_rate is None or len(y) == 0:
            return 0.0
        try:
            peak = float(np.max(librosa.feature.rms(y=y)))
            # Absolute floor: digital silence or bare room tone has a peak far
            # below speech level. librosa's relative split alone treats pure
            # silence as "voiced" (0 dB vs 0 dB) — which is exactly the input
            # Whisper hallucinates on.
            if peak < 0.003:  # ≈ -50 dBFS
                return 0.0
            intervals = librosa.effects.split(y, top_db=25)
            voiced = sum((end - start) for start, end in intervals) / sr_rate
            return voiced / max(len(y) / sr_rate, 1e-6)
        except Exception:
            return 1.0  # cannot measure — never block transcription on this


    _groq_lock = threading.Lock()
    _rr_counter = itertools.count()
    _key_cooldowns: Dict[str, float] = {}
    _env_mtime: Optional[float] = None
    _env_loaded_groq_keys: set = set()

    @classmethod
    def clear_groq_cooldowns(cls) -> None:
        """Reset all Groq API key cooldowns (e.g. after Admin updates .env)."""
        with cls._groq_lock:
            cls._key_cooldowns.clear()

    @classmethod
    def _sync_groq_env_from_file(cls) -> None:
        """Reload GROQ_API_KEY* from .env if the file was modified (multi-worker safe)."""
        try:
            from dotenv import dotenv_values
            from app.features.admin.env_service import default_env_path

            env_path = default_env_path()
            if not env_path.is_file():
                return
            mtime = env_path.stat().st_mtime
            with cls._groq_lock:
                if cls._env_mtime == mtime:
                    return
                first_load = cls._env_mtime is None
                cls._env_mtime = mtime
                raw = dotenv_values(env_path)
                file_groq = {
                    k: (v or '').strip()
                    for k, v in raw.items()
                    if k and (k == 'GROQ_API_KEY' or k == 'GROQ_API_KEYS' or k.startswith('GROQ_API_KEY_'))
                }
                if not first_load:
                    # Remove keys that were previously loaded from .env but deleted
                    for old_k in cls._env_loaded_groq_keys - set(file_groq.keys()):
                        os.environ.pop(old_k, None)
                    for k, v in file_groq.items():
                        if v:
                            os.environ[k] = v
                    cls._key_cooldowns.clear()
                cls._env_loaded_groq_keys = set(file_groq.keys())
        except Exception:
            pass

    @classmethod
    def get_groq_api_keys(cls) -> List[str]:
        """Collect configured Groq API keys in failover order.

        Supports:
        - GROQ_API_KEY (single key or comma-separated list)
        - GROQ_API_KEYS (comma-separated list)
        - GROQ_API_KEY_1, GROQ_API_KEY_2, ... (numbered keys sorted naturally)
        """
        cls._sync_groq_env_from_file()
        keys: List[str] = []
        seen = set()

        def _add_raw(raw: str) -> None:
            for part in (raw or '').split(','):
                k = part.strip()
                if k and k not in seen:
                    seen.add(k)
                    keys.append(k)

        _add_raw(os.environ.get('GROQ_API_KEY', ''))
        _add_raw(os.environ.get('GROQ_API_KEYS', ''))

        numbered = [
            (k, os.environ.get(k, ''))
            for k in os.environ
            if k.startswith('GROQ_API_KEY_')
        ]
        numbered.sort(key=lambda item: (
            int(item[0].split('_')[-1]) if item[0].split('_')[-1].isdigit() else 999999,
            item[0],
        ))
        for _, val in numbered:
            _add_raw(val)

        return keys

    def _transcribe_groq(self, audio_path: str, language: str = 'en-US') -> Optional[str]:
        """High-speed cloud Whisper transcription via Groq API with round-robin & cooldown failover."""
        api_keys = self.get_groq_api_keys()
        if not api_keys:
            return None
        if not HAS_HTTPX or httpx is None:
            logger.warning("GROQ_API_KEY is configured but httpx is not available; falling back to local Whisper.")
            return None

        now = time.monotonic()
        with self._groq_lock:
            start = next(self._rr_counter) % len(api_keys)
            rotated = api_keys[start:] + api_keys[:start]
            active_keys = [k for k in rotated if now >= self._key_cooldowns.get(k, 0.0)]
            # If every key is in cooldown, probe only the one closest to expiry
            if not active_keys:
                earliest = min(rotated, key=lambda k: self._key_cooldowns.get(k, 0.0))
                active_keys = [earliest]

        model_name = os.environ.get('GROQ_WHISPER_MODEL', 'whisper-large-v3-turbo').strip()
        lang_code = language.split('-')[0].lower() if language else 'en'
        filename = os.path.basename(audio_path)

        for idx, api_key in enumerate(active_keys, start=1):
            try:
                with open(audio_path, 'rb') as f:
                    files = {'file': (filename, f, 'application/octet-stream')}
                    data = {
                        'model': model_name,
                        'response_format': 'json',
                        'language': lang_code,
                        'temperature': '0',
                    }
                    headers = {'Authorization': f'Bearer {api_key}'}
                    resp = httpx.post(
                        'https://api.groq.com/openai/v1/audio/transcriptions',
                        headers=headers,
                        files=files,
                        data=data,
                        timeout=25.0,
                    )
                if resp.status_code == 200:
                    payload = resp.json()
                    text = (payload.get('text') or '').strip()
                    logger.info("Groq Whisper (%s) transcribed via key #%d/%d.", model_name, idx, len(active_keys))
                    return text

                # Apply smart cooldown based on error type
                cooldown_sec = 3600.0 if resp.status_code in (401, 403) else 600.0 if resp.status_code == 429 else 60.0
                with self._groq_lock:
                    self._key_cooldowns[api_key] = time.monotonic() + cooldown_sec
                logger.warning(
                    "Groq Whisper key #%d/%d returned status %s (cooldown %.0fs) — failing over.",
                    idx, len(active_keys), resp.status_code, cooldown_sec,
                )
            except Exception as e:
                with self._groq_lock:
                    self._key_cooldowns[api_key] = time.monotonic() + 60.0
                logger.warning(
                    "Groq Whisper key #%d/%d failed (%s, cooldown 60s) — failing over.",
                    idx, len(active_keys), e,
                )

        logger.warning("All %d active Groq Whisper key(s) failed — falling back to local Whisper.", len(active_keys))
        return None

    def transcribe_file(self, audio_path: str, language: str = 'en-US') -> dict:
        result = {
            'text': '',
            'method': 'unavailable',
            'error': None,
            'acoustic_features': {},
            'linguistic_biomarkers': {},
        }

        # Decode once up front: powers speech-presence gate & acoustic biomarker extraction
        y = None
        sr_rate = None
        converted_path = None
        if HAS_LIBROSA and librosa is not None:
            try:
                y, sr_rate, converted_path = self._try_load_audio(audio_path)
            except Exception as e:
                logger.warning("Audio decode failed before transcription: %s", e)

        # Silence / voice activity check: fail loudly if no speech energy detected
        if y is not None and self._voiced_ratio(y, sr_rate) < 0.02:
            result.update({
                'text': '',
                'method': 'silence_gate',
                'error': 'No speech detected in the recording.',
                'acoustic_features': self._extract_acoustic_from(y, sr_rate),
            })
            if converted_path:
                try:
                    os.remove(converted_path)
                except OSError:
                    pass
            return result

        # 1. High-speed Groq Cloud Whisper acceleration (if GROQ_API_KEY is configured)
        groq_text = self._transcribe_groq(audio_path, language=language)
        if groq_text is not None:
            try:
                words = groq_text.split()
                linguistic = self._extract_linguistic_biomarkers(groq_text, words)
                acoustic = (self._extract_acoustic_from(y, sr_rate)
                            if y is not None
                            else self._extract_acoustic_biomarkers(audio_path))
                model_used = os.environ.get('GROQ_WHISPER_MODEL', 'whisper-large-v3-turbo')
                return {
                    'text': groq_text,
                    'method': f'groq_{model_used}',
                    'error': None,
                    'acoustic_features': acoustic,
                    'linguistic_biomarkers': linguistic,
                }
            finally:
                if converted_path:
                    try:
                        os.remove(converted_path)
                    except OSError:
                        pass

        # 2. Local Whisper backend fallback (faster-whisper, else openai-whisper)
        if self.whisper_model is not None:
            try:
                # Both backends accept a 16 kHz float array; cap duration so a
                # long recording cannot monopolize a CPU worker past the timeout.
                whisper_input = audio_path
                if y is not None:
                    try:
                        max_sec = float(os.environ.get('WHISPER_MAX_AUDIO_SEC', '120') or 120)
                    except ValueError:
                        max_sec = 120.0
                    if len(y) > max_sec * sr_rate:
                        whisper_input = y[:int(max_sec * sr_rate)]
                        logger.info("Trimming audio to %.0fs for transcription.", max_sec)

                if self.whisper_impl == 'faster':
                    # Greedy decoding (beam_size=1) and language='en' yields ~2-3x faster CPU execution
                    transcribe_opts = {'beam_size': 1}
                    if language and language.startswith('en'):
                        transcribe_opts['language'] = 'en'
                    seg_iter, _info = self.whisper_model.transcribe(whisper_input, **transcribe_opts)
                    raw_segments = [
                        {'text': s.text, 'no_speech_prob': float(getattr(s, 'no_speech_prob', 0.0) or 0.0)}
                        for s in seg_iter
                    ]
                    fallback_text = ''
                else:  # 'openai'
                    res = self.whisper_model.transcribe(whisper_input)
                    raw_segments = [
                        {'text': s.get('text', ''), 'no_speech_prob': float(s.get('no_speech_prob', 0.0) or 0.0)}
                        for s in (res.get('segments') or [])
                    ]
                    fallback_text = res.get('text', '')

                # Drop segments Whisper itself flagged as probable silence —
                # their text is hallucination, not the patient's speech.
                kept = [s for s in raw_segments if s['no_speech_prob'] < 0.6]
                if raw_segments and not kept:
                    result.update({
                        'text': '',
                        'method': f'whisper_{self.model_size}',
                        'error': 'No clear speech detected in the recording.',
                        'acoustic_features': (self._extract_acoustic_from(y, sr_rate)
                                              if y is not None
                                              else self._extract_acoustic_biomarkers(audio_path)),
                    })
                    return result
                text = (''.join(s['text'] for s in kept) if kept else fallback_text).strip()

                words = text.split()
                linguistic = self._extract_linguistic_biomarkers(text, words)
                acoustic = (self._extract_acoustic_from(y, sr_rate)
                            if y is not None
                            else self._extract_acoustic_biomarkers(audio_path))

                return {
                    'text': text,
                    'method': f'whisper_{self.model_size}',
                    'error': None,
                    'acoustic_features': acoustic,
                    'linguistic_biomarkers': linguistic,
                }
            except Exception as e:
                logger.error("Whisper transcription error: %s", e)
            finally:
                if converted_path:
                    try:
                        os.remove(converted_path)
                    except OSError:
                        pass

        if self.whisper_model is None and self._init_error is not None:
            # Libraries installed, model load failed — report the real cause
            # (e.g. unwritable HF cache) instead of "install faster-whisper".
            result['error'] = (
                'Speech-to-text backend is installed but failed to initialize: '
                f'{self._init_error}'
            )
            result['method'] = 'unavailable'
            return result

        result['error'] = (
            'No local speech-to-text backend available. Install faster-whisper '
            '(pip install faster-whisper) to enable transcription.'
        )
        result['method'] = 'unavailable'
        return result

    def _extract_linguistic_biomarkers(self, text: str, words: list) -> dict:
        """Extract simple transcript statistics; these are not clinical biomarkers."""
        if not words:
            return {}

        # Type-Token Ratio (TTR): vocabulary richness (lower = more repetitive = AD marker)
        unique_words = set(w.lower().strip('.,!?;:') for w in words)
        ttr = round(len(unique_words) / max(len(words), 1), 3)

        # Hesitation & filler words (single set used for counting and tagging).
        # Single-word entries match per-token; '...' is counted separately.
        fillers = {
            # English
            'um', 'uh', 'er', 'ah', 'like', 'hmm',
            # Hindi (हिंदी)
            'मतलब', 'यार', 'अं', 'अह', 'वो', 'हा', 'हम्म',
            # Marathi (मराठी)
            'म्हणजे', 'ते', 'हाच', 'बरं',
        }
        filler_count = sum(1 for w in words if w.lower().strip('.,!?;:') in fillers) + text.count('...')

        # Multilingual Pronouns (English, Hindi, Marathi)
        pronouns = {
            # English
            'i', 'he', 'she', 'it', 'they', 'we', 'this', 'that', 'these', 'those', 'something', 'anything', 'stuff',
            # Hindi (हिंदी)
            'यह', 'वह', 'ये', 'वे', 'उसने', 'इन्होंने', 'कुछ', 'क्या',
            # Marathi (मराठी)
            'हा', 'ही', 'हे', 'तो', 'ती', 'ते', 'त्यांनी', 'काही'
        }
        noun_proxies = [w for w in words if len(w) > 4 and w.lower().strip('.,!?;:') not in pronouns]
        pronoun_count = sum(1 for w in words if w.lower().strip('.,!?;:') in pronouns)
        pronoun_noun_ratio = round(pronoun_count / max(len(noun_proxies), 1), 3)

        # Average Sentence Length (shorter sentences = potential agrammatism)
        sentences = [s.strip() for s in text.replace('!', '.').replace('?', '.').split('.') if s.strip()]
        avg_sentence_length = round(len(words) / max(len(sentences), 1), 1)

        # Syntactic Complexity: clauses per sentence (approximated by conjunction/subordinator count)
        clause_markers = {'and', 'but', 'because', 'when', 'while', 'although', 'however', 'which', 'that', 'so', 'if'}
        clause_count = sum(1 for w in words if w.lower().strip('.,!?;:') in clause_markers)
        syntactic_complexity = round(clause_count / max(len(sentences), 1), 2)

        # Lexical density is a transcript statistic, not semantic coherence.
        stopwords = {'the', 'a', 'an', 'is', 'are', 'was', 'were', 'i', 'it', 'in', 'on', 'at', 'to', 'of', 'and', 'or'}
        content_words = [w for w in words if w.lower().strip('.,!?;:') not in stopwords and len(w) > 2]
        lexical_density = round(len(content_words) / max(len(words), 1), 3)

        # Annotate tokens for interactive frontend rendering
        annotated_tokens = []
        for word in words:
            clean_word = word.lower().strip('.,!?;:')
            tag = 'normal'
            if clean_word in fillers:
                tag = 'filler'
            elif clean_word in pronouns:
                tag = 'pronoun'
            elif '...' in word or clean_word == 'pause':
                tag = 'pause'
            annotated_tokens.append({'word': word, 'tag': tag})

        return {
            'type_token_ratio': ttr,
            'pronoun_noun_ratio': pronoun_noun_ratio,
            'avg_sentence_length_words': avg_sentence_length,
            'syntactic_complexity': syntactic_complexity,
            'lexical_density': lexical_density,
            'filler_word_count': filler_count,
            'total_words': len(words),
            'unique_words': len(unique_words),
            'sentence_count': len(sentences),
            'annotated_tokens': annotated_tokens,
            'interpretation': {
                'ttr_risk': 'High' if ttr < 0.42 else 'Low',
                'pronoun_risk': 'High' if pronoun_noun_ratio > 0.75 else 'Normal',
                'speech_tempo': 'Sluggish / Hesitant' if filler_count > 4 else 'Fluid',
            }
        }



