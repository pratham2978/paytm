"""Confidence threshold tuning using labelled validation data (Phase 8).

Selects the threshold that maximizes recall while meeting MIN_PRECISION.
Does NOT automatically deploy to production — requires human approval.
"""

from __future__ import annotations

import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
INPUT_FILE = BASE_DIR / "results" / "threshold_validation.jsonl"
OUTPUT_FILE = BASE_DIR / "thresholds.json"
MIN_PRECISION = 0.95


def load_records() -> list[dict]:
    if not INPUT_FILE.exists():
        raise FileNotFoundError(INPUT_FILE)
    records: list[dict] = []
    with INPUT_FILE.open("r", encoding="utf-8") as file:
        for line_number, line in enumerate(file, start=1):
            if not line.strip():
                continue
            try:
                record = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON on line {line_number}") from exc
            if not isinstance(record.get("score"), (int, float)):
                raise ValueError(f"Invalid score on line {line_number}")
            if not isinstance(record.get("actual_accept"), bool):
                raise ValueError(f"Invalid actual_accept on line {line_number}")
            records.append(record)
    return records


def find_best_threshold(records: list[dict], min_precision: float = MIN_PRECISION) -> dict:
    candidates = sorted({float(r["score"]) for r in records}, reverse=True)
    total_positives = sum(1 for r in records if r["actual_accept"])
    best = None

    for th in candidates:
        tp = sum(1 for r in records if r["score"] >= th and r["actual_accept"])
        fp = sum(1 for r in records if r["score"] >= th and not r["actual_accept"])
        precision = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / total_positives if total_positives else 0.0
        if precision >= min_precision:
            if best is None or recall > best["recall"] or (recall == best["recall"] and th < best["threshold"]):
                best = {
                    "threshold": round(th, 4),
                    "precision": round(precision, 4),
                    "recall": round(recall, 4),
                    "tp": tp,
                    "fp": fp,
                }
    return best or {"threshold": None, "precision": 0.0, "recall": 0.0, "tp": 0, "fp": 0}


def main() -> None:
    records = load_records()
    best = find_best_threshold(records, MIN_PRECISION)
    print("Candidate threshold (NOT approved for production):", json.dumps(best))
    # Keep accept_threshold null in thresholds.json until human approval on real data.
    config = {
        "photo_verification": {
            "minimum_precision_target": MIN_PRECISION,
            "accept_threshold": None,
            "experimental_candidate_threshold": best["threshold"],
            "experimental_precision": best["precision"],
            "experimental_recall": best["recall"],
            "fallback_decision": "HUMAN_REVIEW",
            "requires_human_approval_before_production": True,
        }
    }
    OUTPUT_FILE.write_text(json.dumps(config, indent=2), encoding="utf-8")
    print(f"Updated {OUTPUT_FILE} (production accept_threshold remains null pending human review).")


if __name__ == "__main__":
    main()
