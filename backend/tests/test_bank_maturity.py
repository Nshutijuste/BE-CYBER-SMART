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
from app.services.bank_maturity import evaluate_bank_maturity


def _asset(
    key: str,
    category: str,
    classification: str,
    tier: str,
    metadata: dict,
) -> SecurityAsset:
    return SecurityAsset(
        asset_key=key,
        name=key,
        category=category,
        data_classification=classification,
        criticality_tier=tier,
        owner="platform-security",
        source="manual",
        metadata_json=json.dumps(metadata),
    )


def test_fully_hardened_inventory_achieves_bank_tier0() -> None:
    assets = [
        _asset(
            "db:users",
            "database",
            "RESTRICTED",
            "tier_0",
            {"engine": "postgresql", "field_encryption_or_hashing": True, "rls_enabled": True},
        ),
        _asset(
            "users:directory",
            "users",
            "RESTRICTED",
            "tier_0",
            {"password_hasher": "Argon2id", "mfa_coverage_percent": 95.0},
        ),
        _asset(
            "role:system_admin",
            "role",
            "RESTRICTED",
            "tier_0",
            {"mfa_required": True, "permission_count": 4},
        ),
        _asset(
            "key:jwt_signing_key",
            "crypto_key",
            "RESTRICTED",
            "tier_0",
            {"configured": True, "meets_min_length": True, "kms_hsm_backed": True, "cookies_secure_mode": True},
        ),
        _asset(
            "backup:postgres_primary",
            "backup",
            "RESTRICTED",
            "tier_0",
            {"worm_immutable": True, "encrypted_at_rest": True, "last_restore_drill": "2026-12-01"},
        ),
        _asset(
            "endpoint:bank_node_01",
            "endpoint",
            "CONFIDENTIAL",
            "tier_0",
            {"os": "Linux", "disk_encrypted": True, "firewall_active": True, "dual_control_enforced": True},
        ),
    ]
    res = evaluate_bank_maturity(assets)
    assert res["current_level"] == "L3_BANK_TIER0"
    assert res["next_target_level"] is None
    assert res["overall_bank_readiness_percent"] == 100
    assert all(s["achieved"] for s in res["stages"])


@pytest.fixture
def maturity_db():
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


def test_maturity_endpoint_and_overview_integration(maturity_db) -> None:
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    client = TestClient(app)

    res = client.get("/api/v1/command-center/maturity")
    assert res.status_code == 200
    m = res.json()
    assert m["current_level"] == "L1_BASELINE"
    assert m["next_target_level"] == "L2_ENTERPRISE"
    assert len(m["stages"]) == 3
    assert set(m["frameworks"]) == {"PCI-DSS 4.0", "SWIFT CSP", "NIST 800-53"}

    # Overview also embeds maturity
    ov = client.get("/api/v1/command-center/overview")
    assert ov.status_code == 200
    assert ov.json()["maturity"]["current_level"] == "L1_BASELINE"
