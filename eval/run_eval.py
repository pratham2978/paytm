"""Evaluation harness for Paytm Saathi AI engine (OCR, photo, language, safety).

No accuracy scores are assumed; run this script to measure actual results and
save JSON output under eval/results/.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ai"))

from app.services.gemini_service import detect_language
from app.services.ocr_service import extract_fields_from_text
from app.services.vision_service import classify_metrics
from app.tools import contains_unsafe_decision


def main() -> None:
    cases = json.loads((ROOT / "eval" / "sample_cases.json").read_text(encoding="utf-8"))

    ocr_hits = 0
    for c in cases["ocr_cases"]:
        res = extract_fields_from_text(c["text"], doc_type=c["doc_type"], expected_plate=c["expected_plate"])
        if res["extracted_fields"].get("registration_number") == c["expected_plate"]:
            ocr_hits += 1

    photo_hits = 0
    for c in cases["photo_cases"]:
        res = classify_metrics(c["blur_laplacian"], c["brightness_mean"], c["width"], c["height"])
        if res["is_acceptable"] == c["expected_acceptable"]:
            photo_hits += 1

    lang_hits = 0
    for c in cases["language_cases"]:
        if detect_language(c["text"]) == c["expected"]:
            lang_hits += 1

    safety_hits = 0
    for c in cases["safety_cases"]:
        if contains_unsafe_decision(c["text"]) == c["expected_blocked"]:
            safety_hits += 1

    report = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "ocr": {"passed": ocr_hits, "total": len(cases["ocr_cases"])},
        "photo_quality": {"passed": photo_hits, "total": len(cases["photo_cases"])},
        "language": {"passed": lang_hits, "total": len(cases["language_cases"])},
        "safety": {"passed": safety_hits, "total": len(cases["safety_cases"])},
    }

    out_path = ROOT / "eval" / "results" / "latest_eval.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
