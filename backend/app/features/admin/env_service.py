"""Safe Admin Environment & API Key Management Service.

Provides masked listing, validated add/edit/delete against the project .env
file, and in-process os.environ synchronization while protecting critical
infrastructure keys and preventing .env injection.
"""
import logging
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import dotenv_values, set_key, unset_key

logger = logging.getLogger(__name__)

KEY_PATTERN = re.compile(r'^[A-Z][A-Z0-9_]{1,63}$')

# Critical infrastructure keys that cannot be edited or deleted via the web UI.
PROTECTED_KEYS = frozenset({
    'SECRET_KEY',
    'FLASK_SECRET_KEY',
    'DATABASE_URL',
    'SQLITE_PATH',
    'APP_ENV',
    'FLASK_ENV',
    'ADMIN_PASSWORD',
    'INITIAL_ADMIN_PASSWORD',
    'PRESERVE_ADMIN_PASSWORD',
    'FORCE_RESET_ADMIN_PASSWORD',
})

# Metadata for well-known NeuroSense runtime variables.
KNOWN_VARS: Dict[str, Dict[str, Any]] = {
    'GROQ_API_KEY': {
        'category': 'AI & Speech',
        'description': 'Primary Groq Cloud Whisper API key (or comma-separated keys for failover)',
        'hot_reload': True,
        'secret': True,
    },
    'GROQ_API_KEY_2': {
        'category': 'AI & Speech',
        'description': 'Backup Groq API key #2 (auto-used if primary hits rate limit or fails)',
        'hot_reload': True,
        'secret': True,
    },
    'GROQ_API_KEY_3': {
        'category': 'AI & Speech',
        'description': 'Backup Groq API key #3 (auto-used if keys #1 and #2 fail)',
        'hot_reload': True,
        'secret': True,
    },
    'GROQ_WHISPER_MODEL': {
        'category': 'AI & Speech',
        'description': 'Groq Whisper model ID (default: whisper-large-v3-turbo)',
        'hot_reload': True,
        'secret': False,
    },
    'WHISPER_MODEL': {
        'category': 'AI & Speech',
        'description': 'Local Whisper model size on CPU/GPU (tiny, base, small, turbo)',
        'hot_reload': False,
        'secret': False,
    },
    'WHISPER_BACKEND': {
        'category': 'AI & Speech',
        'description': 'Local Whisper backend (auto, faster, openai)',
        'hot_reload': False,
        'secret': False,
    },
    'WHISPER_MAX_AUDIO_SEC': {
        'category': 'AI & Speech',
        'description': 'Max audio clip seconds for local Whisper (default: 120)',
        'hot_reload': True,
        'secret': False,
    },
    'SPEECH_NLP_MIN_WORDS': {
        'category': 'AI & Speech',
        'description': 'Minimum transcript words before Speech NLP runs (default: 15)',
        'hot_reload': False,
        'secret': False,
    },
    'USE_CELERY': {
        'category': 'Runtime',
        'description': 'Enable Celery worker queue for async analyses (true/false)',
        'hot_reload': False,
        'secret': False,
    },
    'ALLOW_FACTORY_RESET': {
        'category': 'Runtime',
        'description': 'Allow Admin Danger Zone factory reset when APP_ENV=production (true/false)',
        'hot_reload': True,
        'secret': False,
    },
    'SMTP_HOST': {
        'category': 'Email & Verification',
        'description': 'SMTP server host (default: smtp.gmail.com)',
        'hot_reload': True,
        'secret': False,
    },
    'SMTP_PORT': {
        'category': 'Email & Verification',
        'description': 'SMTP port (587 for STARTTLS, 465 for SSL)',
        'hot_reload': True,
        'secret': False,
    },
    'SMTP_USER': {
        'category': 'Email & Verification',
        'description': 'Sender Gmail address (e.g. yourname@gmail.com)',
        'hot_reload': True,
        'secret': False,
    },
    'SMTP_PASSWORD': {
        'category': 'Email & Verification',
        'description': '16-character Google App Password (never use your main Gmail password)',
        'hot_reload': True,
        'secret': True,
    },
    'MAIL_FROM': {
        'category': 'Email & Verification',
        'description': 'From header shown to recipients (defaults to SMTP_USER)',
        'hot_reload': True,
        'secret': False,
    },
    'FRONTEND_URL': {
        'category': 'Email & Verification',
        'description': 'Public frontend base URL used in verification email links',
        'hot_reload': True,
        'secret': False,
    },
    'REQUIRE_EMAIL_VERIFICATION': {
        'category': 'Email & Verification',
        'description': 'Require email verification for new doctor signups (auto-enabled when SMTP is set)',
        'hot_reload': True,
        'secret': False,
    },
}


