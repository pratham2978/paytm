"""Path-safe 40-photo Vision Trust Engine evaluation loader and reporter.

Resolves all paths relative to the repository root (not terminal CWD).
Explicitly reports `REAL DATASET EVALUATION: BLOCKED` if real labelled images
are missing from ai/datasets/vision_eval/.
"""

from __future__ import annotations

import base64
import csv
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

AI_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = AI_ROOT.parent
DATASET_DIR = AI_ROOT / "datasets" / "vision_eval"
MANIFEST_PATH = DATASET_DIR / "manifest.csv"
REPORT_PATH = PROJECT_ROOT / "eval" / "results" / "vision_eval_report.json"

sys.path.insert(0, str(AI_ROOT))

from app.services.vision_trust_engine import verify_vehicle_photo

DECISIONS = ("ACCEPT_FOR_VERIFICATION", "RETAKE", "HUMAN_REVIEW")


def load_manifest(manifest_path: Path = MANIFEST_PATH) -> list[dict[str, str]]:
    if not manifest_path.exists():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")
    with manifest_path.open("r", encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def compute_prf(confusion: dict[str, dict[str, int]], label: str) -> dict[str, float]:
    tp = confusion[label][label]
    fp = sum(confusion[actual][label] for actual in DECISIONS if actual != label)
    fn = sum(confusion[label][pred] for pred in DECISIONS if pred != label)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }


def main() -> None:
    rows = load_manifest()
    available = []
    missing = []

    for row in rows:
        img_path = DATASET_DIR / row["filename"]
        if img_path.exists() and img_path.is_file():
            available.append((row, img_path))
        else:
            missing.append(row["filename"])

    real_available = [(r, p) for r, p in available if r.get("source_type") == "real"]
    if not real_available:
        report = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "REAL DATASET EVALUATION: BLOCKED",
            "reason": "No real labelled image files found in ai/datasets/vision_eval/.",
            "manifest_entries": len(rows),
            "images_found": len(available),
            "real_images_found": 0,
            "missing_count": len(missing),
            "sample_missing": missing[:8],
            "metrics": None,
        }
        REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
        REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print("REAL DATASET EVALUATION: BLOCKED")
        print(json.dumps(report, indent=2))
        return

    confusion: dict[str, dict[str, int]] = {d: {p: 0 for p in DECISIONS} for d in DECISIONS}
    category_stats: dict[str, Counter] = defaultdict(Counter)
    incorrect_acceptances: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []
    processed = 0
    correct = 0

    for row, img_path in real_available:
        try:
            raw = img_path.read_bytes()
            mime = "image/png" if img_path.suffix.lower() == ".png" else "image/jpeg"
            res = verify_vehicle_photo(
                image_base64=base64.b64encode(raw).decode("ascii"),
                expected_vehicle_number=row["expected_vehicle_number"],
                mime_type=mime,
            )
            processed += 1
            actual = row["expected_decision"]
            predicted = res["decision"]
            confusion[actual][predicted] += 1
            category_stats[row["category"]]["total"] += 1
            if predicted == actual:
                correct += 1
                category_stats[row["category"]]["correct"] += 1
            elif predicted == "ACCEPT_FOR_VERIFICATION":
                incorrect_acceptances.append(
                    {
                        "filename": row["filename"],
                        "expected": actual,
                        "predicted": predicted,
                        "reason": res.get("reason", ""),
                    }
                )
        except Exception as exc:
            errors.append({"filename": row["filename"], "error": str(exc)})

    report = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "EVALUATED",
        "manifest_entries": len(rows),
        "images_loaded": len(real_available),
        "images_processed": processed,
        "successful_predictions": correct,
        "failed_predictions": processed - correct,
        "category_results": {k: dict(v) for k, v in category_stats.items()},
        "confusion_matrix": confusion,
        "per_class_metrics": {label: compute_prf(confusion, label) for label in DECISIONS},
        "incorrect_acceptances": incorrect_acceptances,
        "processing_errors": errors,
    }

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
