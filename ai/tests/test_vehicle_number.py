import pytest

from app.services.vehicle_number import (
    build_result,
    extract_registration_candidates,
    normalize_candidate,
    validate_registration,
)


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("MH12AB1234", "MH12AB1234"),
        ("MH 12 AB 1234", "MH12AB1234"),
        ("MH-12-AB-1234", "MH12AB1234"),
        ("22BH1234AA", "22BH1234AA"),
        ("228H1234AA", "22BH1234AA"),
        ("MH1AB1234", "MH1AB1234"),
        ("DL8CAB1234", "DL8CAB1234"),
    ],
)
def test_normalize_registration(raw, expected):
    assert normalize_candidate(raw) == expected


@pytest.mark.parametrize(
    "number, expected_type",
    [
        ("MH12AB1234", "STANDARD"),
        ("DL8CAB1234", "STANDARD"),
        ("22BH1234AA", "BH"),
    ],
)
def test_valid_registration_formats(number, expected_type):
    valid, format_type = validate_registration(number)
    assert valid is True
    assert format_type == expected_type


def test_invalid_registration_rejected():
    valid, format_type = validate_registration("INVALID")
    assert valid is False
    assert format_type is None


def test_extract_candidates_finds_plate_in_noisy_text():
    candidates = extract_registration_candidates("IND MH 12 AB 1234 PLATE")
    assert "MH12AB1234" in candidates


def test_build_result_adjusts_confidence():
    good = build_result("MH12AB1234", 0.85, "MH 12 AB 1234")
    assert good.is_valid_format is True
    assert good.confidence == 0.95

    bad = build_result("BAD", 0.80, "BAD")
    assert bad.is_valid_format is False
    assert bad.registration_number is None
    assert bad.confidence == 0.40
