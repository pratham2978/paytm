import numpy as np
import pytest

from app.services.agent_limits import AgentIterationGuard, AgentIterationLimitError
from app.services.agent_tool_guard import validate_tool_call
from app.services.ai_fallbacks import safe_ai_response
from app.services.ai_pipeline import execute_ai_operation
from app.services.groq_client import GroqInvalidResponseError, GroqServiceError
from app.services.photo_quality import assess_photo_quality
from app.services.plate_detector import detect_plate_candidates
from app.services.rag_prompt import build_policy_prompt
from app.services.rag_validation import (
    RetrievedChunk,
    validate_policy_answer,
    validate_retrieved_chunks,
)
from app.services.vision_decision import decide_photo


def test_plate_detector_handles_valid_image():
    image = np.zeros((600, 800, 3), dtype=np.uint8)
    result = detect_plate_candidates(image)
    assert isinstance(result, list)


def test_photo_quality_detects_blank_dark_image():
    image = np.zeros((400, 600, 3), dtype=np.uint8)
    result = assess_photo_quality(image)
    assert result.is_too_dark is True
    assert result.is_low_resolution is True
    assert result.quality == "POOR"


def test_poor_photo_requests_retake():
    image = np.zeros((400, 600, 3), dtype=np.uint8)
    quality = assess_photo_quality(image)
    decision = decide_photo(quality, None, 0.0, "NOT_FOUND", "MH12AB1234")
    assert decision.decision == "RETAKE"


def test_mismatch_routes_to_human_review():
    image = np.full((720, 1280, 3), 128, dtype=np.uint8)
    # Add texture so Laplacian variance isn't 0
    rng = np.random.default_rng(42)
    image = rng.integers(80, 180, size=(720, 1280, 3), dtype=np.uint8)
    quality = assess_photo_quality(image)
    assert quality.quality == "GOOD"
    decision = decide_photo(quality, "DL01XY9999", 0.95, "OK", "MH12AB1234")
    assert decision.decision == "HUMAN_REVIEW"
    assert decision.requires_human_review is True


def test_rag_validation_filters_low_similarity_and_bad_citations():
    chunks = [
        RetrievedChunk("c1", "Covers accidental damage.", 0.85),
        RetrievedChunk("c2", "Irrelevant noise.", 0.20),
    ]
    filtered = validate_retrieved_chunks(chunks, minimum_similarity=0.50, top_k=4)
    assert [c.chunk_id for c in filtered] == ["c1"]

    bad_cite = validate_policy_answer("Covered.", ["fake-id"], filtered, confidence=0.9)
    assert bad_cite.insufficient_evidence is True
    assert bad_cite.citations == []

    good_cite = validate_policy_answer("Covered per clause c1.", ["c1"], filtered, confidence=0.9)
    assert good_cite.insufficient_evidence is False
    assert good_cite.citations == ["c1"]


def test_rag_prompt_contains_evidence_and_rules():
    messages = build_policy_prompt("Is bumper covered?", [{"chunk_id": "c1", "text": "Accidental damage covered."}])
    assert len(messages) == 2
    assert "c1" in messages[1]["content"]


def test_agent_tool_guard_blocks_unknown_and_cross_claim():
    assert validate_tool_call("approve_claim", {"claim_id": "1"}).allowed is False
    assert validate_tool_call("get_claim_status", {}, "claim-1").allowed is False
    assert validate_tool_call("get_claim_status", {"claim_id": "claim-2"}, "claim-1").allowed is False
    assert validate_tool_call("get_claim_status", {"claim_id": "claim-1"}, "claim-1").allowed is True


def test_agent_iteration_guard_enforces_limit():
    guard = AgentIterationGuard(max_iterations=2)
    guard.consume()
    guard.consume()
    with pytest.raises(AgentIterationLimitError):
        guard.consume()


def test_safe_fallbacks_do_not_leak_secrets():
    out = safe_ai_response(GroqServiceError("secret-token-xyz"))
    assert out["status"] == "AI_TEMPORARILY_UNAVAILABLE"
    assert "secret-token-xyz" not in str(out)

    bad = safe_ai_response(GroqInvalidResponseError("raw json leak"))
    assert bad["status"] == "INVALID_AI_RESPONSE"
    assert "raw json leak" not in str(bad)


def test_execute_ai_operation_wraps_success_and_failure():
    ok = execute_ai_operation(lambda x: x * 2, 21)
    assert ok == {"success": True, "data": 42, "error": None}

    def boom():
        raise GroqServiceError("down")

    fail = execute_ai_operation(boom)
    assert fail["success"] is False
    assert fail["requires_human_review"] is True
