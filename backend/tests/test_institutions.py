from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.db.base import Base
from app.db.models.institution import (
    BrandImpersonationAlert,
    Institution,
    OfficialSender,
)
from app.db.models.user import Role, User
from app.main import app
from app.services import domain_proof


@pytest.fixture
def inst_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(
        engine,
        tables=[
            Role.__table__,
            User.__table__,
            Institution.__table__,
            OfficialSender.__table__,
            BrandImpersonationAlert.__table__,
        ],
    )
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_institution_signup_and_domain_proof(inst_db, monkeypatch) -> None:
    client = TestClient(app)

    # Reject local/IP domains
    bad = client.post(
        "/api/v1/institutions/signup",
        json={"name": "Bad", "domain": "127.0.0.1", "contact_email": "sec@example.com"},
    )
    assert bad.status_code == 422

    res = client.post(
        "/api/v1/institutions/signup",
        json={
            "name": "Bank of Kigali",
            "domain": "https://bk.rw/",
            "contact_email": "security@bk.rw",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["domain"] == "bk.rw"
    assert data["domain_verified"] is False
    assert data["approval_status"] == "pending"
    assert data["verification_token"].startswith("bcs-verify-")

    token = data["verification_token"]
    inst_id = data["id"]

    # Simulate DNS TXT record published
    monkeypatch.setattr(
        domain_proof,
        "default_txt_lookup",
        lambda host: [f'"{token}"'] if host == "_becybersmart-verify.bk.rw" else [],
    )
    ver = client.post(f"/api/v1/institutions/{inst_id}/verify-domain")
    assert ver.status_code == 200
    assert ver.json()["domain_verified"] is True


def test_sender_registry_public_lookup_impersonation_and_approval(inst_db, monkeypatch) -> None:
    import uuid

    from app.api.auth_deps import CurrentUser, get_current_user
    from app.core.permissions import Permission

    client = TestClient(app)
    res = client.post(
        "/api/v1/institutions/signup",
        json={"name": "MTN Rwanda", "domain": "mtn.co.rw", "contact_email": "soc@mtn.co.rw"},
    )
    assert res.status_code == 201
    inst_id = res.json()["id"]
    token = res.json()["verification_token"]

    monkeypatch.setattr(domain_proof, "default_txt_lookup", lambda host: [token])
    assert client.post(f"/api/v1/institutions/{inst_id}/verify-domain").json()["domain_verified"] is True

    inst_admin = CurrentUser(
        id=uuid.uuid4(),
        role="institution_admin",
        permissions=frozenset({Permission.MANAGE_INSTITUTION}),
        mfa_verified=True,
    )
    sys_admin = CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=frozenset({Permission.MANAGE_USERS}),
        mfa_verified=True,
    )

    # Cannot register sender before manual approval -> 403
    app.dependency_overrides[get_current_user] = lambda: inst_admin
    pre_sender = client.post(
        f"/api/v1/institutions/{inst_id}/senders",
        json={"kind": "sms_sender", "value": "MTN MoMo", "label": "Official MoMo SMS"},
    )
    assert pre_sender.status_code == 403

    # Manual approval by system_admin -> 200
    app.dependency_overrides[get_current_user] = lambda: sys_admin
    queue = client.get("/api/v1/institutions/admin/queue?approval_status=pending")
    assert queue.status_code == 200
    assert any(i["id"] == inst_id for i in queue.json())

    approved = client.patch(
        f"/api/v1/institutions/{inst_id}/approval",
        json={"approval_status": "approved"},
    )
    assert approved.status_code == 200
    assert approved.json()["approval_status"] == "approved"

    # Register official sender as institution_admin -> 201
    app.dependency_overrides[get_current_user] = lambda: inst_admin
    sender_res = client.post(
        f"/api/v1/institutions/{inst_id}/senders",
        json={"kind": "sms_sender", "value": "MTN MoMo", "label": "Official MoMo SMS"},
    )
    assert sender_res.status_code == 201

    # Brand impersonation alert -> 201 & list
    alert_res = client.post(
        f"/api/v1/institutions/{inst_id}/impersonation-alerts",
        json={
            "suspected_indicator": "mtn-momo-verify.xyz",
            "channel": "web",
            "notes": "Phishing domain targeting MoMo customers",
        },
    )
    assert alert_res.status_code == 201
    assert len(client.get(f"/api/v1/institutions/{inst_id}/impersonation-alerts").json()) == 1

    # Public sender lookup (unauthenticated)
    app.dependency_overrides.pop(get_current_user, None)
    pub_hit = client.get("/api/v1/institutions/lookup/sender?q=MTN%20MoMo")
    assert pub_hit.status_code == 200
    assert pub_hit.json()["verified"] is True
    assert pub_hit.json()["matches"][0]["institution_name"] == "MTN Rwanda"

    pub_miss = client.get("/api/v1/institutions/lookup/sender?q=unknown-scam-999")
    assert pub_miss.status_code == 200
    assert pub_miss.json()["verified"] is False
