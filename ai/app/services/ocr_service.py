from __future__ import annotations

import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

# Standard Indian vehicle registration pattern (e.g., MH12AB1234, DL01XY9999)
INDIAN_PLATE_REGEX = re.compile(r"\b([A-Z]{2}\s?\d{2}\s?[A-Z]{1,3}\s?\d{4})\b")
DL_REGEX = re.compile(r"\b([A-Z]{2}\d{2}\s?\d{11})\b")
POLICY_REGEX = re.compile(r"\b(MOTOR-[A-Z0-9-]+|[A-Z]{2,5}\d{6,14})\b")


def extract_fields_from_text(text: str, doc_type: str = "other", expected_plate: str | None = None) -> dict[str, Any]:
    """Deterministic field extraction from OCR text with plate validation & review flags."""
    upper_text = (text or "").upper()
    fields: dict[str, Any] = {}
    warnings: list[str] = []

    plate_match = INDIAN_PLATE_REGEX.search(upper_text)
    if plate_match:
        normalized_plate = re.sub(r"\s+", "", plate_match.group(1))
        fields["registration_number"] = normalized_plate
        if expected_plate:
            norm_expected = re.sub(r"\s+", "", expected_plate.upper())
            if normalized_plate != norm_expected:
                warnings.append(
                    f"Extracted plate ({normalized_plate}) does not match expected vehicle number ({norm_expected})."
                )
    elif doc_type in ("rc_book", "VEHICLE_RC", "number_plate_photo"):
        warnings.append("Vehicle registration number could not be detected.")

    dl_match = DL_REGEX.search(upper_text)
    if dl_match:
        fields["licence_number"] = re.sub(r"\s+", "", dl_match.group(1))

    policy_match = POLICY_REGEX.search(upper_text)
    if policy_match:
        fields["policy_number"] = policy_match.group(1)

    if not upper_text.strip():
        warnings.append("No readable text extracted; manual verification required.")

    confidence = 0.0 if not upper_text.strip() else (0.9 if fields and not warnings else 0.6)
    requires_human_review = bool(warnings) or confidence < 0.75

    return {
        "document_type": doc_type,
        "extracted_fields": fields,
        "confidence": confidence,
        "warnings": warnings,
        "requires_human_review": requires_human_review,
        "raw_text_preview": (text or "")[:400],
    }


def analyze_document(
    doc_type: str = "other",
    raw_text: str | None = None,
    image_bytes: bytes | None = None,
    expected_vehicle_number: str | None = None,
) -> dict[str, Any]:
    """Run PaddleOCR when image bytes are provided and PaddleOCR is installed; else extract from raw_text."""
    text = raw_text or ""
    used_ocr = False

    if image_bytes and not text:
        try:
            import numpy as np
            import cv2
            from paddleocr import PaddleOCR

            np_arr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is not None:
                ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
                results = ocr.ocr(img, cls=True)
                lines = []
                for block in results or []:
                    for line in block or []:
                        if len(line) >= 2 and isinstance(line[1], (list, tuple)):
                            lines.append(str(line[1][0]))
                text = "\n".join(lines)
                used_ocr = True
        except Exception as exc:
            logger.warning("PaddleOCR unavailable or failed: %s", exc)

    result = extract_fields_from_text(text, doc_type=doc_type, expected_plate=expected_vehicle_number)
    result["ocr_engine_used"] = used_ocr
    return result
