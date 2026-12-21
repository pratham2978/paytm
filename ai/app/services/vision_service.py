from __future__ import annotations

import base64
import logging
from typing import Any

logger = logging.getLogger(__name__)

# Thresholds for OpenCV photo quality checks
BLUR_LAPLACIAN_THRESHOLD = 80.0
BRIGHTNESS_MIN_THRESHOLD = 45.0
BRIGHTNESS_MAX_THRESHOLD = 225.0
MIN_WIDTH = 640
MIN_HEIGHT = 480


def classify_metrics(blur_score: float, brightness: float, width: int, height: int) -> dict[str, Any]:
    """Classify image quality from numerical metrics and recommend retake when poor."""
    issues: list[str] = []
    if blur_score < BLUR_LAPLACIAN_THRESHOLD:
        issues.append("Image appears blurry; please hold the camera steady and retake.")
    if brightness < BRIGHTNESS_MIN_THRESHOLD:
        issues.append("Image is too dark; please retake in better lighting.")
    elif brightness > BRIGHTNESS_MAX_THRESHOLD:
        issues.append("Image is overexposed; please avoid direct glare and retake.")
    if width < MIN_WIDTH or height < MIN_HEIGHT:
        issues.append(f"Image resolution ({width}x{height}) is low; minimum recommended is {MIN_WIDTH}x{MIN_HEIGHT}.")

    quality_score = max(0.0, round(1.0 - 0.25 * len(issues), 2))
    return {
        "quality_score": quality_score,
        "is_acceptable": len(issues) == 0,
        "retake_suggested": len(issues) > 0,
        "warnings": issues,
        "metrics": {
            "blur_laplacian": round(blur_score, 2),
            "brightness_mean": round(brightness, 2),
            "width": width,
            "height": height,
        },
        "requires_human_review": True,
        "note": "AI evaluates image quality only; it does not determine liability or payout amounts.",
    }


def analyze_photo_base64(image_base64: str) -> dict[str, Any]:
    """Decode base64 image and run OpenCV blur/brightness/resolution quality checks."""
    try:
        raw_bytes = base64.b64decode(image_base64)
    except Exception:
        return {
            "quality_score": 0.0,
            "is_acceptable": False,
            "retake_suggested": True,
            "warnings": ["Invalid base64 image payload."],
            "requires_human_review": True,
        }

    try:
        import cv2
        import numpy as np

        np_arr = np.frombuffer(raw_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if img is None:
            return {
                "quality_score": 0.0,
                "is_acceptable": False,
                "retake_suggested": True,
                "warnings": ["Could not decode image bytes."],
                "requires_human_review": True,
            }

        height, width = img.shape[:2]
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        brightness = float(gray.mean())
        return classify_metrics(blur_score, brightness, width, height)
    except Exception as exc:
        logger.warning("OpenCV unavailable or photo check failed: %s", exc)
        return {
            "quality_score": 0.0,
            "is_acceptable": False,
            "retake_suggested": False,
            "warnings": ["OpenCV is not available in this runtime; manual photo review required."],
            "requires_human_review": True,
            "stub": True,
        }
