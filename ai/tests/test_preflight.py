from scripts.preflight import validate


def test_missing_required_variables(monkeypatch):
    monkeypatch.delenv("INTERNAL_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("AI_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    errors = validate()
    assert any("INTERNAL_API_KEY is missing" in e for e in errors)
    assert any("GEMINI_API_KEY" in e and "is missing" in e for e in errors)


def test_short_internal_key(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", "short")
    monkeypatch.setenv("GEMINI_API_KEY", "x" * 40)

    errors = validate()
    assert any("INTERNAL_API_KEY must contain at least 32 characters" in e for e in errors)


def test_invalid_database_url(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", "x" * 40)
    monkeypatch.setenv("GEMINI_API_KEY", "y" * 40)
    monkeypatch.setenv("AI_DATABASE_URL", "mysql://invalid")

    errors = validate()
    assert any("PostgreSQL URL" in e for e in errors)


def test_valid_configuration(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_KEY", "x" * 40)
    monkeypatch.setenv("GEMINI_API_KEY", "y" * 40)
    monkeypatch.setenv("AI_DATABASE_URL", "postgresql://user:pass@localhost:5432/db")

    assert validate() == []
