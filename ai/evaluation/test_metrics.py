import pytest

from evaluation.metrics import (
    citation_metrics,
    classification_metrics,
    retrieval_metrics,
    word_error_rate,
)


def test_classification_accuracy():
    result = classification_metrics(["A", "B", "A"], ["A", "B", "B"])
    assert result["accuracy"] == pytest.approx(2 / 3, abs=0.001)
    assert result["total"] == 3
    assert result["correct"] == 2


def test_classification_rejects_different_lengths():
    with pytest.raises(ValueError):
        classification_metrics(["A"], ["A", "B"])


def test_classification_rejects_empty():
    with pytest.raises(ValueError):
        classification_metrics([], [])


def test_retrieval_finds_relevant_chunks():
    result = retrieval_metrics(["chunk-1", "chunk-2"], ["chunk-1", "chunk-3"])
    assert result["recall_at_k"] == 0.5
    assert result["reciprocal_rank"] == 1.0


def test_retrieval_returns_zero_when_no_match():
    result = retrieval_metrics(["chunk-1"], ["chunk-2", "chunk-3"])
    assert result["recall_at_k"] == 0.0
    assert result["reciprocal_rank"] == 0.0


def test_citation_validity():
    valid = citation_metrics(["c1", "c2"], ["c1"])
    assert valid["validity_rate"] == 1.0

    mixed = citation_metrics(["c1"], ["c1", "c999"])
    assert mixed["validity_rate"] == 0.5


def test_word_error_rate():
    assert word_error_rate("आपका क्लेम अभी समीक्षा में है", "आपका क्लेम अभी समीक्षा में है") == 0.0
    assert word_error_rate("one two three four", "one two X four") == 0.25
