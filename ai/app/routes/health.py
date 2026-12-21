from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
@router.get("/ai/health")
def health_check():
    return {
        "success": True,
        "data": {
            "status": "ok",
            "service": "paytm-saathi-ai",
            "version": "1.0.0",
        },
    }
