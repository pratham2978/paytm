from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.security import verify_internal_api_key
from app.services.vision_trust_engine import verify_vehicle_photo

router = APIRouter(prefix="/ai/vision", dependencies=[Depends(verify_internal_api_key)])


class VisionVerifyRequest(BaseModel):
    image_base64: str = Field(..., min_length=10)
    expected_vehicle_number: str = Field(..., min_length=4, max_length=32)
    mime_type: str = Field(default="image/jpeg")


@router.post("/verify")
def verify_vision_endpoint(payload: VisionVerifyRequest):
    return verify_vehicle_photo(
        image_base64=payload.image_base64,
        expected_vehicle_number=payload.expected_vehicle_number,
        mime_type=payload.mime_type,
    )
