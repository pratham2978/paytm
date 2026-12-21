from unittest.mock import patch
import cv2
import numpy as np
import pytest

from app.services.vehicle_ocr import (
    OCRProcessingError,
    decode_image,
    extract_vehicle_number,
    preprocess_image,
)


def _encode_blank_jpg(width: int = 600, height: int = 300) -> bytes:
    img = np.zeros((height, width, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def test_empty_image_rejected():
    with pytest.raises(OCRProcessingError):
        decode_image(b"")


def test_invalid_image_rejected():
    with pytest.raises(OCRProcessingError):
        decode_image(b"not an image")


def test_preprocessing_returns_three_grayscale_variants():
    image = np.zeros((300, 600, 3), dtype=np.uint8)
    variants = preprocess_image(image)
    assert len(variants) == 3
    for variant in variants:
        assert len(variant.shape) == 2


def test_extract_vehicle_number_with_mocked_ocr():
    raw_jpg = _encode_blank_jpg()
    with patch("app.services.vehicle_ocr._run_tesseract", return_value=("MH 12 AB 1234", 0.88)):
        result = extract_vehicle_number(raw_jpg)
    assert result.status == "OK"
    assert result.extracted_number == "MH12AB1234"
    assert result.is_valid_format is True
    assert result.confidence >= 0.88


def test_extract_vehicle_number_low_confidence_flags_manual():
    raw_jpg = _encode_blank_jpg()
    with patch("app.services.vehicle_ocr._run_tesseract", return_value=("MH12AB1234", 0.30)):
        result = extract_vehicle_number(raw_jpg, min_confidence=0.70)
    assert result.status == "LOW_CONFIDENCE"
    assert result.extracted_number == "MH12AB1234"


def test_extract_vehicle_number_handles_missing_tesseract():
    raw_jpg = _encode_blank_jpg()
    with patch("app.services.vehicle_ocr._run_tesseract", side_effect=RuntimeError("tesseract not installed")):
        result = extract_vehicle_number(raw_jpg)
    assert result.status == "OCR_UNAVAILABLE"
    assert result.extracted_number is None
