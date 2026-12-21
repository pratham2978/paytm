import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.config import get_settings

client = TestClient(app)
TEST_KEY = "test-internal-key-speech"
TEST_HEADERS = {"X-Internal-Api-Key": TEST_KEY}


@pytest.fixture(autouse=True)
def _isolate_speech_env(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", TEST_KEY)
    monkeypatch.setenv("AI_STUB_MODE", "true")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_stt_requires_internal_key():
    res = client.post(
        "/ai/speech/stt",
        files={"audio": ("sample.webm", b"fake audio bytes", "audio/webm")},
    )
    assert res.status_code == 401


def test_stt_rejects_empty_audio():
    res = client.post(
        "/ai/speech/stt",
        headers=TEST_HEADERS,
        files={"audio": ("empty.webm", b"", "audio/webm")},
    )
    assert res.status_code == 400


def test_stt_stub_mode_returns_200():
    res = client.post(
        "/ai/speech/stt",
        headers=TEST_HEADERS,
        data={"language": "hi"},
        files={"audio": ("sample.webm", b"fake audio bytes", "audio/webm")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["provider"] == "sarvam"
    assert body["model"] == "saaras:v4"
    assert body["stub"] is True
    assert body["fallback"] is True


def test_tts_requires_authority_checked():
    res = client.post(
        "/ai/speech/tts",
        headers=TEST_HEADERS,
        json={"text": "Hello", "language": "en", "authority_checked": False},
    )
    assert res.status_code == 403


def test_tts_returns_503_in_stub_mode():
    res = client.post(
        "/ai/speech/tts",
        headers=TEST_HEADERS,
        json={"text": "Hello", "language": "en", "authority_checked": True},
    )
    assert res.status_code == 503
