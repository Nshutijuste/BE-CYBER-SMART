from __future__ import annotations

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


@pytest.fixture
def cc_db():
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


def _user(role: str, *, mfa_verified: bool) -> CurrentUser:
    return CurrentUser(
        id=uuid.uuid4(),
        role=role,
        permissions=permissions_for(role),
        mfa_verified=mfa_verified,
    )


def test_command_center_overview_and_parity_manifest(cc_db) -> None:
    client = TestClient(app)

    # Unauthenticated -> 401
    assert client.get("/api/v1/command-center/overview").status_code == 401

    # Subscriber -> 403
    app.dependency_overrides[get_current_user] = lambda: _user("subscriber", mfa_verified=True)
    assert client.get("/api/v1/command-center/overview").status_code == 403

    # Analyst -> 200 read-only
    app.dependency_overrides[get_current_user] = lambda: _user("analyst", mfa_verified=True)
    res = client.get("/api/v1/command-center/overview")
    assert res.status_code == 200
    body = res.json()
    assert body["operator"]["can_manage"] is False
    assert set(body["client_parity"]["platforms"]) == {"web", "desktop_guard", "mobile_app"}
    assert body["posture"]["total_assets"] > 0


def test_step_up_mfa_enforced_for_rescan_and_lockdown(cc_db) -> None:
    client = TestClient(app)

    # First fetch a valid endpoint id as MFA-verified system_admin
    app.dependency_overrides[get_current_user] = lambda: _user("system_admin", mfa_verified=True)
    overview = client.get("/api/v1/command-center/overview")
    assert overview.status_code == 200
    assert overview.json()["operator"]["step_up_ready"] is True
    endpoints = [a for a in overview.json()["assets"] if a["category"] == "endpoint"]
    assert len(endpoints) >= 1
    endpoint_id = endpoints[0]["id"]

    # system_admin WITHOUT verified MFA -> blocked (403) on overview, rescan, and lockdown
    app.dependency_overrides[get_current_user] = lambda: _user("system_admin", mfa_verified=False)
    assert client.get("/api/v1/command-center/overview").status_code == 403
    assert client.post("/api/v1/command-center/actions/rescan").status_code == 403
    lock_blocked = client.post(
        "/api/v1/command-center/actions/lockdown",
        json={
            "asset_id": endpoint_id,
            "action": "isolate_network",
            "reason": "Suspected ransomware lateral movement",
            "client_platform": "mobile",
        },
    )
    assert lock_blocked.status_code == 403

    # system_admin WITH verified MFA -> rescan & lockdown succeed (200)
    app.dependency_overrides[get_current_user] = lambda: _user("system_admin", mfa_verified=True)
    rescan_ok = client.post("/api/v1/command-center/actions/rescan")
    assert rescan_ok.status_code == 200
    assert rescan_ok.json()["status"] == "rescanned"

    lock_ok = client.post(
        "/api/v1/command-center/actions/lockdown",
        json={
            "asset_id": endpoint_id,
            "action": "isolate_network",
            "reason": "Suspected ransomware lateral movement",
            "client_platform": "mobile",
        },
    )
    assert lock_ok.status_code == 200
    applied = lock_ok.json()
    assert applied["status"] == "applied"
    assert applied["platform"] == "mobile"
    assert applied["asset"]["metadata"]["network_isolated"] is True
    assert applied["asset"]["metadata"]["firewall_active"] is True
