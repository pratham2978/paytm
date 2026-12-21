from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_ENV: str = "development"
    PORT: int = 8001

    INTERNAL_API_KEY: str = "dev-only-internal-api-key"
    NODE_API_URL: str = "http://localhost:8000"

    # Read-only DB connection for pgvector policy search only
    AI_DATABASE_URL: str = ""

    # Gemini (or Groq OpenAI-compatible LLM)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-1.5-flash"
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_API_URL: str = "https://api.groq.com/openai/v1"

    # Embeddings
    EMBEDDING_MODEL: str = "intfloat/multilingual-e5-small"
    EMBEDDING_DIMENSIONS: int = 384
    RAG_MIN_SCORE: float = 0.70

    # Sarvam AI
    SARVAM_API_KEY: str = ""
    SARVAM_API_URL: str = "https://api.sarvam.ai"

    # Operational safety
    AI_STUB_MODE: bool = True
    MAX_REQUEST_BYTES: int = 10 * 1024 * 1024
    REQUEST_TIMEOUT_SECONDS: int = 15


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
