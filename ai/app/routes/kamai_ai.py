"""Saathi Kamai AI endpoints: Money Doctor (4-pillar BFSI), Mechanic Bill Auditor, and City Shock Radar."""

from __future__ import annotations

import io
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, File, Form, UploadFile
from PIL import Image
from pydantic import BaseModel, Field

from app.security import verify_internal_api_key
from app.services.groq_client import GroqServiceError, structured_completion

try:
    import pytesseract
except Exception:  # pragma: no cover
    pytesseract = None

router = APIRouter(
    prefix="/internal/kamai",
    tags=["kamai-ai"],
    dependencies=[Depends(verify_internal_api_key)],
)

CITY_COORDS = {
    "Mumbai": (19.0760, 72.8777),
    "Kalyan-Dombivli": (19.2403, 73.1305),
    "Thane": (19.2183, 72.9781),
    "Pune": (18.5204, 73.8567),
    "Delhi": (28.6139, 77.2090),
    "Bengaluru": (12.9716, 77.5946),
}


class MoneyDoctorRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    language: str = "hi"
    verified_income: float = 0.0
    unverified_income: float = 0.0
    buffer_balance: float = 0.0
    p10: float = 2400.0
    p50: float = 4000.0
    p90: float = 6000.0
    shock_status: str = "NORMAL"


class MoneyDoctorPlan(BaseModel):
    payments_action: str
    savings_action: str
    insurance_action: str
    credit_action: str
    debt_trap_warning: str | None = None
    voice_summary: str


class BillAuditResult(BaseModel):
    extracted_summary: str
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]
    flagged_items: list[str] = Field(default_factory=list)
    advice: str


class ShockRadarRequest(BaseModel):
    city: str = "Mumbai"
    p10: float = 2400.0
    p50: float = 4000.0
    buffer_balance: float = 0.0


@router.post("/money-doctor")
async def money_doctor(payload: MoneyDoctorRequest):
    lang_label = "Hindi" if payload.language.startswith("hi") else "English"
    safe_flex_emi = round(max(0.0, payload.p10) * 0.12)

    system_msg = (
        "You are Paytm Saathi AI Money Doctor for Indian gig delivery riders. "
        "Never approve real loans or real insurance payouts; clearly frame credit/insurance as eligibility guidance only. "
        f"Respond in {lang_label} with concise, practical 4-pillar BFSI advice (Payments, Savings, Insurance, Credit)."
    )
    user_msg = (
        f"Rider live data: Verified Income=₹{payload.verified_income}, Unverified=₹{payload.unverified_income}, "
        f"5% Savings Buffer=₹{payload.buffer_balance}, P10=₹{payload.p10}, P50=₹{payload.p50}, "
        f"Shock={payload.shock_status}, Safe 12% Flex-EMI on P10=₹{safe_flex_emi}/week.\n"
        f"Rider question/situation: {payload.question}\n"
        "Return JSON with keys: payments_action, savings_action, insurance_action, credit_action, debt_trap_warning (or null), voice_summary."
    )

    try:
        plan = structured_completion(
            [{"role": "system", "content": system_msg}, {"role": "user", "content": user_msg}],
            MoneyDoctorPlan,
            temperature=0.2,
            timeout=6.0,
            max_retries=2,
        )
        return {"success": True, "data": {**plan.model_dump(), "source": "groq-ai"}}
    except Exception:
        is_hi = payload.language.startswith("hi")
        fallback = MoneyDoctorPlan(
            payments_action=f"Paytm UPI से प्राप्त ₹{payload.verified_income:.0f} सत्यापित कमाई को अलग रखें।" if is_hi else f"Keep ₹{payload.verified_income:.0f} verified Paytm UPI earnings separated.",
            savings_action=f"बफर में अभी ₹{payload.buffer_balance:.0f} हैं; हर पेआउट का 5% रिजर्व जोड़ें।" if is_hi else f"Buffer currently holds ₹{payload.buffer_balance:.0f}; keep saving 5% per payout.",
            insurance_action="नुकसान/दुर्घटना के लिए Saathi Voice Claims व PMSBY पात्रता जांचें (मानव समीक्षा आवश्यक)।" if is_hi else "Check Saathi Voice Claims & PMSBY eligibility for cause-backed cover (human review required).",
            credit_action=f"P10 (₹{payload.p10:.0f}) के हिसाब से सुरक्षित 12% Flex-EMI ≈ ₹{safe_flex_emi}/सप्ताह (केवल सिम्युलेटेड आकलन)।" if is_hi else f"Based on P10 (₹{payload.p10:.0f}), safe 12% Flex-EMI ≈ ₹{safe_flex_emi}/week (illustrative only).",
            debt_trap_warning="अपनी P10 आय के 12% से अधिक साप्ताहिक किस्त न लें।" if is_hi else "Avoid weekly instalments exceeding 12% of your lower-end P10 income.",
            voice_summary=f"आपके Income Passport में ₹{payload.verified_income:.0f} सत्यापित हैं और बफर में ₹{payload.buffer_balance:.0f} हैं।" if is_hi else f"You have ₹{payload.verified_income:.0f} verified income and ₹{payload.buffer_balance:.0f} in your savings buffer.",
        )
        return {"success": True, "data": {**fallback.model_dump(), "source": "deterministic-fallback"}}


