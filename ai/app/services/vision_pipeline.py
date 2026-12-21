"""End-to-end Phase 10 vision assessment pipeline."""

from __future__ import annotations

from dataclasses import asdict
import cv2

from .photo_quality import assess_photo_quality
from .plate_detector import detect_plate_candidates
from .vehicle_ocr import decode_image, extract_vehicle_number
from .vision_decision import decide_photo


def assess_vehicle_photo(
    image_bytes: bytes,
    expected_vehicle_number: str | None = None,
) -> dict:
    image = decode_image(image_bytes)
    quality = assess_photo_quality(image)
    candidates = detect_plate_candidates(image)

    # Use largest contour crop when found; otherwise OCR the full original image.
    ocr_bytes = image_bytes
    if candidates:
        success, encoded = cv2.imencode(".jpg", candidates[0].image)
        if success:
            ocr_bytes = encoded.tobytes()

    ocr_result = extract_vehicle_number(ocr_bytes)
    decision = decide_photo(
        quality=quality,
        ocr_number=ocr_result.extracted_number,
        ocr_confidence=ocr_result.confidence,
        ocr_status=ocr_result.status,
        expected_vehicle_number=expected_vehicle_number,
    )

    return {
        "decision": decision.decision,
        "confidence": decision.confidence,
        "reasons": decision.reasons,
        "extracted_vehicle_number": decision.extracted_vehicle_number,
        "requires_human_review": decision.requires_human_review,
        "quality": asdict(quality),
        "ocr": asdict(ocr_result),
        "plate_candidates_found": len(candidates),
    }
