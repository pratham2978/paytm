"""Deterministic AI Vision Trust Engine for Paytm Saathi Claims.

Computes normalized image quality scores:
    Q = 0.5 * B + 0.3 * L + 0.2 * R
Runs two independent plate readers (OCR + Gemini Vision) and produces a
deterministic rule-based outcome:
    - RETAKE
    - HUMAN_REVIEW
    - ACCEPT_FOR_VERIFICATION (NOT insurance approval)
"""

from __future__ import annotations

import base64
import json
import logging
import os
import re
from typing import Any

logger = logging.getLogger(__name__)

# Valid Indian registration number (e.g. MH01AB1234, DL3CAB1234)
PLATE_PATTERN = re.compile(r"^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$")

AI_EDIT_MARKERS = (
    b"stable diffusion",
    b"midjourney",
    b"dall-e",
    b"dalle",
    b"comfyui",
    b"firefly",
    b"ai-generated",
    b"ai generated",
    b"c2pa",
    b"photoshop",
    b"imagen",
)


def _detect_ai_or_edit_metadata(raw_bytes: bytes) -> bool:
    """Inspect image header/metadata bytes for known AI-generator or editor signatures."""
    sample = raw_bytes[:65536].lower()
    return any(marker in sample for marker in AI_EDIT_MARKERS)

PHOTO_QUALITY_MIN = float(os.getenv("PHOTO_QUALITY_MIN", "60"))
PHOTO_OCR_MIN = float(os.getenv("PHOTO_OCR_MIN", "0.80"))
MAX_PHOTO_BYTES = 8 * 1024 * 1024


def normalize_plate(raw: str | None) -> str:
    """Normalize 'mh 01 ab 1234' / 'MH-01-AB-1234' -> 'MH01AB1234'."""
    if not raw:
        return ""
    return re.sub(r"[^A-Z0-9]", "", raw.upper())


def is_valid_plate_format(plate: str) -> bool:
    return bool(plate and PLATE_PATTERN.match(plate))


def compute_quality_scores(
    blur_laplacian: float,
    brightness_mean: float,
    width: int,
    height: int,
) -> dict[str, float]:
    """Map raw OpenCV signals to 0..100 scores and compute Q = 0.5B + 0.3L + 0.2R."""
    # Blur: Laplacian variance >= 150 -> 100
    blur_score = max(0.0, min(100.0, (blur_laplacian / 150.0) * 100.0))

    # Brightness: ideal range centered around 128 (45..220 gets high score)
    distance = abs(brightness_mean - 128.0)
    brightness_score = max(0.0, min(100.0, 100.0 - (distance / 128.0) * 100.0))

    # Resolution: shorter dimension >= 720px -> 100
    shorter = min(width, height)
    resolution_score = max(0.0, min(100.0, (shorter / 720.0) * 100.0))

    quality = 0.5 * blur_score + 0.3 * brightness_score + 0.2 * resolution_score
    return {
        "blur": round(blur_score, 1),
        "brightness": round(brightness_score, 1),
        "resolution": round(resolution_score, 1),
        "quality": round(quality, 1),
    }


