import hmac
from fastapi import Header, HTTPException, status
from app.config import get_settings


def verify_internal_api_key(x_internal_api_key: str | None = Header(default=None, alias="X-Internal-Api-Key")) -> None:
    """Timing-safe validation of the shared INTERNAL_API_KEY from the Node.js API."""
    settings = get_settings()
    if not x_internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Internal API key required.",
        )
    if not hmac.compare_digest(x_internal_api_key.encode("utf-8"), settings.INTERNAL_API_KEY.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal API key.",
        )
