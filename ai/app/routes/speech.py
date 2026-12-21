from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.security import verify_internal_api_key
from app.services.sarvam_client import sarvam_stt, sarvam_tts

router = APIRouter(prefix="/ai/speech", dependencies=[Depends(verify_internal_api_key)])


class SpeechTtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    language: str = Field(default="hi")
    authority_checked: bool = Field(default=False)


@router.post("/stt")
async def speech_to_text_endpoint(
    audio: UploadFile = File(...),
    language: str = Form(default="hi"),
):
    settings = get_settings()
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty.",
        )
    if len(audio_bytes) > settings.MAX_REQUEST_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio file exceeds maximum allowed size.",
        )
    return await sarvam_stt(
        audio_bytes=audio_bytes,
        filename=audio.filename or "audio.wav",
        mime_type=audio.content_type or "audio/wav",
        language=language,
    )


@router.post("/tts")
async def text_to_speech_endpoint(payload: SpeechTtsRequest):
    # Only speak final authority-gated responses from trusted backend
    if not payload.authority_checked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="TTS requires authority_checked=true from trusted backend.",
        )
    result = await sarvam_tts(text=payload.text, language=payload.language)
    if result.get("stub"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=result.get("message", "Sarvam TTS unavailable in stub mode."),
        )
    return result