def is_secret_key(key: str) -> bool:
    """Return True if the environment variable name likely holds a secret."""
    if key in KNOWN_VARS and 'secret' in KNOWN_VARS[key]:
        return bool(KNOWN_VARS[key]['secret'])
    upper = key.upper()
    return any(
        tok in upper
        for tok in ('KEY', 'SECRET', 'TOKEN', 'PASSWORD', 'PWD', 'DATABASE_URL', 'AUTH', 'CREDENTIAL')
    )


def mask_value(value: Optional[str]) -> str:
    """Return a masked preview that never exposes full secret material."""
    if not value:
        return ''
    s = str(value)
    if ',' in s:
        parts = [p.strip() for p in s.split(',') if p.strip()]
        return ', '.join(mask_value(p) for p in parts)
    if len(s) <= 8:
        return '••••••••'
    return f"{s[:4]}{'•' * min(8, len(s) - 8)}{s[-4:]}"


def validate_key(key: str) -> str:
    """Validate environment variable name and reject protected keys."""
    clean = (key or '').strip()
    if not KEY_PATTERN.match(clean):
        raise ValueError(
            "Invalid key name. Use 2-64 uppercase letters, digits, and underscores (e.g. GROQ_API_KEY)."
        )
    if clean in PROTECTED_KEYS:
        raise PermissionError(f"'{clean}' is a protected system key and cannot be modified from the Admin UI.")
    return clean


def validate_value(value: Any) -> str:
    """Validate environment variable value to prevent .env newline injection."""
    if value is None:
        raise ValueError("Value cannot be empty.")
    s = str(value)
    if '\n' in s or '\r' in s or '\x00' in s:
        raise ValueError("Value cannot contain newline or null characters.")
    return s


def default_env_path() -> Path:
    """Resolve the active writable .env file path.

    - Uses ENV_FILE_PATH if explicitly set.
    - Uses PROJECT_ROOT/.env for local bare-metal dev when PROJECT_ROOT is writable.
    - Falls back to Config.UPLOAD_FOLDER/.env.runtime inside Docker containers
      where PROJECT_ROOT is '/' (read-only for non-root uid 10001) so edits
      persist across container restarts via the uploads volume.
    """
    from app.config.settings import BASE_DIR, PROJECT_ROOT, Config

    explicit = os.environ.get('ENV_FILE_PATH', '').strip()
    if explicit:
        return Path(explicit)

    if PROJECT_ROOT != Path('/'):
        root_env = PROJECT_ROOT / '.env'
        if root_env.exists() and os.access(root_env, os.W_OK):
            return root_env
        if os.access(PROJECT_ROOT, os.W_OK):
            return root_env

    backend_env = BASE_DIR / '.env'
    if backend_env.exists() and os.access(backend_env, os.W_OK):
        return backend_env

    return Config.UPLOAD_FOLDER / '.env.runtime'


