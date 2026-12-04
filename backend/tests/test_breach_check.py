from __future__ import annotations

import hashlib

from fastapi.testclient import TestClient

from app.main import app
from app.services import breach_checker

client = TestClient(app)


def test_password_k_anonymity_sends_only_5_char_prefix(monkeypatch) -> None:
    secret_pw = "MyUniqueTestPass!2026"
    digest = hashlib.sha1(secret_pw.encode("utf-8")).hexdigest().upper()
    prefix, suffix = digest[:5], digest[5:]
    seen_prefixes: list[str] = []

    def _fake_fetch(pref: str, timeout: float = 6.0) -> str:
        seen_prefixes.append(pref)
        return f"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:2\n{suffix}:42\n"

    res = breach_checker.check_password_breach(secret_pw, language="en", range_fetcher=_fake_fetch)
    assert seen_prefixes == [prefix]
    assert len(seen_prefixes[0]) == 5
    assert res.data_stored is False
    assert res.breached is True
    assert res.exposure_count == 42
    assert res.risk_level == "high"
    assert res.k_anonymity_prefix == prefix
    assert secret_pw not in res.summary


def test_password_offline_fallback_and_email_breach_endpoint(monkeypatch) -> None:
    monkeypatch.setattr(breach_checker, "_fetch_hibp_range", lambda prefix, timeout=6.0: None)

    weak_resp = client.post(
        "/api/v1/detect/breach",
        json={"kind": "password", "value": "123456", "language": "en"},
    )
    assert weak_resp.status_code == 200
    weak_data = weak_resp.json()
    assert weak_data["data_stored"] is False
    assert weak_data["breached"] is True
    assert weak_data["source"] == "offline_fallback"

    email_resp = client.post(
        "/api/v1/detect/breach",
        json={"kind": "email", "value": "alice@example.com", "language": "en"},
    )
    assert email_resp.status_code == 200
    email_data = email_resp.json()
    assert email_data["data_stored"] is False
    assert email_data["masked_target"] == "a***@example.com"
    assert "alice@example.com" not in email_data["summary"]

    bad_email = client.post(
        "/api/v1/detect/breach",
        json={"kind": "email", "value": "not-an-email", "language": "en"},
    )
    assert bad_email.status_code == 422
