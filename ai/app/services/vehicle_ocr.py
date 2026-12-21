"""OpenCV preprocessing + Tesseract OCR wrapper for vehicle number extraction (Phase 10 — Part 2).

Uses pytesseract lazily so unit tests and fallback paths work even when the
system Tesseract binary is not installed.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import cv2
import numpy as np

from .vehicle_number import build_result, extract_registration_candidates

logger = logging.getLogger(__name__)


class OCRProcessingError(Exception):
    """Raised on empty, invalid, or undecodable image input."""


@dataclass
class OCRResult:
    extracted_number: str | None
    confidence: float
    is_valid_format: bool
    format_type: str | None
    raw_text: str
    status: str
    message: str


def decode_image(image_bytes: bytes) -> np.ndarray:
    if not image_bytes:
        raise OCRProcessingError("Image payload is empty.")
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise OCRProcessingError("Could not decode image bytes.")
    return image


def preprocess_image(image: np.ndarray) -> list[np.ndarray]:
    """Return 3 grayscale variants to improve OCR readability."""
    if image is None or image.size == 0:
        raise OCRProcessingError("Invalid image for preprocessing.")

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
    denoised = cv2.bilateralFilter(gray, 9, 75, 75)
    adaptive = cv2.adaptiveThreshold(
        denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 9
    )
    _, otsu = cv2.threshold(denoised, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return [gray, adaptive, otsu]


def _run_tesseract(variant: np.ndarray) -> tuple[str, float]:
    import pytesseract
    from pytesseract import Output

    data = pytesseract.image_to_data(
        variant,
        config="--oem 3 --psm 7 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -",
        output_type=Output.DICT,
    )
    tokens: list[str] = []
    confs: list[float] = []
    for txt, conf in zip(data.get("text", []), data.get("conf", [])):
        if txt and txt.strip():
            tokens.append(txt.strip())
            try:
                c = float(conf)
                if c >= 0:
                    confs.append(c / 100.0)
            except (TypeError, ValueError):
                pass
    avg_conf = sum(confs) / len(confs) if confs else 0.0
    return " ".join(tokens), avg_conf


def extract_vehicle_number(image_bytes: bytes, min_confidence: float = 0.70) -> OCRResult:
    """Decode, preprocess, run OCR across variants, and extract best valid Indian plate."""
    image = decode_image(image_bytes)
    variants = preprocess_image(image)

    best_result = None
    raw_texts: list[str] = []

    try:
        for variant in variants:
            text, conf = _run_tesseract(variant)
            if text:
                raw_texts.append(text)
            for candidate in extract_registration_candidates(text):
                res = build_result(candidate, conf, text)
                if best_result is None or (res.confidence, len(res.registration_number or "")) > (
                    best_result.confidence,
                    len(best_result.registration_number or ""),
                ):
                    best_result = res
    except Exception as exc:
        logger.warning("Tesseract OCR unavailable or failed: %s", exc)
        return OCRResult(
            extracted_number=None,
            confidence=0.0,
            is_valid_format=False,
            format_type=None,
            raw_text=" | ".join(raw_texts),
            status="OCR_UNAVAILABLE",
            message="OCR engine unavailable; routed to manual verification.",
        )

    if best_result is None or not best_result.is_valid_format:
        return OCRResult(
            extracted_number=None,
            confidence=0.0,
            is_valid_format=False,
            format_type=None,
            raw_text=" | ".join(raw_texts),
            status="NOT_FOUND",
            message="No valid Indian registration number detected; manual verification required.",
        )

    status = "OK" if best_result.confidence >= min_confidence else "LOW_CONFIDENCE"
    message = (
        "Registration number extracted."
        if status == "OK"
        else "OCR confidence is below threshold; manual verification required."
    )
    return OCRResult(
        extracted_number=best_result.registration_number,
        confidence=best_result.confidence,
        is_valid_format=best_result.is_valid_format,
        format_type=best_result.format_type,
        raw_text=best_result.original_text,
        status=status,
        message=message,
    )