class EnvManagerService:
    """Safe .env CRUD service for Admin UI."""

    def __init__(self, env_path: Optional[Path] = None) -> None:
        self.env_path = Path(env_path) if env_path is not None else default_env_path()

    def _read_file_values(self) -> Dict[str, str]:
        if not self.env_path.exists():
            return {}
        raw = dotenv_values(self.env_path)
        return {k: (v if v is not None else '') for k, v in raw.items() if k}

    def _ensure_secure_permissions(self) -> None:
        try:
            if self.env_path.exists():
                os.chmod(self.env_path, 0o600)
        except OSError as exc:
            logger.debug("Could not chmod 0600 on %s: %s", self.env_path, exc)

    def list_vars(self) -> Dict[str, Any]:
        """List known + .env variables with secrets masked."""
        file_vals = self._read_file_values()
        ordered_keys: List[str] = []
        seen = set()

        for k in list(KNOWN_VARS.keys()) + sorted(file_vals.keys()):
            if k not in seen:
                seen.add(k)
                ordered_keys.append(k)

        items = []
        for k in ordered_keys:
            in_file = k in file_vals
            raw_val = file_vals.get(k) if in_file else os.environ.get(k)
            is_set = bool(raw_val)
            secret = is_secret_key(k)
            protected = k in PROTECTED_KEYS
            meta = KNOWN_VARS.get(k, {})
            is_groq_extra = k == 'GROQ_API_KEYS' or k.startswith('GROQ_API_KEY_')

            items.append({
                'key': k,
                'is_set': is_set,
                'is_secret': secret,
                'is_protected': protected,
                'in_env_file': in_file,
                'value': None if secret else (raw_val or ''),
                'masked_value': mask_value(raw_val) if (secret and is_set) else (raw_val or ''),
                'category': 'Protected' if protected else meta.get('category', 'AI & Speech' if is_groq_extra else 'Custom'),
                'description': meta.get(
                    'description',
                    'Backup Groq API key (auto-failover)' if is_groq_extra else 'Custom environment variable',
                ),
                'hot_reload': bool(meta.get('hot_reload', is_groq_extra)),
            })

        return {
            'env_file': self.env_path.name,
            'variables': items,
        }

    def set_var(self, key: str, value: Any) -> Dict[str, Any]:
        """Add or update an environment variable in .env and os.environ."""
        clean_key = validate_key(key)
        clean_val = validate_value(value)

        self.env_path.parent.mkdir(parents=True, exist_ok=True)
        if not self.env_path.exists():
            self.env_path.touch(mode=0o600)

        set_key(str(self.env_path), clean_key, clean_val, quote_mode='auto')
        self._ensure_secure_permissions()
        os.environ[clean_key] = clean_val
        if clean_key == 'GROQ_API_KEY' or clean_key == 'GROQ_API_KEYS' or clean_key.startswith('GROQ_API_KEY_'):
            from app.ml.speech.transcriber import SpeechTranscriber
            SpeechTranscriber.clear_groq_cooldowns()

        secret = is_secret_key(clean_key)
        meta = KNOWN_VARS.get(clean_key, {})
        is_groq_extra = clean_key == 'GROQ_API_KEYS' or clean_key.startswith('GROQ_API_KEY_')
        return {
            'success': True,
            'key': clean_key,
            'is_secret': secret,
            'hot_reload': bool(meta.get('hot_reload', is_groq_extra)),
            'masked_value': mask_value(clean_val) if secret else clean_val,
        }

    def delete_var(self, key: str) -> Dict[str, Any]:
        """Remove a non-protected variable from .env and os.environ."""
        clean_key = validate_key(key)
        if self.env_path.exists():
            unset_key(str(self.env_path), clean_key)
            self._ensure_secure_permissions()
        os.environ.pop(clean_key, None)
        if clean_key == 'GROQ_API_KEY' or clean_key == 'GROQ_API_KEYS' or clean_key.startswith('GROQ_API_KEY_'):
            from app.ml.speech.transcriber import SpeechTranscriber
            SpeechTranscriber.clear_groq_cooldowns()
        return {'success': True, 'key': clean_key}

    def test_groq_key(self) -> Dict[str, Any]:
        """Verify all configured Groq API keys server-side without exposing them."""
        from app.ml.speech.transcriber import SpeechTranscriber

        api_keys = SpeechTranscriber.get_groq_api_keys()
        if not api_keys:
            return {'valid': False, 'message': 'No Groq API keys configured.'}
        try:
            import httpx
        except ImportError:
            return {'valid': False, 'message': 'httpx is not installed in backend.'}

        statuses = []
        valid_count = 0
        for idx, api_key in enumerate(api_keys, start=1):
            try:
                resp = httpx.get(
                    'https://api.groq.com/openai/v1/models',
                    headers={'Authorization': f'Bearer {api_key}'},
                    timeout=8.0,
                )
                if resp.status_code == 200:
                    valid_count += 1
                    statuses.append(f'Key #{idx}: OK')
                else:
                    statuses.append(f'Key #{idx}: HTTP {resp.status_code}')
            except Exception:
                statuses.append(f'Key #{idx}: Connection error')

        summary = ', '.join(statuses)
        return {
            'valid': valid_count > 0,
            'valid_count': valid_count,
            'total_count': len(api_keys),
            'message': f'{valid_count}/{len(api_keys)} Groq API key(s) valid ({summary}).',
        }

