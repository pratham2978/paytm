"""Pydantic schemas for structured Groq LLM outputs (Phase 10)."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class PhotoAssessment(BaseModel):
    decision: Literal[
        "ACCEPT_FOR_VERIFICATION",
        "RETAKE",
        "HUMAN_REVIEW",
    ]
    confidence: float = Field(ge=0.0, le=1.0)
    reasons: list[str] = Field(default_factory=list)
    extracted_vehicle_number: str | None = None
    requires_human_review: bool


class PolicyAnswer(BaseModel):
    answer: str
    citations: list[str] = Field(default_factory=list)
    confidence: float = Field(ge=0.0, le=1.0)
    insufficient_evidence: bool = False


class AgentToolDecision(BaseModel):
    action: Literal[
        "get_claim_status",
        "get_missing_documents",
        "get_photo_result",
        "search_policy",
        "create_escalation",
        "respond_directly",
    ]
    arguments: dict = Field(default_factory=dict)
    confidence: float = Field(ge=0.0, le=1.0)
