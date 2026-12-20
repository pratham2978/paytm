"""Indian vehicle registration number normalization, validation, and extraction (Phase 10 — Part 2).

Note: Format validation increases confidence slightly, but does NOT prove
vehicle ownership or claim authenticity.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

ALPHA_TO_DIGIT = str.maketrans({"O": "0", "Q": "0", "I": "1", "L": "1", "Z": "2", "S": "5", "B": "8", "G": "6"})
DIGIT_TO_ALPHA = str.maketrans({"0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G"})

STANDARD_RE = re.compile(r"^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$")
BH_RE = re.compile(r"^\d{2}BH\d{4}[A-Z]{2}$")


@dataclass
class VehicleNumberResult:
    registration_number: str | None
    is_valid_format: bool
    format_type: str | None
    confidence: float
    original_text: str


def _clean_text(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (text or "").upper())


def _convert_numeric_positions(segment: str) -> str:
    return segment.translate(ALPHA_TO_DIGIT)


def _convert_alpha_positions(segment: str) -> str:
    return segment.translate(DIGIT_TO_ALPHA)


def normalize_candidate(candidate: str) -> str:
    """Normalize standard (1- or 2-digit district) and BH-series Indian plates."""
    value = _clean_text(candidate)

    # BH series: 22BH1234AA
    if len(value) == 10 and value[2:4] in {"BH", "8H"}:
        return (
            _convert_numeric_positions(value[:2])
            + "BH"
            + _convert_numeric_positions(value[4:8])
            + _convert_alpha_positions(value[8:10])
        )

    # Standard Indian registration format (length 7..11)
    if len(value) < 7 or len(value) > 11:
        return value

    state = _convert_alpha_positions(value[:2])
    remainder = value[2:]

    for district_length in (2, 1):
        if len(remainder) <= district_length:
            continue
        district = _convert_numeric_positions(remainder[:district_length])
        if not district.isdigit():
            continue
        remaining = remainder[district_length:]
        for number_length in (4, 3, 2, 1):
            if len(remaining) <= number_length:
                continue
            series = _convert_alpha_positions(remaining[:-number_length])
            number = _convert_numeric_positions(remaining[-number_length:])
            assembled = f"{state}{district}{series}{number}"
            if STANDARD_RE.match(assembled):
                return assembled

    return value


def validate_registration(number: str) -> tuple[bool, str | None]:
    cleaned = _clean_text(number)
    if BH_RE.match(cleaned):
        return True, "BH"
    if STANDARD_RE.match(cleaned):
        return True, "STANDARD"
    return False, None


def extract_registration_candidates(raw_text: str) -> list[str]:
    """Scan cleaned OCR text for candidate substrings of length 7..11."""
    cleaned = _clean_text(raw_text)
    if len(cleaned) < 7:
        return []

    seen: set[str] = set()
    candidates: list[str] = []
    for length in range(11, 6, -1):
        for start in range(0, len(cleaned) - length + 1):
            sub = cleaned[start : start + length]
            normalized = normalize_candidate(sub)
            valid, _ = validate_registration(normalized)
            if valid and normalized not in seen:
                seen.add(normalized)
                candidates.append(normalized)
    return candidates


def build_result(
    candidate: str,
    ocr_confidence: float,
    original_text: str,
) -> VehicleNumberResult:
    normalized = normalize_candidate(candidate)
    is_valid, format_type = validate_registration(normalized)
    confidence = max(0.0, min(1.0, float(ocr_confidence)))

    # Format match increases confidence slightly, but does NOT establish authenticity.
    if is_valid:
        confidence = min(1.0, confidence + 0.10)
    else:
        confidence *= 0.5

    return VehicleNumberResult(
        registration_number=normalized if is_valid else None,
        is_valid_format=is_valid,
        format_type=format_type,
        confidence=round(confidence, 4),
        original_text=original_text,
    )
