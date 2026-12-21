from __future__ import annotations

import logging
from typing import Any
import httpx
from app.config import get_settings

logger = logging.getLogger(__name__)

LANGUAGE_MAP = {
    "en": "en-IN",
    "hi": "hi-IN",
    "mr": "mr-IN",
    "hinglish": "hi-IN",
}


async def transcribe_audio(audio_bytes: bytes, filename: str, mime_type: str, language: str = "hi") -> dict[str, Any]:
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        return {
            "transcript": "",
            "language": language,
            "provider": "sarvam",
            "fallback": True,
            "message": "SARVAM_API_KEY is not configured. Please type your message.",
        }

    try:
        async with httpx.AsyncClient(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
            response = await client.post(
                f"{settings.SARVAM_API_URL.rstrip('/')}/speech-to-text",
                headers={"api-subscription-key": settings.SARVAM_API_KEY},
                data={"language_code": LANGUAGE_MAP.get(language, "hi-IN")},
                files={"file": (filename or "audio.wav", audio_bytes, mime_type or "audio/wav")},
            )
            if response.status_code != 200:
                return {
                    "transcript": "",
                    "language": language,
                    "provider": "sarvam",
                    "fallback": True,
                    "message": f"Sarvam STT failed with HTTP {response.status_code}.",
                }
            payload = response.json()
            return {
                "transcript": payload.get("transcript", ""),
                "language": payload.get("language_code", language),
                "provider": "sarvam",
                "fallback": False,
            }
    except Exception as exc:
        logger.warning("Sarvam STT error: %s", exc)
        return {
            "transcript": "",
            "language": language,
            "provider": "sarvam",
            "fallback": True,
            "message": "Voice transcription service unavailable.",
        }


async def synthesize_speech(text: str, language: str = "hi") -> dict[str, Any]:
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        return {
            "audio_base64": None,
            "mime_type": "audio/wav",
            "language": language,
            "provider": "sarvam",
            "fallback": True,
            "message": "SARVAM_API_KEY is not configured.",
        }

    try:
        async with httpx.AsyncClient(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
            response = await client.post(
                f"{settings.SARVAM_API_URL.rstrip('/')}/text-to-speech",
                headers={"api-subscription-key": settings.SARVAM_API_KEY},
                json={
                    "inputs": [text],
                    "target_language_code": LANGUAGE_MAP.get(language, "hi-IN"),
                    "model": "bulbul:v1",
                },
            )
            if response.status_code != 200:
                return {
                    "audio_base64": None,
                    "mime_type": "audio/wav",
                    "language": language,
                    "provider": "sarvam",
                    "fallback": True,
                    "message": f"Sarvam TTS failed with HTTP {response.status_code}.",
                }
            payload = response.json()
            audios = payload.get("audios") or []
            return {
                "audio_base64": audios[0] if audios else None,
                "mime_type": "audio/wav",
                "language": language,
                "provider": "sarvam",
                "fallback": not bool(audios),
            }
    except Exception as exc:
        logger.warning("Sarvam TTS error: %s", exc)
        return {
            "audio_base64": None,
            "mime_type": "audio/wav",
            "language": language,
            "provider": "sarvam",
            "fallback": True,
            "message": "Voice synthesis service unavailable.",
        }
