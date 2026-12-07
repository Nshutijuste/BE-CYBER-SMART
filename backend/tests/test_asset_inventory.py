from __future__ import annotations

import json
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.deps import get_db
from app.core.permissions import Permission, permissions_for
from app.db.base import Base
from app.db.models.asset import SecurityAsset
from app.db.models.mfa_credential import MfaCredential
from app.db.models.refresh_token import RefreshToken
from app.db.models.user import Role, User
from app.main import app


@pytest.fixture
def asset_db():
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


def _as_role(role: str) -> CurrentUser:
    return CurrentUser(
        id=uuid.uuid4(),
        role=role,
        permissions=permissions_for(role),
        mfa_verified=True,
    )


def test_assets_rbac_enforced(asset_db) -> None:
    client = TestClient(app)

    # Unauthenticated -> 401
    assert client.get("/api/v1/assets").status_code == 401

    # Subscriber cannot read assets -> 403
    app.dependency_overrides[get_current_user] = lambda: _as_role("subscriber")
    assert client.get("/api/v1/assets").status_code == 403

    # Analyst can read assets -> 200, but cannot trigger manage/discover -> 403
    app.dependency_overrides[get_current_user] = lambda: _as_role("analyst")
    assert client.get("/api/v1/assets").status_code == 200
    assert client.post("/api/v1/assets/discover").status_code == 403


def test_live_discovery_covers_all_7_categories_with_zero_secret_leak(asset_db) -> None:
    app.dependency_overrides[get_current_user] = lambda: _as_role("system_admin")
    client = TestClient(app)

    res = client.post("/api/v1/assets/discover")
    assert res.status_code == 200
    payload = res.json()
    assert payload["status"] == "discovered"

    summary = payload["summary"]
    categories = set(summary["by_category"].keys())
    expected = {"database", "users", "role", "crypto_key", "api", "backup", "endpoint"}
    assert expected.issubset(categories)
    assert summary["crown_jewels"] >= 5

    # Guarantee zero raw secret values appear anywhere in the serialized output
    raw_text = json.dumps(payload)
    for env_key in ("JWT_SIGNING_KEY", "HMAC_SECRET", "FIELD_ENCRYPTION_KEY", "DATABASE_URL"):
        secret_val = os.environ.get(env_key, "")
        if secret_val:
            assert secret_val not in raw_text


def test_filter_register_and_reclassify_assets(asset_db) -> None:
    app.dependency_overrides[get_current_user] = lambda: _as_role("system_admin")
    client = TestClient(app)

    # Auto-discover via GET
    res = client.get("/api/v1/assets?category=crypto_key&tier=tier_0")
    assert res.status_code == 200
    data = res.json()
    assert data["count"] >= 3
    assert all(
        item["category"] == "crypto_key" and item["criticality_tier"] == "tier_0"
        for item in data["items"]
    )

    # Register manual crown-jewel endpoint
    create_res = client.post(
        "/api/v1/assets",
        json={
            "asset_key": "endpoint:bank-core-linux-01",
            "name": "Core Banking Linux Node 01",
            "category": "endpoint",
            "data_classification": "RESTRICTED",
            "criticality_tier": "tier_0",
            "owner": "bank-infra",
            "source": "agent_enrolled",
            "metadata": {"os": "Linux", "disk_encrypted": True},
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["asset_key"] == "endpoint:bank-core-linux-01"
    assert created["data_classification"] == "RESTRICTED"

    # Reclassify via PATCH
    patch_res = client.patch(
        f"/api/v1/assets/{created['id']}",
        json={
            "data_classification": "CONFIDENTIAL",
            "criticality_tier": "tier_1",
            "owner": "soc-team",
            "metadata": {"firewall_active": True},
        },
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["data_classification"] == "CONFIDENTIAL"
    assert updated["criticality_tier"] == "tier_1"
    assert updated["owner"] == "soc-team"
    assert updated["metadata"]["disk_encrypted"] is True
    assert updated["metadata"]["firewall_active"] is True

    # Search by query string
    search_res = client.get("/api/v1/assets?q=bank-core-linux")
    assert search_res.status_code == 200
    assert search_res.json()["count"] == 1

    # Confirm system_admin has both READ_ASSETS and MANAGE_ASSETS
    assert Permission.READ_ASSETS in permissions_for("system_admin")
    assert Permission.MANAGE_ASSETS in permissions_for("system_admin")
