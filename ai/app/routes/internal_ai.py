import base64
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from app.config import get_settings
from app.schemas import (
    AnalyzeDocumentRequest,
    AnalyzePhotoRequest,
    ApiResponse,
    ChatRequest,
    RagSearchRequest,
    SpeakRequest,
    SummarizeClaimRequest,
)
from app.security import verify_internal_api_key
from app.services.gemini_service import generate_chat_reply
from app.services.ocr_service import analyze_document
from app.services.rag_service import search_policy_chunks
from app.services.vision_service import analyze_photo_base64
from app.services.voice_service import synthesize_speech, transcribe_audio
from app.tools import ALLOWED_AI_TOOLS

router = APIRouter(prefix="/internal/ai", dependencies=[Depends(verify_internal_api_key)])


@router.get("/tools", response_model=ApiResponse)
def list_tools():
    return ApiResponse(success=True, data={"tools": ALLOWED_AI_TOOLS})


@router.post("/chat", response_model=ApiResponse)
def chat_endpoint(payload: ChatRequest):
    data = generate_chat_reply(
        message=payload.message,
        language=payload.language,
        claim_context=payload.claimContext,
        history=payload.history,
    )
    return ApiResponse(success=True, data=data)


@router.post("/rag", response_model=ApiResponse)
def rag_search_endpoint(payload: RagSearchRequest):
    chunks = search_policy_chunks(
        query=payload.query,
        top_k=payload.top_k,
        policy_code=payload.policy_code,
    )
    return ApiResponse(
        success=True,
        data={
            "query": payload.query,
            "matches": chunks,
            "count": len(chunks),
            "found": len(chunks) > 0,
        },
    )


@router.post("/analyze-document", response_model=ApiResponse)
def analyze_document_endpoint(payload: AnalyzeDocumentRequest):
    image_bytes = None
    if payload.image_base64:
        try:
            image_bytes = base64.b64decode(payload.image_base64)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid base64 document image.",
            ) from exc

    data = analyze_document(
        doc_type=payload.doc_type,
        raw_text=payload.raw_text,
        image_bytes=image_bytes,
        expected_vehicle_number=payload.expected_vehicle_number,
    )
    return ApiResponse(success=True, data=data)


@router.post("/analyze-photo", response_model=ApiResponse)
def analyze_photo_endpoint(payload: AnalyzePhotoRequest):
    data = analyze_photo_base64(payload.image_base64)
    return ApiResponse(success=True, data=data)


@router.post("/summarize", response_model=ApiResponse)
def summarize_claim_endpoint(payload: SummarizeClaimRequest):
    summary = (
        f"Claim {payload.claim_number} is currently in status {payload.status}. "
        f"Summary: {payload.incident_summary or 'No summary provided.'} "
        f"Uploaded documents: {len(payload.documents)}. "
        "Note: Summary is informational only; final decisions require a human agent."
    )
    return ApiResponse(
        success=True,
        data={
            "claim_number": payload.claim_number,
            "status": payload.status,
            "summary": summary,
            "language": payload.language,
            "requires_human_review": True,
        },
    )


@router.post("/voice/transcribe", response_model=ApiResponse)
async def voice_transcribe_endpoint(
    audio: UploadFile = File(...),
    language: str = Form(default="hi"),
):
    settings = get_settings()
    audio_bytes = await audio.read()
    if len(audio_bytes) > settings.MAX_REQUEST_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio file exceeds maximum allowed size.",
        )
    data = await transcribe_audio(
        audio_bytes=audio_bytes,
        filename=audio.filename or "audio.wav",
        mime_type=audio.content_type or "audio/wav",
        language=language,
    )
    return ApiResponse(success=True, data=data)


@router.post("/voice/speak", response_model=ApiResponse)
async def voice_speak_endpoint(payload: SpeakRequest):
    data = await synthesize_speech(text=payload.text, language=payload.language)
    return ApiResponse(success=True, data=data)
