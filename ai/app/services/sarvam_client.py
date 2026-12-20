"""Sarvam AI STT/TTS client for Paytm Saathi Claims (Phase 6).

STT: POST https://api.sarvam.ai/speech-to-text (model=saaras:v4, mode=transcribe)
TTS: POST https://api.sarvam.ai/text-to-speech (model=bulbul:v4-flash, speaker=shubh_enhi_ads, output_audio_codec=wav)
"""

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


async def sarvam_stt(
    audio_bytes: bytes,
    filename: str = "audio.wav",
    mime_type: str = "audio/wav",
    language: str = "hi",
) -> dict[str, Any]:
    """Transcribe audio via Sarvam saaras:v4 with safe stub/fallback."""
    settings = get_settings()
    if settings.AI_STUB_MODE or not settings.SARVAM_API_KEY:
        return {
            "transcript": "",
            "language": LANGUAGE_MAP.get(language, "hi-IN"),
            "model": "saaras:v4",
            "provider": "sarvam",
            "stub": True,
            "fallback": True,
            "message": "Sarvam STT is in stub mode or SARVAM_API_KEY is missing. Please type your message.",
        }

    try:
        async with httpx.AsyncClient(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
            response = await client.post(
                f"{settings.SARVAM_API_URL.rstrip('/')}/speech-to-text",
                headers={"api-subscription-key": settings.SARVAM_API_KEY},
                data={
                    "model": "saaras:v4",
                    "mode": "transcribe",
                    "language_code": LANGUAGE_MAP.get(language, "hi-IN"),
                },
                files={"file": (filename, audio_bytes, mime_type)},
            )
            if response.status_code != 200:
                return {
                    "transcript": "",
                    "language": LANGUAGE_MAP.get(language, "hi-IN"),
                    "model": "saaras:v4",
                    "provider": "sarvam",
                    "stub": False,
                    "fallback": True,
                    "message": f"Sarvam STT failed with HTTP {response.status_code}.",
                }
            data = response.json()
            return {
                "transcript": data.get("transcript", ""),
                "language": data.get("language_code", LANGUAGE_MAP.get(language, "hi-IN")),
                "model": "saaras:v4",
                "provider": "sarvam",
                "stub": False,
                "fallback": False,
            }
    except Exception as exc:
        logger.warning("Sarvam STT request failed: %s", exc)
        return {
            "transcript": "",
            "language": LANGUAGE_MAP.get(language, "hi-IN"),
            "model": "saaras:v4",
            "provider": "sarvam",
            "stub": False,
            "fallback": True,
            "message": "Sarvam STT service is currently unavailable.",
        }


async def sarvam_tts(text: str, language: str = "hi") -> dict[str, Any]:
    """Synthesize speech via Sarvam bulbul:v4-flash (returns base64 wav in audios[0])."""
    settings = get_settings()
    if settings.AI_STUB_MODE or not settings.SARVAM_API_KEY:
        return {
            "audio_base64": None,
            "mime_type": "audio/wav",
            "language": LANGUAGE_MAP.get(language, "hi-IN"),
            "model": "bulbul:v4-flash",
            "speaker": "shubh_enhi_ads",
            "provider": "sarvam",
            "stub": True,
            "fallback": True,
            "message": "Sarvam TTS is in stub mode or SARVAM_API_KEY is missing.",
        }

    try:
        async with httpx.AsyncClient(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
            response = await client.post(
                f"{settings.SARVAM_API_URL.rstrip('/')}/text-to-speech",
                headers={"api-subscription-key": settings.SARVAM_API_KEY},
                json={
                    "inputs": [text],
                    "target_language_code": LANGUAGE_MAP.get(language, "hi-IN"),
                    "model": "bulbul:v4-flash",
                    "speaker": "shubh_enhi_ads",
                    "output_audio_codec": "wav",
                },
            )
            if response.status_code != 200:
                return {
                    "audio_base64": None,
                    "mime_type": "audio/wav",
                    "language": LANGUAGE_MAP.get(language, "hi-IN"),
                    "model": "bulbul:v4-flash",
                    "provider": "sarvam",
                    "stub": False,
                    "fallback": True,
                    "message": f"Sarvam TTS failed with HTTP {response.status_code}.",
                }
            data = response.json()
            audios = data.get("audios") or []
            return {
                "audio_base64": audios[0] if audios else None,
                "mime_type": "audio/wav",
                "language": LANGUAGE_MAP.get(language, "hi-IN"),
                "model": "bulbul:v4-flash",
                "speaker": "shubh_enhi_ads",
                "provider": "sarvam",
                "stub": False,
                "fallback": not bool(audios),
            }
    except Exception as exc:
        logger.warning("Sarvam TTS request failed: %s", exc)
        return {
            "audio_base64": None,
            "mime_type": "audio/wav",
            "language": LANGUAGE_MAP.get(language, "hi-IN"),
            "model": "bulbul:v4-flash",
            "provider": "sarvam",
            "stub": False,
            "fallback": True,
            "message": "Sarvam TTS service is currently unavailable.",
        }
