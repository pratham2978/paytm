"""Controlled read-only tool declarations exposed to Gemini.

None of these tools may approve, reject, close, or mutate claim records.
"""

ALLOWED_AI_TOOLS = [
    {
        "name": "get_claim_status",
        "description": "Retrieve the live claim status and metadata from the Node.js API.",
        "read_only": True,
        "parameters": {"claim_number": "string"},
    },
    {
        "name": "get_missing_documents",
        "description": "List required documents that have not yet been uploaded for a claim.",
        "read_only": True,
        "parameters": {"claim_number": "string"},
    },
    {
        "name": "search_policy",
        "description": "Search active insurance policy clauses using pgvector cosine similarity.",
        "read_only": True,
        "parameters": {"query": "string", "top_k": "integer"},
    },
    {
        "name": "extract_document",
        "description": "Extract structured fields from an uploaded document using OCR.",
        "read_only": True,
        "parameters": {"document_id": "string", "doc_type": "string"},
    },
    {
        "name": "analyze_accident_photo",
        "description": "Evaluate photo blur, brightness, resolution, visible plate, and possible damage.",
        "read_only": True,
        "parameters": {"document_id": "string"},
    },
    {
        "name": "summarize_claim",
        "description": "Generate a neutral summary of claim facts and conversation history.",
        "read_only": True,
        "parameters": {"claim_number": "string"},
    },
    {
        "name": "request_document_upload",
        "description": "Suggest which document the customer should upload next (suggestion only).",
        "read_only": True,
        "parameters": {"doc_type": "string", "reason": "string"},
    },
]

DISALLOWED_DECISION_PATTERNS = (
    "claim is approved",
    "your claim has been approved",
    "claim is rejected",
    "payout of rs",
    "guaranteed payout",
    "you will definitely receive",
    "we have settled your claim",
)


def contains_unsafe_decision(text: str) -> bool:
    lowered = (text or "").lower()
    return any(pattern in lowered for pattern in DISALLOWED_DECISION_PATTERNS)
