"""Unit tests for the deterministic AI Vision Trust Engine."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.vision_trust_engine import (
    compute_quality_scores,
    evaluate_deterministic_decision,
    is_valid_plate_format,
    normalize_plate,
)


def _base_scores(quality_ok: bool = True):
    if quality_ok:
        return {"blur": 92.0, "brightness": 85.0, "resolution": 100.0, "quality": 91.5}
    return {"blur": 20.0, "brightness": 25.0, "resolution": 60.0, "quality": 29.5}


def test_normalize_plate():
    assert normalize_plate("mh 01 ab 1234") == "MH01AB1234"
    assert normalize_plate("MH-01-AB-1234") == "MH01AB1234"
    assert normalize_plate("MH01AB1234") == "MH01AB1234"


def test_valid_plate_format():
    assert is_valid_plate_format("MH01AB1234") is True
    assert is_valid_plate_format("BADPLATE") is False


def test_quality_formula():
    scores = compute_quality_scores(blur_laplacian=150.0, brightness_mean=128.0, width=1280, height=720)
    assert scores["quality"] == 100.0


def test_blurry_or_dark_returns_retake():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=False),
        ocr_plate="MH01AB1234",
        ocr_confidence=0.96,
        ocr_failed=False,
        gemini_visible=True,
        gemini_plate="MH01AB1234",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "RETAKE"


def test_plate_not_visible_returns_retake():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=True),
        ocr_plate="",
        ocr_confidence=0.0,
        ocr_failed=False,
        gemini_visible=False,
        gemini_plate="",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "RETAKE"


def test_reader_failure_returns_human_review():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=True),
        ocr_plate="",
        ocr_confidence=0.0,
        ocr_failed=True,
        gemini_visible=True,
        gemini_plate="MH01AB1234",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "HUMAN_REVIEW"


def test_disagreement_returns_human_review():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=True),
        ocr_plate="MH01AB1234",
        ocr_confidence=0.95,
        ocr_failed=False,
        gemini_visible=True,
        gemini_plate="MH01AB1235",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "HUMAN_REVIEW"
    assert res["readers_agree"] is False


def test_wrong_plate_returns_human_review():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=True),
        ocr_plate="DL01XY9999",
        ocr_confidence=0.96,
        ocr_failed=False,
        gemini_visible=True,
        gemini_plate="DL01XY9999",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "HUMAN_REVIEW"
    assert res["readers_agree"] is True
    assert res["plate_match"] is False


def test_matching_plate_returns_accept_for_verification():
    res = evaluate_deterministic_decision(
        scores=_base_scores(quality_ok=True),
        ocr_plate="mh-01 ab 1234",
        ocr_confidence=0.96,
        ocr_failed=False,
        gemini_visible=True,
        gemini_plate="MH01AB1234",
        gemini_suspected_edit=False,
        gemini_failed=False,
        expected_plate="MH01AB1234",
    )
    assert res["decision"] == "ACCEPT_FOR_VERIFICATION"
    assert res["plate_match"] is True
    assert res["readers_agree"] is True
