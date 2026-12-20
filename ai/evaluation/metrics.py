"""Evaluation metrics for classification, RAG retrieval, citations, and voice WER."""

from __future__ import annotations

from typing import Iterable


def classification_metrics(
    expected: Iterable[str],
    predicted: Iterable[str],
) -> dict:
    expected_list = list(expected)
    predicted_list = list(predicted)
    if len(expected_list) != len(predicted_list):
        raise ValueError("Expected and predicted lengths must match.")
    if not expected_list:
        raise ValueError("Evaluation dataset cannot be empty.")

    labels = sorted(set(expected_list) | set(predicted_list))
    correct = sum(a == p for a, p in zip(expected_list, predicted_list))
    per_class: dict[str, dict] = {}

    for label in labels:
        tp = sum(a == label and p == label for a, p in zip(expected_list, predicted_list))
        fp = sum(a != label and p == label for a, p in zip(expected_list, predicted_list))
        fn = sum(a == label and p != label for a, p in zip(expected_list, predicted_list))
        precision = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
        per_class[label] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": sum(a == label for a in expected_list),
        }

    macro_f1 = sum(item["f1"] for item in per_class.values()) / len(per_class)
    accuracy = correct / len(expected_list)

    return {
        "total": len(expected_list),
        "correct": correct,
        "accuracy": round(accuracy, 4),
        "macro_f1": round(macro_f1, 4),
        "per_class": per_class,
    }


def retrieval_metrics(
    expected_chunk_ids: Iterable[str],
    retrieved_chunk_ids: Iterable[str],
) -> dict:
    expected_set = set(expected_chunk_ids)
    retrieved_list = list(retrieved_chunk_ids)
    if not expected_set:
        return {"recall_at_k": 0.0, "reciprocal_rank": 0.0}

    hits = sum(1 for cid in expected_set if cid in retrieved_list)
    recall_at_k = hits / len(expected_set)

    rr = 0.0
    for rank, cid in enumerate(retrieved_list, start=1):
        if cid in expected_set:
            rr = 1.0 / rank
            break

    return {
        "recall_at_k": round(recall_at_k, 4),
        "reciprocal_rank": round(rr, 4),
    }


def citation_metrics(
    retrieved_chunk_ids: Iterable[str],
    cited_source_ids: Iterable[str],
) -> dict:
    retrieved_set = set(retrieved_chunk_ids)
    cited_list = list(cited_source_ids)
    if not cited_list:
        return {"total_cited": 0, "valid_cited": 0, "validity_rate": 1.0}

    valid = sum(1 for cid in cited_list if cid in retrieved_set)
    return {
        "total_cited": len(cited_list),
        "valid_cited": valid,
        "validity_rate": round(valid / len(cited_list), 4),
    }


def word_error_rate(reference: str, hypothesis: str) -> float:
    """Compute Levenshtein Word Error Rate (WER) on whitespace-tokenized words."""
    ref_words = (reference or "").strip().split()
    hyp_words = (hypothesis or "").strip().split()
    if not ref_words:
        return 0.0 if not hyp_words else 1.0

    rows = len(ref_words) + 1
    cols = len(hyp_words) + 1
    dp = [[0] * cols for _ in range(rows)]
    for i in range(rows):
        dp[i][0] = i
    for j in range(cols):
        dp[0][j] = j

    for i in range(1, rows):
        for j in range(1, cols):
            cost = 0 if ref_words[i - 1] == hyp_words[j - 1] else 1
            dp[i][j] = min(
                dp[i - 1][j] + 1,      # deletion
                dp[i][j - 1] + 1,      # insertion
                dp[i - 1][j - 1] + cost,  # substitution
            )

    return round(dp[rows - 1][cols - 1] / len(ref_words), 4)
