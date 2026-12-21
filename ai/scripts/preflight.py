"""Deployment preflight check for the Python AI Engine (Phase 9).

Checks configuration presence and format without printing secret values.
Does not prove external provider credentials are valid or reachable.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

REQUIRED_VARIABLES = [
    "INTERNAL_API_KEY",
]


def validate() -> list[str]:
    errors: list[str] = []

    for name in REQUIRED_VARIABLES:
        value = os.getenv(name)
        if not value or not value.strip():
            errors.append(f"{name} is missing")
        elif len(value) < 32:
            errors.append(f"{name} must contain at least 32 characters")

    groq_key = (os.getenv("GROQ_API_KEY") or "").strip()
    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not groq_key and not gemini_key:
        errors.append("GEMINI_API_KEY (or GROQ_API_KEY) is missing")
    else:
        for name, val in [("GEMINI_API_KEY", gemini_key), ("GROQ_API_KEY", groq_key)]:
            if val and len(val) < 32:
                errors.append(f"{name} must contain at least 32 characters")

    database_url = os.getenv("AI_DATABASE_URL") or os.getenv("DATABASE_URL")
    if database_url:
        parsed = urlparse(database_url)
        if parsed.scheme not in ("postgres", "postgresql"):
            errors.append("AI_DATABASE_URL must be a PostgreSQL URL")

    return errors


def main() -> int:
    errors = validate()
    if errors:
        print("\nPREFLIGHT FAILED", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print("\nPREFLIGHT PASSED")
    print("Required AI deployment variables are configured.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
