"""Unit tests for safe Admin EnvManagerService."""
import os
import pytest
from app.features.admin.env_service import EnvManagerService, default_env_path, mask_value


def test_default_env_path_resolves():
    path = default_env_path()
    assert path.name in (".env", ".env.runtime")


def test_default_env_path_falls_back_in_docker(tmp_path, monkeypatch):
    from pathlib import Path
    monkeypatch.delenv("ENV_FILE_PATH", raising=False)
    monkeypatch.setattr("app.config.settings.PROJECT_ROOT", Path("/"))
    monkeypatch.setattr("app.config.settings.BASE_DIR", tmp_path / "readonly_app")
    monkeypatch.setattr("app.config.settings.Config.UPLOAD_FOLDER", tmp_path / "uploads")
    path = default_env_path()
    assert path == tmp_path / "uploads" / ".env.runtime"


def test_mask_value_never_exposes_full_secret():
    assert mask_value("gsk_1234567890abcdef") == "gsk_••••••••cdef"
    assert mask_value("gsk_1111aaaa2222,gsk_3333bbbb4444") == "gsk_••••••••2222, gsk_••••••••4444"
    assert mask_value("short") == "••••••••"
    assert mask_value("") == ""


def test_groq_multi_key_collection_and_failover(tmp_path, monkeypatch):
    from unittest.mock import MagicMock
    from app.ml.speech.transcriber import SpeechTranscriber

    SpeechTranscriber.clear_groq_cooldowns()
    monkeypatch.setenv("GROQ_API_KEY", "gsk_primary_1, gsk_primary_2")
    monkeypatch.setenv("GROQ_API_KEY_2", "gsk_backup_2")
    monkeypatch.setenv("GROQ_API_KEY_3", "gsk_primary_1")  # duplicate ignored

    keys = SpeechTranscriber.get_groq_api_keys()
    assert keys == ["gsk_primary_1", "gsk_primary_2", "gsk_backup_2"]

    audio_file = tmp_path / "sample.wav"
    audio_file.write_bytes(b"RIFF0000WAVE")

    resp_429 = MagicMock(status_code=429, text="rate limit")
    resp_200 = MagicMock(status_code=200)
    resp_200.json.return_value = {"text": "hello from backup key"}

    mock_post = MagicMock(side_effect=[resp_429, resp_200, resp_200])
    monkeypatch.setattr("app.ml.speech.transcriber.httpx.post", mock_post)

    transcriber = SpeechTranscriber.__new__(SpeechTranscriber)
    transcript = transcriber._transcribe_groq(str(audio_file))
    assert transcript == "hello from backup key"
    assert mock_post.call_count == 2

    # Second call should skip the cooled-down key and succeed in 1 request
    transcript2 = transcriber._transcribe_groq(str(audio_file))
    assert transcript2 == "hello from backup key"
    assert mock_post.call_count == 3


def test_groq_round_robin_rotation(tmp_path, monkeypatch):
    from unittest.mock import MagicMock
    from app.ml.speech.transcriber import SpeechTranscriber

    SpeechTranscriber.clear_groq_cooldowns()
    monkeypatch.delenv("GROQ_API_KEY_2", raising=False)
    monkeypatch.delenv("GROQ_API_KEY_3", raising=False)
    monkeypatch.delenv("GROQ_API_KEYS", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "gsk_rr_one,gsk_rr_two")

    audio_file = tmp_path / "sample.wav"
    audio_file.write_bytes(b"RIFF0000WAVE")

    used_headers = []

    def fake_post(url, headers=None, **kwargs):
        used_headers.append(headers["Authorization"])
        r = MagicMock(status_code=200)
        r.json.return_value = {"text": "ok"}
        return r

    monkeypatch.setattr("app.ml.speech.transcriber.httpx.post", fake_post)
    transcriber = SpeechTranscriber.__new__(SpeechTranscriber)
    transcriber._transcribe_groq(str(audio_file))
    transcriber._transcribe_groq(str(audio_file))

    assert set(used_headers) == {"Bearer gsk_rr_one", "Bearer gsk_rr_two"}


def test_set_list_and_delete_env_var(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("CUSTOM_FLAG", raising=False)

    svc = EnvManagerService(env_path=env_file)
    res = svc.set_var("GROQ_API_KEY", "gsk_supersecretkey9988")
    assert res["success"] is True
    assert res["is_secret"] is True
    assert res["hot_reload"] is True
    assert "supersecret" not in res["masked_value"]
    assert os.environ.get("GROQ_API_KEY") == "gsk_supersecretkey9988"

    listing = svc.list_vars()
    groq_item = next(v for v in listing["variables"] if v["key"] == "GROQ_API_KEY")
    assert groq_item["is_set"] is True
    assert groq_item["value"] is None  # secrets never returned in plaintext
    assert "supersecret" not in groq_item["masked_value"]

    svc.set_var("CUSTOM_FLAG", "enabled")
    assert os.environ.get("CUSTOM_FLAG") == "enabled"

    del_res = svc.delete_var("CUSTOM_FLAG")
    assert del_res["success"] is True
    assert "CUSTOM_FLAG" not in os.environ


def test_rejects_protected_keys_and_injection(tmp_path):
    svc = EnvManagerService(env_path=tmp_path / ".env")

    with pytest.raises(PermissionError):
        svc.set_var("SECRET_KEY", "override")

    with pytest.raises(PermissionError):
        svc.delete_var("DATABASE_URL")

    with pytest.raises(ValueError):
        svc.set_var("bad-key", "val")

    with pytest.raises(ValueError):
        svc.set_var("CUSTOM_TEST", "line1\nSECRET_KEY=hacked")

