import json
from unittest.mock import MagicMock, patch

import pytest
from pydantic import BaseModel, Field

from app.config import get_settings
from app.services.groq_client import (
    GroqInvalidResponseError,
    GroqServiceError,
    structured_completion,
)


class SampleResponse(BaseModel):
    answer: str
    confidence: float = Field(ge=0.0, le=1.0)


@pytest.fixture(autouse=True)
def _groq_test_env(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key_for_unit_tests_only_1234567890")
    monkeypatch.setenv("GROQ_MODEL", "llama-3.3-70b-versatile")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _mock_http_response(status_code: int, body: dict, headers: dict | None = None):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = body
    resp.text = json.dumps(body)
    resp.headers = headers or {}
    return resp


def test_structured_completion_valid_response():
    mock_resp = _mock_http_response(
        200,
        {"choices": [{"message": {"content": json.dumps({"answer": "Claim submitted.", "confidence": 0.95})}}]},
    )
    with patch("app.services.groq_client.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.post.return_value = mock_resp
        result = structured_completion(
            [{"role": "user", "content": "Check claim"}],
            SampleResponse,
        )
    assert result.answer == "Claim submitted."
    assert result.confidence == 0.95


def test_structured_completion_rejects_invalid_json():
    mock_resp = _mock_http_response(
        200,
        {"choices": [{"message": {"content": "not valid json"}}]},
    )
    with patch("app.services.groq_client.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.post.return_value = mock_resp
        with pytest.raises(GroqInvalidResponseError):
            structured_completion([{"role": "user", "content": "Check claim"}], SampleResponse)


def test_structured_completion_rejects_invalid_schema():
    mock_resp = _mock_http_response(
        200,
        {"choices": [{"message": {"content": json.dumps({"answer": "Claim submitted.", "confidence": 5.0})}}]},
    )
    with patch("app.services.groq_client.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.post.return_value = mock_resp
        with pytest.raises(GroqInvalidResponseError):
            structured_completion([{"role": "user", "content": "Check claim"}], SampleResponse)


def test_retries_on_429_then_succeeds():
    rate_limited = _mock_http_response(429, {"error": "rate limit"}, headers={"retry-after": "0"})
    ok = _mock_http_response(
        200,
        {"choices": [{"message": {"content": json.dumps({"answer": "OK after retry", "confidence": 0.9})}}]},
    )
    with patch("app.services.groq_client.httpx.Client") as mock_client_cls, patch("app.services.groq_client.time.sleep"):
        mock_client_cls.return_value.__enter__.return_value.post.side_effect = [rate_limited, ok]
        result = structured_completion(
            [{"role": "user", "content": "Check claim"}],
            SampleResponse,
            max_retries=2,
        )
    assert result.answer == "OK after retry"


def test_raises_after_max_retries_on_500():
    err_resp = _mock_http_response(500, {"error": "server error"})
    with patch("app.services.groq_client.httpx.Client") as mock_client_cls, patch("app.services.groq_client.time.sleep"):
        mock_client_cls.return_value.__enter__.return_value.post.return_value = err_resp
        with pytest.raises(GroqServiceError):
            structured_completion(
                [{"role": "user", "content": "Check claim"}],
                SampleResponse,
                max_retries=2,
            )
