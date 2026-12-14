"""Tests for chatbot / triage DoS rate limiting & concurrent stream caps."""

from __future__ import annotations

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.services.triage_rate_limit import TriageRateLimiter, triage_rate_limiter

_client = TestClient(app)


def test_triage_classify_rate_limit_blocks_flood() -> None:
    triage_rate_limiter.reset()
    headers = {"X-Forwarded-For": "198.51.100.77"}

    # First 15 requests succeed
    for _ in range(15):
        resp = _client.post(
            "/api/v1/triage/classify",
            json={"message": "I received a suspicious MoMo SMS asking for my PIN", "language": "en"},
            headers=headers,
        )
        assert resp.status_code == 200

    # 16th request within window is blocked with 429 + Retry-After
    blocked = _client.post(
        "/api/v1/triage/classify",
        json={"message": "Another flood message", "language": "en"},
        headers=headers,
    )
    assert blocked.status_code == 429
    assert int(blocked.headers.get("Retry-After", "0")) >= 1
    triage_rate_limiter.reset()


def test_triage_concurrent_stream_cap_and_release() -> None:
    limiter = TriageRateLimiter()
    limiter.acquire_stream_slot("203.0.113.5", max_concurrent=2)
    limiter.acquire_stream_slot("203.0.113.5", max_concurrent=2)

    with pytest.raises(HTTPException) as exc_info:
        limiter.acquire_stream_slot("203.0.113.5", max_concurrent=2)
    assert exc_info.value.status_code == 429

    # Releasing via wrap_stream frees the slot cleanly
    gen = limiter.wrap_stream("203.0.113.5", iter(["chunk-1", "chunk-2"]))
    assert list(gen) == ["chunk-1", "chunk-2"]
    # Now one slot is free again
    limiter.acquire_stream_slot("203.0.113.5", max_concurrent=2)
