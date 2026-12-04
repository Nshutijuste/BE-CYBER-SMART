"""Wave 2 security review: SSRF, RBAC, secret redaction, zero-storage breach, and domain-proof guards."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.api.auth_deps import CurrentUser, get_current_user
from app.core.permissions import Permission
from app.main import app

client = TestClient(app)


def test_wave2_ssrf_and_zero_storage_guards() -> None:
    for target in ("http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "http://localhost:8001"):
        res = client.post("/api/v1/detect/link", json={"url": target, "language": "en"})
        assert res.status_code == 200
        assert res.json()["ssrf_blocked"] is True
        assert res.json()["virustotal"]["status"] == "skipped"

    text_res = client.post(
        "/api/v1/detect/text",
        json={"text": "Someone asked for my MoMo PIN is 9087 on http://mtn-verify.xyz"},
    )
    assert text_res.status_code == 200
    assert "pin" in text_res.json()["redacted_secrets"]


def test_wave2_rbac_gates_block_unauthenticated_and_subscribers() -> None:
    protected_gets = ["/api/v1/reports/queue", "/api/v1/institutions/admin/queue"]
    for path in protected_gets:
        assert client.get(path).status_code == 401

    sub = CurrentUser(
        id=uuid.uuid4(),
        role="subscriber",
        permissions=frozenset({Permission.MANAGE_OWN_REPORTS}),
        mfa_verified=False,
    )
    app.dependency_overrides[get_current_user] = lambda: sub
    try:
        for path in protected_gets:
            assert client.get(path).status_code == 403
        assert (
            client.post(
                "/api/v1/alerts",
                json={
                    "title": "Unauthorized Alert",
                    "category": "phishing_link",
                    "severity": "high",
                    "language": "en",
                    "summary": "Subscriber must not publish community alerts.",
                },
            ).status_code
            == 403
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_wave2_institution_domain_validation_rejects_internal_targets() -> None:
    for bad_domain in ("localhost", "10.0.0.5", "corp.internal"):
        res = client.post(
            "/api/v1/institutions/signup",
            json={"name": "Bad Org", "domain": bad_domain, "contact_email": "sec@example.com"},
        )
        assert res.status_code == 422
