"""Saathi Kamai payout screenshot OCR, perceptual hashing, and quantile forecasting."""

from __future__ import annotations

import io
import re
from typing import Any

from PIL import Image

try:
    import imagehash
except Exception:  # pragma: no cover - optional dependency fallback
    imagehash = None

try:
    import pytesseract
except Exception:  # pragma: no cover - optional dependency fallback
    pytesseract = None


def compute_perceptual_hash(image_bytes: bytes) -> str | None:
    """Compute a 64-bit perceptual hash (phash or average-hash fallback)."""
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        if imagehash is not None:
            return str(imagehash.phash(img))
        gray = img.convert("L").resize((8, 8))
        pixels = list(gray.getdata())
        avg = sum(pixels) / len(pixels)
        bits = "".join("1" if p >= avg else "0" for p in pixels)
        return f"{int(bits, 2):016x}"
    except Exception:
        return None


def hamming_distance_hex(hash_a: str | None, hash_b: str | None) -> int | None:
    if not hash_a or not hash_b:
        return None
    try:
        if imagehash is not None:
            return int(imagehash.hex_to_hash(hash_a) - imagehash.hex_to_hash(hash_b))
        return bin(int(hash_a, 16) ^ int(hash_b, 16)).count("1")
    except Exception:
        return None


def _detect_platform(raw_text: str, hint: str | None = None) -> str:
    lower = raw_text.lower()
    for name in ("swiggy", "zomato", "blinkit", "zepto", "uber", "ola", "rapido", "porter"):
        if name in lower:
            return name
    return (hint or "unknown").lower()


def _extract_date(raw_text: str) -> str | None:
    iso = re.search(r"\b(20\d{2}[-/]\d{2}[-/]\d{2})\b", raw_text)
    if iso:
        return iso.group(1).replace("/", "-")
    dmy = re.search(r"\b(\d{2})[-/](\d{2})[-/](20\d{2})\b", raw_text)
    if dmy:
        return f"{dmy.group(3)}-{dmy.group(2)}-{dmy.group(1)}"
    return None


def extract_payout_from_bytes(image_bytes: bytes, platform_hint: str | None = None) -> dict[str, Any]:
    """Extract structured payout fields from a screenshot; never certifies authenticity."""
    phash = compute_perceptual_hash(image_bytes)
    raw_text = ""
    ocr_available = pytesseract is not None

    if ocr_available:
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            raw_text = pytesseract.image_to_string(img) or ""
        except Exception:
            raw_text = ""

    amount_matches = re.findall(
        r"(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)",
        raw_text,
        re.IGNORECASE,
    )
    amounts = [float(val.replace(",", "")) for val in amount_matches]
    platform = _detect_platform(raw_text, platform_hint)
    payout_date = _extract_date(raw_text)

    net_amount = amounts[-1] if amounts else None
    gross_amount = max(amounts) if len(amounts) >= 2 else net_amount
    deductions = round(max(0.0, gross_amount - net_amount), 2) if (gross_amount is not None and net_amount is not None) else 0.0

    confidence = 0.0
    if raw_text.strip():
        confidence += 0.35
    if platform != "unknown":
        confidence += 0.25
    if net_amount is not None:
        confidence += 0.25
    if payout_date is not None:
        confidence += 0.15

    return {
        "platform": platform,
        "payout_date": payout_date,
        "gross_amount": gross_amount,
        "deductions": deductions,
        "net_amount": net_amount,
        "currency": "INR",
        "amount_candidates": amounts,
        "extraction_confidence": round(min(1.0, confidence), 3),
        "perceptual_hash": phash,
        "raw_text": raw_text[:2000],
        "requires_human_review": net_amount is None or confidence < 0.7,
    }


def forecast_weekly_income(weekly_totals: list[float]) -> dict[str, Any]:
    """Produce P10/P50/P90 quantile forecast; clearly marked experimental."""
    clean = sorted(max(0.0, float(v)) for v in weekly_totals if v is not None)
    if not clean:
        return {
            "p10": 0.0,
            "p50": 0.0,
            "p90": 0.0,
            "model_version": "insufficient-history-v1",
            "is_experimental": True,
        }

    if len(clean) >= 5:
        try:
            import numpy as np
            from sklearn.ensemble import GradientBoostingRegressor

            X = np.arange(len(clean)).reshape(-1, 1)
            y = np.array(clean, dtype=float)
            next_x = np.array([[len(clean)]], dtype=float)

            preds = {}
            for q, label in ((0.10, "p10"), (0.50, "p50"), (0.90, "p90")):
                model = GradientBoostingRegressor(
                    loss="quantile",
                    alpha=q,
                    n_estimators=60,
                    max_depth=2,
                    learning_rate=0.05,
                    random_state=42,
                )
                model.fit(X, y)
                preds[label] = max(0.0, float(model.predict(next_x)[0]))

            p10, p50, p90 = sorted((round(preds["p10"], 2), round(preds["p50"], 2), round(preds["p90"], 2)))
            return {
                "p10": p10,
                "p50": p50,
                "p90": p90,
                "model_version": "gbr-quantile-v1",
                "is_experimental": True,
            }
        except Exception:
            pass

    n = len(clean)
    p10 = clean[max(0, int(0.10 * (n - 1)))]
    p50 = clean[int(0.50 * (n - 1))]
    p90 = clean[min(n - 1, int(0.90 * (n - 1)))]
    return {
        "p10": round(p10, 2),
        "p50": round(p50, 2),
        "p90": round(p90, 2),
        "model_version": "empirical-quantile-baseline-v1",
        "is_experimental": True,
    }
