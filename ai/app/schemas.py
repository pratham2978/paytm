from typing import Any, Literal
from pydantic import BaseModel, Field

SupportedLanguage = Literal["en", "hi", "mr", "hinglish"]


class ApiError(BaseModel):
    code: str
    message: str


class ApiResponse(BaseModel):
    success: bool
    data: dict[str, Any] | None = None
    error: ApiError | None = None


class ChatMessageItem(BaseModel):
    sender: str
    message_text: str


class ClaimContext(BaseModel):
    claim_number: str | None = None
    status: str | None = None
    vehicle_number: str | None = None
    policy_number: str | None = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    language: str = Field(default="en")
    claimContext: ClaimContext | None = None
    history: list[ChatMessageItem] = Field(default_factory=list)


class RagSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=20)
    policy_code: str | None = None


class AnalyzeDocumentRequest(BaseModel):
    document_id: str | None = None
    doc_type: str = Field(default="other")
    storage_path: str | None = None
    expected_vehicle_number: str | None = None
    raw_text: str | None = None
    image_base64: str | None = None


class AnalyzePhotoRequest(BaseModel):
    document_id: str | None = None
    expected_vehicle_number: str | None = None
    image_base64: str = Field(..., min_length=10)


class SummarizeClaimRequest(BaseModel):
    claim_number: str
    status: str
    incident_summary: str = ""
    documents: list[str] = Field(default_factory=list)
    messages: list[ChatMessageItem] = Field(default_factory=list)
    language: str = "en"


class SpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    language: str = "hi"
