from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.deps import get_db
from app.core.permissions import Permission
from app.db.base import Base
from app.db.models.institution import (
    BrandImpersonationAlert,
    Institution,
    OfficialSender,
    PhishingSimulation,
)
from app.db.models.user import Role, User
from app.main import app
from app.services import domain_proof, sme_scanner


@pytest.fixture
def inst_tools_db():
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
            PhishingSimulation.__table__,
        ],
    )
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_sme_security_scan_requires_verified_approved_domain(inst_tools_db, monkeypatch) -> None:
    client = TestClient(app)
    res = client.post(
        "/api/v1/institutions/signup",
        json={"name": "Kigali SME", "domain": "kigalisme.rw", "contact_email": "it@kigalisme.rw"},
    )
    inst_id = res.json()["id"]
    token = res.json()["verification_token"]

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

    # Unverified domain -> 403
    app.dependency_overrides[get_current_user] = lambda: inst_admin
    assert client.post(f"/api/v1/institutions/{inst_id}/security-scan").status_code == 403

    # Verify domain + approve
    monkeypatch.setattr(domain_proof, "default_txt_lookup", lambda h: [token])
    client.post(f"/api/v1/institutions/{inst_id}/verify-domain")
    app.dependency_overrides[get_current_user] = lambda: sys_admin
    client.patch(f"/api/v1/institutions/{inst_id}/approval", json={"approval_status": "approved"})

    monkeypatch.setattr(
        sme_scanner,
        "default_txt_lookup",
        lambda host: ["v=spf1 include:_spf.kigalisme.rw ~all"] if host == "kigalisme.rw" else ["v=DMARC1; p=reject"],
    )
    monkeypatch.setattr(
        sme_scanner,
        "_default_https_headers",
        lambda dom: {"strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff"},
    )

    app.dependency_overrides[get_current_user] = lambda: inst_admin
    scan = client.post(f"/api/v1/institutions/{inst_id}/security-scan")
    assert scan.status_code == 200
    assert scan.json()["score"] == 100
    assert scan.json()["grade"] == "A"

    # Point 2: Consent-gated phishing simulation
    no_consent = client.post(
        f"/api/v1/institutions/{inst_id}/phishing-simulations",
        json={
            "campaign_name": "Q1 Finance Drill",
            "target_department": "Finance",
            "consent_confirmed": False,
        },
    )
    assert no_consent.status_code == 422

    ok_sim = client.post(
        f"/api/v1/institutions/{inst_id}/phishing-simulations",
        json={
            "campaign_name": "Q1 Finance Drill",
            "target_department": "Finance",
            "consent_confirmed": True,
            "template_type": "momo_invoice",
        },
    )
    assert ok_sim.status_code == 201
    assert ok_sim.json()["consent_confirmed"] is True

    # Point 3: Staff training report
    rep = client.get(f"/api/v1/institutions/{inst_id}/training-report")
    assert rep.status_code == 200
    assert rep.json()["campaigns_count"] == 1
    assert rep.json()["total_staff_tested"] == 25
    assert rep.json()["reported_rate_pct"] > 50.0

    # Point 4: Anonymised trends dashboard
    trends = client.get("/api/v1/institutions/insights/trends")
    assert trends.status_code == 200
    assert trends.json()["anonymised"] is True
    assert trends.json()["contains_pii"] is False
    assert trends.json()["total_reports"] > 0

    # Point 5: Synthetic incident timeline & correlation (requires REVIEW_CASES)
    app.dependency_overrides.pop(get_current_user, None)
    assert client.get("/api/v1/institutions/insights/timeline").status_code == 401

    analyst = CurrentUser(
        id=uuid.uuid4(),
        role="analyst",
        permissions=frozenset({Permission.REVIEW_CASES}),
        mfa_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: analyst
    tl = client.get("/api/v1/institutions/insights/timeline")
    assert tl.status_code == 200
    assert tl.json()["synthetic"] is True
    assert len(tl.json()["events"]) >= 3
