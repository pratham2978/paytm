"""Safe AI error fallback responses that never leak secrets or internal stack traces (Phase 10 — Part 8)."""

from __future__ import annotations

from .groq_client import GroqInvalidResponseError, GroqServiceError


def safe_ai_response(error: Exception) -> dict:
    if isinstance(error, GroqInvalidResponseError):
        return {
            "success": False,
            "status": "INVALID_AI_RESPONSE",
            "message": "We could not verify the generated response. Please request human assistance.",
            "requires_human_review": True,
        }

    if isinstance(error, GroqServiceError):
        return {
            "success": False,
            "status": "AI_TEMPORARILY_UNAVAILABLE",
            "message": "Our AI service is temporarily unavailable. Please try again later or contact support.",
            "requires_human_review": True,
        }

    return {
        "success": False,
        "status": "AI_OPERATION_FAILED",
        "message": "An unexpected AI error occurred. Routed safely to human support.",
        "requires_human_review": True,
    }
