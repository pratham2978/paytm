"""Common wrapper for executing AI operations with structured safe fallback (Phase 10 — Part 8)."""

from __future__ import annotations

import logging
from typing import Any, Callable

from .ai_fallbacks import safe_ai_response

logger = logging.getLogger(__name__)


def execute_ai_operation(operation: Callable[..., Any], *args: Any, **kwargs: Any) -> dict:
    try:
        result = operation(*args, **kwargs)
        return {
            "success": True,
            "data": result,
            "error": None,
        }
    except Exception as error:
        logger.exception("AI operation failed: %s", getattr(operation, "__name__", repr(operation)))
        return safe_ai_response(error)
