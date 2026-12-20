"""Deterministic vision decision combiner (Phase 10 — Part 5).

Reuses the 3 allowed decision values from PhotoAssessment:
  - ACCEPT_FOR_VERIFICATION (NOT claim approval)
  - RETAKE
  - HUMAN_REVIEW
"""

from __future__ import annotations

from dataclasses import dataclass
from .photo_quality import PhotoQuality
from .vehicle_number import normalize_candidate


@dataclass
class VisionDecision:
    decision: str
    confidence: float
    reasons: list[str]
    extracted_vehicle_number: str | None
    requires_human_review: bool


def decide_photo(
    quality: PhotoQuality,
    ocr_number: str | None,
    ocr_confidence: float,
    ocr_status: str,
    expected_vehicle_number: str | None = None,
) -> VisionDecision:
    reasons = list(quality.reasons)

    # 1. Poor image quality -> ask customer to retake
    if quality.quality == "POOR":
        return VisionDecision(
            decision="RETAKE",
            confidence=0.90,
            reasons=reasons or ["Image quality is insufficient."],
            extracted_vehicle_number=ocr_number,
            requires_human_review=False,
        )

    # 2. OCR unavailable / failed / low confidence / missing -> human review
    if ocr_status != "OK" or not ocr_number:
        reasons.append(f"OCR status is {ocr_status}; routed to human review.")
        return VisionDecision(
            decision="HUMAN_REVIEW",
            confidence=round(max(0.0, min(1.0, float(ocr_confidence))), 4),
            reasons=reasons,
            extracted_vehicle_number=ocr_number,
            requires_human_review=True,
        )

    # 3. Compare with claim vehicle number (mismatch -> HUMAN_REVIEW, NOT fraud)
    if expected_vehicle_number:
        norm_expected = normalize_candidate(expected_vehicle_number)
        norm_ocr = normalize_candidate(ocr_number)
        if norm_ocr != norm_expected:
            reasons.append(
                f"Extracted plate ({norm_ocr}) differs from claim vehicle number ({norm_expected}); routed to human review."
            )
            return VisionDecision(
                decision="HUMAN_REVIEW",
                confidence=round(max(0.0, min(1.0, float(ocr_confidence))), 4),
                reasons=reasons,
                extracted_vehicle_number=norm_ocr,
                requires_human_review=True,
            )

    return VisionDecision(
        decision="ACCEPT_FOR_VERIFICATION",
        confidence=round(max(0.0, min(1.0, float(ocr_confidence))), 4),
        reasons=reasons or ["Image quality and OCR format checks passed (not claim approval)."],
        extracted_vehicle_number=normalize_candidate(ocr_number),
        requires_human_review=False,
    )
