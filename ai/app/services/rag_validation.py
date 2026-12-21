"""RAG chunk and citation-ID validation (Phase 10 — Part 6).

Note: Citation-ID validation checks membership in the retrieved set; it does
NOT prove semantic entailment.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class RetrievedChunk:
    chunk_id: str
    text: str
    similarity: float
    document_name: str | None = None


@dataclass
class ValidatedAnswer:
    answer: str
    citations: list[str]
    confidence: float
    insufficient_evidence: bool
    errors: list[str]


def validate_retrieved_chunks(
    chunks: list[RetrievedChunk],
    minimum_similarity: float = 0.50,
    top_k: int = 4,
) -> list[RetrievedChunk]:
    valid: list[RetrievedChunk] = []
    for chunk in chunks:
        if not chunk.chunk_id or not (chunk.text or "").strip():
            continue
        if not (0.0 <= chunk.similarity <= 1.0):
            continue
        if chunk.similarity < minimum_similarity:
            continue
        valid.append(chunk)
    valid.sort(key=lambda c: c.similarity, reverse=True)
    return valid[:top_k]


def validate_policy_answer(
    answer: str,
    citations: list[str],
    retrieved_chunks: list[RetrievedChunk],
    confidence: float = 0.0,
) -> ValidatedAnswer:
    errors: list[str] = []
    allowed_ids = {c.chunk_id for c in retrieved_chunks if c.chunk_id}

    if not retrieved_chunks:
        return ValidatedAnswer(
            answer="I could not find sufficient supporting policy evidence to confirm that answer.",
            citations=[],
            confidence=0.0,
            insufficient_evidence=True,
            errors=["No retrieved chunks available."],
        )

    valid_citations: list[str] = []
    for cid in citations or []:
        if cid in allowed_ids:
            if cid not in valid_citations:
                valid_citations.append(cid)
        else:
            errors.append(f"Citation '{cid}' was not present in retrieved chunks.")

    insufficient = len(valid_citations) == 0
    safe_answer = (answer or "").strip()
    if insufficient:
        errors.append("Answer lacks valid citations to retrieved policy chunks.")
        safe_answer = (
            "I cannot confirm this from the retrieved policy clauses without valid supporting citations. "
            "Please contact a human claims agent."
        )

    return ValidatedAnswer(
        answer=safe_answer,
        citations=valid_citations,
        confidence=round(max(0.0, min(1.0, float(confidence))) if not insufficient else 0.0, 4),
        insufficient_evidence=insufficient,
        errors=errors,
    )
