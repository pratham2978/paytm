"""Reliable Groq OpenAI-compatible client with retries, rate-limit handling,
strict JSON parsing, and Pydantic schema validation (Phase 10 — Part 1).

Uses httpx (already in ai/requirements.txt) so no extra SDK is required.
"""

from __future__ import annotations

import json
import logging
import os
import random
import time
from typing import Type, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class GroqServiceError(Exception):
    """Raised when Groq API calls fail after retries or are unconfigured."""


class GroqInvalidResponseError(GroqServiceError):
    """Raised when Groq returns non-JSON or schema-invalid content."""


def _backoff_delay(attempt: int, base: float = 0.5) -> float:
    return base * (2 ** (attempt - 1)) + random.uniform(0.0, 0.25)


def chat_completion(
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.1,
    json_mode: bool = False,
    timeout: float | None = None,
    max_retries: int | None = None,
) -> str:
    """Execute a Groq /chat/completions call with retry & rate-limit handling."""
    settings = get_settings()
    api_key = (settings.GROQ_API_KEY or os.getenv("GROQ_API_KEY") or "").strip()
    backup_key = (os.getenv("GROQ_API_KEY_BACKUP") or "").strip()
    keys = [k for k in (api_key, backup_key) if k]
    model = (settings.GROQ_MODEL or os.getenv("GROQ_MODEL") or "llama-3.3-70b-versatile").strip()
    base_url = (settings.GROQ_API_URL or "https://api.groq.com/openai/v1").rstrip("/")

    if not keys:
        raise GroqServiceError("GROQ_API_KEY is not configured.")

    req_timeout = timeout if timeout is not None else float(os.getenv("GROQ_TIMEOUT_SECONDS", "30"))
    retries = max_retries if max_retries is not None else int(os.getenv("GROQ_MAX_RETRIES", "3"))
    attempts = max(1, retries)

    payload: dict = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    last_error: Exception | None = None

    for attempt in range(1, attempts + 1):
        active_key = keys[(attempt - 1) % len(keys)]
        try:
            with httpx.Client(timeout=req_timeout) as client:
                response = client.post(
                    f"{base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {active_key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )

            if response.status_code == 429 or response.status_code >= 500:
                last_error = GroqServiceError(f"Groq HTTP {response.status_code}")
                if attempt < attempts:
                    retry_after = response.headers.get("retry-after")
                    delay = float(retry_after) if retry_after and retry_after.isdigit() else _backoff_delay(attempt)
                    logger.warning("Groq transient HTTP %s (attempt %s/%s); retrying in %.2fs", response.status_code, attempt, attempts, delay)
                    time.sleep(delay)
                    continue
                raise last_error

            if response.status_code >= 400:
                raise GroqServiceError(f"Groq HTTP {response.status_code}: {response.text[:200]}")

            data = response.json()
            content = data["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise GroqInvalidResponseError("Groq returned empty content.")
            return content.strip()

        except (httpx.TimeoutException, httpx.RequestError) as exc:
            last_error = GroqServiceError(f"Groq network error: {exc}")
            if attempt < attempts:
                delay = _backoff_delay(attempt)
                logger.warning("Groq network error (attempt %s/%s); retrying in %.2fs", attempt, attempts, delay)
                time.sleep(delay)
                continue
            raise last_error from exc
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise GroqInvalidResponseError(f"Malformed Groq response envelope: {exc}") from exc

    raise last_error or GroqServiceError("Groq request failed.")


def structured_completion(
    messages: list[dict[str, str]],
    schema: Type[T],
    *,
    temperature: float = 0.0,
    timeout: float | None = None,
    max_retries: int | None = None,
) -> T:
    """Request JSON from Groq and validate strictly against a Pydantic schema."""
    raw = chat_completion(
        messages,
        temperature=temperature,
        json_mode=True,
        timeout=timeout,
        max_retries=max_retries,
    )

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise GroqInvalidResponseError(f"Groq returned invalid JSON: {exc}") from exc

    try:
        return schema.model_validate(parsed)
    except ValidationError as exc:
        raise GroqInvalidResponseError(f"Groq response failed schema validation: {exc}") from exc
