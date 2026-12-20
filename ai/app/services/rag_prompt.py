"""Policy RAG prompt builder for Groq structured answers (Phase 10 — Part 6)."""

from __future__ import annotations

import json


def build_policy_prompt(
    question: str,
    retrieved_chunks: list[dict],
) -> list[dict[str, str]]:
    context = [
        {"chunk_id": chunk["chunk_id"], "text": chunk["text"]}
        for chunk in retrieved_chunks
    ]
    system_prompt = (
        "You are a policy-document assistant for an insurance claims system.\n"
        "Rules:\n"
        "1. Answer only from the supplied policy evidence.\n"
        "2. Never invent coverage, exclusions, clauses or conditions.\n"
        "3. Every factual policy claim must be supported by a supplied chunk.\n"
        "4. Return citation IDs that exactly match supplied chunk IDs.\n"
        "5. If evidence is insufficient, set insufficient_evidence to true.\n"
        "6. Never approve or reject an insurance claim.\n"
        "7. Never change claim state.\n"
        'Return a JSON object with: {"answer": "string", "citations": ["chunk_id"], '
        '"confidence": 0.0, "insufficient_evidence": false}'
    )
    user_prompt = json.dumps({"question": question, "evidence": context}, ensure_ascii=False)
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