@router.post("/audit-bill")
async def audit_mechanic_bill(
    file: UploadFile | None = File(default=None),
    bill_text: str = Form(default=""),
):
    ocr_text = bill_text.strip()
    if file is not None:
        raw_bytes = await file.read()
        if raw_bytes and pytesseract is not None:
            try:
                img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                extracted = (pytesseract.image_to_string(img) or "").strip()
                if extracted:
                    ocr_text = f"{ocr_text}\n{extracted}".strip()
            except Exception:
                pass

    if not ocr_text:
        ocr_text = "Two-wheeler repair estimate uploaded (no text extracted; manual bill inspection advised)."

    system_msg = (
        "You are an Indian two-wheeler & EV repair bill auditor for delivery riders. "
        "Check if line items look fair or inflated compared to typical Indian two-wheeler service rates. "
        "Return JSON with keys: extracted_summary, risk_level ('LOW'|'MEDIUM'|'HIGH'), flagged_items (list of strings), advice."
    )
    try:
        audit = structured_completion(
            [{"role": "system", "content": system_msg}, {"role": "user", "content": f"Bill text:\n{ocr_text[:2000]}"}],
            BillAuditResult,
            temperature=0.1,
            timeout=6.0,
            max_retries=2,
        )
        return {"success": True, "data": {**audit.model_dump(), "raw_text": ocr_text[:600], "source": "groq-ai"}}
    except Exception:
        lower = ocr_text.lower()
        flags = []
        if any(w in lower for w in ("5000", "8000", "10000", "engine overhaul")):
            flags.append("High repair total detected — verify itemised parts vs labour.")
        risk: Literal["LOW", "MEDIUM", "HIGH"] = "HIGH" if flags else "LOW"
        return {
            "success": True,
            "data": {
                "extracted_summary": ocr_text[:240],
                "risk_level": risk,
                "flagged_items": flags,
                "advice": "Compare against verified demo garages on the Continuity Map before paying.",
                "raw_text": ocr_text[:600],
                "source": "deterministic-fallback",
            },
        }


@router.post("/shock-radar")
async def city_shock_radar(payload: ShockRadarRequest):
    lat, lon = CITY_COORDS.get(payload.city, CITY_COORDS["Mumbai"])
    rain_days = 0
    max_rain_mm = 0.0
    max_temp = 33.0
    weather_source = "open-meteo-live"

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            res = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "daily": "precipitation_sum,temperature_2m_max",
                    "forecast_days": 7,
                    "timezone": "Asia/Kolkata",
                },
            )
            res.raise_for_status()
            daily = res.json().get("daily", {})
            precip = [float(x or 0) for x in daily.get("precipitation_sum", [])]
            temps = [float(x or 30) for x in daily.get("temperature_2m_max", [])]
            rain_days = sum(1 for p in precip if p >= 5.0)
            max_rain_mm = max(precip) if precip else 0.0
            max_temp = max(temps) if temps else 33.0
    except Exception:
        weather_source = "offline-seasonal-baseline"

    risk_score = min(100, rain_days * 18 + (20 if max_temp >= 41 else 0) + (25 if payload.buffer_balance < 500 else 0))
    risk_level = "HIGH" if risk_score >= 60 else "MEDIUM" if risk_score >= 30 else "LOW"
    predicted_drop_pct = round(min(45.0, rain_days * 7.5 + (8.0 if max_temp >= 41 else 0.0)), 1)

    return {
        "success": True,
        "data": {
            "city": payload.city,
            "weather_source": weather_source,
            "rain_days_next_7d": rain_days,
            "max_rain_mm": round(max_rain_mm, 1),
            "max_temp_c": round(max_temp, 1),
            "shock_risk_level": risk_level,
            "risk_score": risk_score,
            "predicted_income_drop_pct": predicted_drop_pct,
            "recommendation": (
                f"Hold extra 5% in Savings Buffer and keep nearby EV rental partners bookmarked in {payload.city}."
                if risk_level != "LOW"
                else f"Weather looks stable in {payload.city}; continue regular 5% savings reserve."
            ),
        },
    }
