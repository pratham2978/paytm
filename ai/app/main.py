import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from app.routes.health import router as health_router
from app.routes.internal_ai import router as internal_ai_router
from app.routes.vision import router as vision_router
from app.routes.speech import router as speech_router
from app.routes.kamai import router as kamai_router
from app.routes.kamai_ai import router as kamai_ai_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

app = FastAPI(
    title="Paytm Saathi AI Engine",
    version="1.0.0",
    description="Intelligence layer for RAG, multilingual claims assistance, OCR, vision quality, and voice.",
)

app.include_router(health_router)
app.include_router(internal_ai_router)
app.include_router(vision_router)
app.include_router(speech_router)
app.include_router(kamai_router)
app.include_router(kamai_ai_router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logging.getLogger(__name__).exception("Unhandled exception on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An unexpected AI service error occurred.",
            },
        },
    )
