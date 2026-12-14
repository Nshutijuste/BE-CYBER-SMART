import os

import pytest

# Safe fake settings, so tests never need a real .env, database, or live Ollama server.
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("OLLAMA_URL", "")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost:5432/test")
os.environ.setdefault("JWT_SIGNING_KEY", "test-only-not-a-secret-jwt")
os.environ.setdefault("HMAC_SECRET", "test-only-not-a-secret-hmac")
os.environ.setdefault("FIELD_ENCRYPTION_KEY", "test-only-not-a-secret-field")


@pytest.fixture(autouse=True)
def _reset_triage_rate_limiter():
    from app.services.triage_rate_limit import triage_rate_limiter

    triage_rate_limiter.reset()
    yield
    triage_rate_limiter.reset()
