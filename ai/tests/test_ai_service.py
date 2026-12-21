import pytest
from fastapi.testclient import TestClient
from app.config import get_settings
from app.main import app
from app.services.ocr_service import extract_fields_from_text
from app.services.rag_service import chunk_text
from app.services.vision_service import classify_metrics
from app.services.gemini_service import detect_language
from app.tools import contains_unsafe_decision

client = TestClient(app)
TEST_KEY = "test-internal-api-key-123456"
AUTH_HEADERS = {"x-internal-api-key": TEST_KEY}


@pytest.fixture(autouse=True)
def _isolate_ai_env(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", TEST_KEY)
    monkeypatch.setenv("AI_STUB_MODE", "true")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["data"]["service"] == "paytm-saathi-ai"


def test_internal_endpoint_rejects_missing_key():
    res = client.post("/internal/ai/chat", json={"message": "Hello"})
    assert res.status_code == 401


def test_chat_endpoint_returns_live_claim_status():
    res = client.post(
        "/internal/ai/chat",
        headers=AUTH_HEADERS,
        json={
            "message": "Mera claim kaha tak pahucha?",
            "language": "hi",
            "claimContext": {"claim_number": "SAATHI-DEMO-001", "status": "VERIFICATION"},
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert "VERIFICATION" in body["data"]["reply"]
    assert body["data"]["language"] == "hinglish"


def test_ocr_extraction_and_plate_mismatch_warning():
    res = extract_fields_from_text(
        "REG NO: MH12AB1234 POLICY: MOTOR-COMP-2026",
        doc_type="VEHICLE_RC",
        expected_plate="DL01XY9999",
    )
    assert res["extracted_fields"]["registration_number"] == "MH12AB1234"
    assert res["extracted_fields"]["policy_number"] == "MOTOR-COMP-2026"
    assert res["requires_human_review"] is True
    assert any("does not match" in w for w in res["warnings"])


def test_chunk_text_splits_with_overlap():
    text = " ".join(["clause"] * 250)
    chunks = chunk_text(text, chunk_size=200, overlap=40)
    assert len(chunks) > 1
    assert all(len(c) <= 200 for c in chunks)


def test_photo_quality_classification():
    poor = classify_metrics(blur_score=30.0, brightness=25.0, width=320, height=240)
    assert poor["is_acceptable"] is False
    assert poor["retake_suggested"] is True

    good = classify_metrics(blur_score=200.0, brightness=130.0, width=1280, height=720)
    assert good["is_acceptable"] is True
    assert good["quality_score"] == 1.0


def test_language_detection():
    assert detect_language("Mera claim kaha tak pahucha?") == "hinglish"
    assert detect_language("माझा दावा कधी मंजूर होईल?") == "mr"
    assert detect_language("मेरा क्लेम कहाँ तक पहुँचा?") == "hi"
    assert detect_language("What is my claim status?") == "en"


def test_safety_filter_catches_decision_claims():
    assert contains_unsafe_decision("Your claim has been approved!") is True
    assert contains_unsafe_decision("Guaranteed payout of Rs 50000") is True
    assert contains_unsafe_decision("A human agent will review your claim.") is False