def evaluate_deterministic_decision(
    *,
    scores: dict[str, float],
    ocr_plate: str,
    ocr_confidence: float,
    ocr_failed: bool,
    gemini_visible: bool,
    gemini_plate: str,
    gemini_suspected_edit: bool,
    gemini_failed: bool,
    expected_plate: str,
    quality_min: float = PHOTO_QUALITY_MIN,
    ocr_min: float = PHOTO_OCR_MIN,
) -> dict[str, Any]:
    """Evaluate verification decision deterministically in exact rule order."""
    norm_ocr = normalize_plate(ocr_plate)
    norm_gemini = normalize_plate(gemini_plate)
    norm_expected = normalize_plate(expected_plate)

    plate_format_valid = is_valid_plate_format(norm_ocr) if norm_ocr else False
    readers_agree = bool(norm_ocr and norm_gemini and norm_ocr == norm_gemini)
    plate_match = bool(readers_agree and norm_expected and norm_ocr == norm_expected)

    def result(decision: str, reason: str) -> dict[str, Any]:
        return {
            "decision": decision,
            "reason": reason,
            "scores": scores,
            "ocr": {"plate": norm_ocr, "confidence": round(float(ocr_confidence), 4)},
            "gemini": {
                "visible": bool(gemini_visible),
                "plate": norm_gemini,
                "suspected_edit": bool(gemini_suspected_edit),
            },
            "plate_format_valid": plate_format_valid,
            "plate_match": plate_match,
            "readers_agree": readers_agree,
        }

    # 1. Image quality below threshold -> RETAKE
    if scores.get("quality", 0.0) < quality_min:
        return result(
            "RETAKE",
            f"Image quality ({scores.get('quality', 0.0)}) is below the minimum threshold ({quality_min}). Please retake in good lighting with a steady camera.",
        )

    # 2. Plate not visible -> RETAKE
    if not gemini_failed and not gemini_visible:
        return result("RETAKE", "Vehicle number plate is not clearly visible. Please retake with the full plate in frame.")

    # 3. Automatic reader failure -> HUMAN_REVIEW
    if ocr_failed or gemini_failed:
        return result("HUMAN_REVIEW", "One or more automatic plate readers were unavailable; routed to human agent review.")

    # 4. Invalid plate format -> HUMAN_REVIEW
    if not plate_format_valid:
        return result("HUMAN_REVIEW", "Extracted number plate format could not be validated; routed to human review.")

    # 5. OCR confidence too low -> HUMAN_REVIEW
    if ocr_confidence < ocr_min:
        return result(
            "HUMAN_REVIEW",
            f"OCR confidence ({ocr_confidence:.2f}) is below threshold ({ocr_min:.2f}); routed to human review.",
        )

    # 6. OCR and Gemini disagree -> HUMAN_REVIEW
    if not readers_agree:
        return result(
            "HUMAN_REVIEW",
            f"OCR ({norm_ocr or 'empty'}) and Gemini Vision ({norm_gemini or 'empty'}) readings disagreed; routed to human review.",
        )

    # 7. Both readers agree but plate mismatches claim -> HUMAN_REVIEW (NOT fraud accusation)
    if norm_expected and norm_ocr != norm_expected:
        return result(
            "HUMAN_REVIEW",
            f"Detected plate ({norm_ocr}) differs from claim vehicle number ({norm_expected}); routed to human review.",
        )

    # 8. Both readers agree and plate matches claim -> ACCEPT_FOR_VERIFICATION (NOT insurance approval)
    if plate_match:
        note = " Note: suspected image edit observation flagged for agent awareness." if gemini_suspected_edit else ""
        return result(
            "ACCEPT_FOR_VERIFICATION",
            f"Image quality and independent number plate checks passed.{note}",
        )

    return result("HUMAN_REVIEW", "Could not confirm vehicle plate match automatically; routed to human review.")


