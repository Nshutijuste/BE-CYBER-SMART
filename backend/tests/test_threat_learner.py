from __future__ import annotations

import json
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.deps import get_db
from app.core.permissions import permissions_for
from app.db.base import Base
from app.db.models.asset import SecurityAsset
from app.db.models.mfa_credential import MfaCredential
from app.db.models.refresh_token import RefreshToken
from app.db.models.user import Role, User
from app.main import app
from app.services.threat_learner import run_threat_learner


def _asset(key: str, cat: str, meta: dict, tier: str = "tier_0") -> SecurityAsset:
    return SecurityAsset(
        asset_key=key,
        name=key,
        category=cat,
        data_classification="RESTRICTED",
        criticality_tier=tier,
        owner="platform-security",
        source="manual",
        metadata_json=json.dumps(meta),
    )


def test_threat_learner_detects_exposed_then_guarded_after_hardening() -> None:
    weak_backup = _asset(
        "backup:postgres_primary",
        "backup",
        {"worm_immutable": False, "encrypted_at_rest": False, "last_restore_drill": None},
    )
    weak_key = _asset(
        "key:jwt_signing_key",
        "crypto_key",
        {"configured": True, "meets_min_length": True, "kms_hsm_backed": False, "cookies_secure_mode": False},
    )
    report_weak = run_threat_learner([weak_backup, weak_key])
    by_id = {a["threat_id"]: a for a in report_weak["advisories"]}
    assert by_id["THREAT-RANSOM-01"]["exposure_status"] == "EXPOSED"
    assert by_id["THREAT-RANSOM-01"]["exposed_asset_count"] == 1
    assert by_id["THREAT-STEALER-02"]["exposure_status"] == "EXPOSED"
    assert report_weak["critical_exposure_alerts"] >= 2

    # Harden both assets -> both threats flip to GUARDED
    hard_backup = _asset(
        "backup:postgres_primary",
        "backup",
        {"worm_immutable": True, "encrypted_at_rest": True, "last_restore_drill": "2026-12-01"},
    )
    hard_key = _asset(
        "key:jwt_signing_key",
        "crypto_key",
        {"configured": True, "meets_min_length": True, "kms_hsm_backed": True, "cookies_secure_mode": True},
    )
    report_hard = run_threat_learner([hard_backup, hard_key])
    by_id_hard = {a["threat_id"]: a for a in report_hard["advisories"]}
    assert by_id_hard["THREAT-RANSOM-01"]["exposure_status"] == "GUARDED"
    assert by_id_hard["THREAT-STEALER-02"]["exposure_status"] == "GUARDED"


@pytest.fixture
def learner_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(
        engine,
        tables=[
            Role.__table__,
            User.__table__,
            MfaCredential.__table__,
            RefreshToken.__table__,
            SecurityAsset.__table__,
        ],
    )
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_threat_learner_endpoints_and_custom_ingest(learner_db) -> None:
    client = TestClient(app)
    assert client.get("/api/v1/command-center/threat-learner").status_code == 401

    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    res = client.get("/api/v1/command-center/threat-learner")
    assert res.status_code == 200
    body = res.json()
    assert body["threats_analyzed"] >= 5
    assert body["active_exposure_alerts"] >= 1

    # Ingest a brand-new breaking zero-day targeting PostgreSQL DBs
    ingest = client.post(
        "/api/v1/command-center/threat-learner/ingest",
        json={
            "title": "Zero-Day PostgreSQL Auth Bypass Campaign",
            "family": "Database Zero-Day",
            "severity": "CRITICAL",
            "vector": "Exploiting exposed DB ports without RLS or mTLS",
            "target_categories": ["database", "backup"],
            "summary": "New campaign targeting financial PostgreSQL clusters.",
            "cves": ["CVE-2026-88888"],
            "strengthening_plan": ["Isolate DB in Zone 3", "Enforce mTLS + RLS immediately"],
        },
    )
    assert ingest.status_code == 200
    ingested = ingest.json()
    assert ingested["sources"]["custom_ingested"] == 1
    assert any("CVE-2026-88888" in a["cves"] for a in ingested["advisories"])
