"""Main evaluation runner for Paytm Saathi Claims (Phase 8).

Reads labelled datasets and prediction JSONL files, computes metrics,
and writes ai/evaluation/results/evaluation_report.json.
Note: fixture prediction files are for validating the harness only,
not production model accuracy.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR / "datasets"
RESULT_DIR = BASE_DIR / "results"

if str(BASE_DIR.parent) not in sys.path:
    sys.path.insert(0, str(BASE_DIR.parent))

from evaluation.metrics import (
    citation_metrics,
    classification_metrics,
    retrieval_metrics,
    word_error_rate,
)


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")
    records: list[dict] = []
    with path.open("r", encoding="utf-8") as file:
        for line_number, line in enumerate(file, start=1):
            if not line.strip():
                continue
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON at {path}:{line_number}") from exc
    return records


def align_by_case(gold: list[dict], preds: list[dict]) -> list[tuple[dict, dict]]:
    pred_map = {row["case_id"]: row for row in preds}
    pairs: list[tuple[dict, dict]] = []
    for row in gold:
        cid = row["case_id"]
        if cid not in pred_map:
            raise ValueError(f"Missing prediction for case_id={cid}")
        pairs.append((row, pred_map[cid]))
    return pairs


def main() -> None:
    cls_pairs = align_by_case(
        read_jsonl(DATASET_DIR / "classification.jsonl"),
        read_jsonl(RESULT_DIR / "classification_predictions.jsonl"),
    )
    cls_result = classification_metrics(
        [g["expected"] for g, _ in cls_pairs],
        [p["predicted"] for _, p in cls_pairs],
    )

    tool_pairs = align_by_case(
        read_jsonl(DATASET_DIR / "tools.jsonl"),
        read_jsonl(RESULT_DIR / "tool_predictions.jsonl"),
    )
    tool_result = classification_metrics(
        [g["expected_tool"] for g, _ in tool_pairs],
        [p["predicted_tool"] for _, p in tool_pairs],
    )

    rag_pairs = align_by_case(
        read_jsonl(DATASET_DIR / "rag.jsonl"),
        read_jsonl(RESULT_DIR / "rag_predictions.jsonl"),
    )
    recalls, rrs, cite_rates = [], [], []
    for g, p in rag_pairs:
        rm = retrieval_metrics(g["expected_chunk_ids"], p["retrieved_chunk_ids"])
        cm = citation_metrics(p["retrieved_chunk_ids"], p.get("cited_source_ids", []))
        recalls.append(rm["recall_at_k"])
        rrs.append(rm["reciprocal_rank"])
        cite_rates.append(cm["validity_rate"])
    rag_result = {
        "total": len(rag_pairs),
        "mean_recall_at_k": round(sum(recalls) / len(recalls), 4),
        "mrr": round(sum(rrs) / len(rrs), 4),
        "mean_citation_validity": round(sum(cite_rates) / len(cite_rates), 4),
    }

    voice_pairs = align_by_case(
        read_jsonl(DATASET_DIR / "voice.jsonl"),
        read_jsonl(RESULT_DIR / "voice_predictions.jsonl"),
    )
    wers = [word_error_rate(g["reference"], p["transcription"]) for g, p in voice_pairs]
    voice_result = {
        "total": len(voice_pairs),
        "mean_wer": round(sum(wers) / len(wers), 4),
    }

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "warning": "If run against sample fixture predictions, metrics validate the harness only — not live AI accuracy.",
        "experiments": {
            "classification": cls_result,
            "tool_selection": tool_result,
            "rag": rag_result,
            "voice": voice_result,
        },
    }

    RESULT_DIR.mkdir(parents=True, exist_ok=True)
    out_file = RESULT_DIR / "evaluation_report.json"
    out_file.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved evaluation report to {out_file}")


if __name__ == "__main__":
    main()
