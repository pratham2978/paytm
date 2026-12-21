"""Generate a readable Markdown summary from evaluation_report.json (Phase 8)."""

from __future__ import annotations

import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
REPORT_FILE = BASE_DIR / "results" / "evaluation_report.json"
OUTPUT_FILE = BASE_DIR / "results" / "evaluation_summary.md"


def main() -> None:
    if not REPORT_FILE.exists():
        raise FileNotFoundError("Run evaluate.py before generating the summary.")

    report = json.loads(REPORT_FILE.read_text(encoding="utf-8"))
    experiments = report["experiments"]
    classification = experiments["classification"]
    tools = experiments["tool_selection"]
    rag = experiments["rag"]
    voice = experiments["voice"]

    lines = [
        "# Paytm Saathi Claims — Evaluation Report",
        "",
        f"Generated: `{report['generated_at']}`",
        "",
        f"> **Note:** {report.get('warning', '')}",
        "",
        "## 1. Classification (Document & Photo Verification)",
        "",
        f"- Total cases: {classification['total']}",
        f"- Accuracy: {classification['accuracy']}",
        f"- Macro F1: {classification['macro_f1']}",
        "",
        "## 2. Tool Selection",
        "",
        f"- Total cases: {tools['total']}",
        f"- Accuracy: {tools['accuracy']}",
        f"- Macro F1: {tools['macro_f1']}",
        "",
        "## 3. Policy RAG Retrieval & Citations",
        "",
        f"- Total cases: {rag['total']}",
        f"- Mean Recall@K: {rag['mean_recall_at_k']}",
        f"- MRR: {rag['mrr']}",
        f"- Mean Citation Validity: {rag['mean_citation_validity']}",
        "",
        "## 4. Voice Transcription (WER)",
        "",
        f"- Total cases: {voice['total']}",
        f"- Mean WER: {voice['mean_wer']}",
        "",
    ]

    OUTPUT_FILE.write_text("\n".join(lines), encoding="utf-8")
    print(f"Saved summary to {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