def _run_opencv_quality(raw_bytes: bytes) -> tuple[dict[str, float] | None, Any]:
    try:
        import cv2
        import numpy as np

        np_arr = np.frombuffer(raw_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if img is None:
            return None, None
        height, width = img.shape[:2]
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blur_lap = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        bright_mean = float(gray.mean())
        return compute_quality_scores(blur_lap, bright_mean, width, height), img
    except Exception as exc:
        logger.warning("OpenCV quality analysis unavailable: %s", exc)
        return None, None


def _run_ocr_reader(img: Any) -> tuple[str, float, bool]:
    if os.getenv("STUB_OCR", "false").lower() == "true" or img is None:
        return "", 0.0, True
    try:
        from paddleocr import PaddleOCR

        ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
        results = ocr.ocr(img, cls=True)
        best_plate = ""
        best_conf = 0.0
        for block in results or []:
            for line in block or []:
                if len(line) >= 2 and isinstance(line[1], (list, tuple)):
                    text = normalize_plate(str(line[1][0]))
                    conf = float(line[1][1])
                    if is_valid_plate_format(text) and conf > best_conf:
                        best_plate = text
                        best_conf = conf
        return best_plate, best_conf, False
    except Exception as exc:
        logger.warning("OCR reader failed: %s", exc)
        return "", 0.0, True


def _run_gemini_vision(raw_bytes: bytes, mime_type: str = "image/jpeg") -> tuple[bool, str, bool, bool]:
    from app.config import get_settings

    settings = get_settings()
    if (
        not settings.GEMINI_API_KEY
        or os.getenv("STUB_GEMINI", "false").lower() == "true"
        or settings.AI_STUB_MODE
    ):
        return False, "", False, True

    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(model_name=settings.GEMINI_MODEL)
        prompt = (
            "Inspect this vehicle photo and respond ONLY with strict JSON: "
            '{"visible": boolean, "plate": string, "suspected_edit": boolean}. '
            "Do NOT guess unreadable characters; return empty string if unreadable. "
            "Never approve or reject the claim."
        )
        res = model.generate_content([prompt, {"mime_type": mime_type, "data": raw_bytes}])
        parsed = json.loads((res.text or "{}").strip().strip("`").replace("json\n", "", 1))
        return (
            bool(parsed.get("visible", False)),
            normalize_plate(str(parsed.get("plate", ""))),
            bool(parsed.get("suspected_edit", False)),
            False,
        )
    except Exception as exc:
        logger.warning("Gemini Vision reader failed: %s", exc)
        return False, "", False, True


def verify_vehicle_photo(image_base64: str, expected_vehicle_number: str, mime_type: str = "image/jpeg") -> dict[str, Any]:
    """Decode image, measure OpenCV quality, run dual readers, and apply deterministic decision engine."""
    try:
        raw_bytes = base64.b64decode(image_base64)
    except Exception:
        return evaluate_deterministic_decision(
            scores={"blur": 0.0, "brightness": 0.0, "resolution": 0.0, "quality": 0.0},
            ocr_plate="",
            ocr_confidence=0.0,
            ocr_failed=True,
            gemini_visible=False,
            gemini_plate="",
            gemini_suspected_edit=False,
            gemini_failed=True,
            expected_plate=expected_vehicle_number,
        )

    if len(raw_bytes) > MAX_PHOTO_BYTES:
        return evaluate_deterministic_decision(
            scores={"blur": 0.0, "brightness": 0.0, "resolution": 0.0, "quality": 0.0},
            ocr_plate="",
            ocr_confidence=0.0,
            ocr_failed=True,
            gemini_visible=False,
            gemini_plate="",
            gemini_suspected_edit=False,
            gemini_failed=True,
            expected_plate=expected_vehicle_number,
        )

    scores, img = _run_opencv_quality(raw_bytes)
    if scores is None:
        return evaluate_deterministic_decision(
            scores={"blur": 0.0, "brightness": 0.0, "resolution": 0.0, "quality": 0.0},
            ocr_plate="",
            ocr_confidence=0.0,
            ocr_failed=True,
            gemini_visible=True,
            gemini_plate="",
            gemini_suspected_edit=False,
            gemini_failed=True,
            expected_plate=expected_vehicle_number,
        )

    # Run independent readers
    ocr_plate, ocr_conf, ocr_failed = _run_ocr_reader(img)
    gemini_visible, gemini_plate, gemini_edit, gemini_failed = _run_gemini_vision(raw_bytes, mime_type=mime_type)
    if _detect_ai_or_edit_metadata(raw_bytes):
        gemini_edit = True

    return evaluate_deterministic_decision(
        scores=scores,
        ocr_plate=ocr_plate,
        ocr_confidence=ocr_conf,
        ocr_failed=ocr_failed,
        gemini_visible=gemini_visible,
        gemini_plate=gemini_plate,
        gemini_suspected_edit=gemini_edit,
        gemini_failed=gemini_failed,
        expected_plate=expected_vehicle_number,
    )
