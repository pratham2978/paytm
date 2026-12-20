"""Internal Saathi Kamai endpoints for payout OCR and quantile income forecasting."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field

from app.security import verify_internal_api_key
from app.services.payout_ocr import extract_payout_from_bytes, forecast_weekly_income

router = APIRouter(
    prefix="/internal/kamai",
    tags=["kamai"],
    dependencies=[Depends(verify_internal_api_key)],
)


class ForecastRequest(BaseModel):
    weekly_totals: list[float] = Field(default_factory=list)


@router.post("/extract-payout")
async def extract_payout(
    file: UploadFile = File(...),
    platform_hint: str | None = Form(default=None),
):
    content = await file.read()
    result = extract_payout_from_bytes(content, platform_hint=platform_hint)
    return {"success": True, "data": result}


@router.post("/forecast")
async def generate_forecast(payload: ForecastRequest):
    result = forecast_weekly_income(payload.weekly_totals)
    return {"success": True, "data": result}
