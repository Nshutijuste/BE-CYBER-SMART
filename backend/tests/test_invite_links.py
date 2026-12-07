"""Tests for admin-controlled role invite links and invite-based registration."""

from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, csrf_protect, get_current_user
from app.api.deps import (
    get_breach_checker,
    get_password_hasher,
    get_user_repository,
)
from app.core.permissions import permissions_for
from app.db.base import Base
from app.db.models.invite_link import RoleInviteLink  # noqa: F401
from app.db.session import get_db
from app.main import app
from tests.fakes import FakeBreachChecker, FakePasswordHasher, FakeUserRepository

PASSWORD = "a-very-strong-passphrase-2026!"


@pytest.fixture
def invite_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    def override_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    def _make_user(role: str, *, mfa_verified: bool) -> CurrentUser:
        return CurrentUser(
            id=uuid.uuid4(),
            role=role,
            permissions=permissions_for(role),
            mfa_verified=mfa_verified,
        )

    users = FakeUserRepository()
    actor = {"user": _make_user("system_admin", mfa_verified=True), "make": _make_user}

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_user_repository] = lambda: users
    app.dependency_overrides[get_password_hasher] = lambda: FakePasswordHasher()
    app.dependency_overrides[get_breach_checker] = lambda: FakeBreachChecker()
    app.dependency_overrides[get_current_user] = lambda: actor["user"]
    app.dependency_overrides[csrf_protect] = lambda: None

    try:
        yield TestClient(app), users, actor
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def _role_for(users: FakeUserRepository, email: str) -> str:
    return next(row["role"] for row in users.rows if row["email"] == email)


def test_public_register_always_creates_subscriber(invite_env):
    client, users, _ = invite_env
    r = client.post(
        "/api/v1/auth/register",
        json={"email": "pub@example.com", "password": PASSWORD, "selected_role": "system_admin"},
    )
    assert r.status_code == 201
    assert _role_for(users, "pub@example.com") == "subscriber"


def test_only_mfa_system_admin_can_manage_invites(invite_env):
    client, _, actor = invite_env
    actor["user"] = actor["make"]("subscriber", mfa_verified=False)
    assert client.get("/api/v1/invites").status_code == 403

    actor["user"] = actor["make"]("analyst", mfa_verified=True)
    assert (
        client.post(
            "/api/v1/invites",
            json={"role_name": "institution_admin", "label": "Bank Onboarding"},
        ).status_code
        == 403
    )

    # system_admin without MFA is also blocked by MFA_REQUIRED_ROLES
    actor["user"] = actor["make"]("system_admin", mfa_verified=False)
    assert client.get("/api/v1/invites").status_code == 403


def test_fixed_role_invite_lifecycle_and_toggle(invite_env):
    client, users, _ = invite_env

    # Admin creates an Institution Admin link (max 1 use)
    created = client.post(
        "/api/v1/invites",
        json={"role_name": "institution_admin", "label": "Bank of Kigali IT", "max_uses": 1},
    )
    assert created.status_code == 201
    invite = created.json()
    token = invite["token"]
    assert invite["is_active"] is True
    assert invite["role_name"] == "institution_admin"

    # Public preview shows valid link
    preview = client.get(f"/api/v1/auth/invite/{token}")
    assert preview.status_code == 200
    assert preview.json()["valid"] is True
    assert preview.json()["role_name"] == "institution_admin"

    # Admin deactivates link
    toggled = client.post(f"/api/v1/invites/{invite['id']}/toggle", json={"is_active": False})
    assert toggled.status_code == 200
    assert toggled.json()["is_active"] is False

    # Preview and registration are immediately blocked while deactivated
    preview_off = client.get(f"/api/v1/auth/invite/{token}")
    assert preview_off.json()["valid"] is False
    assert preview_off.json()["reason"] == "inactive"

    blocked = client.post(
        "/api/v1/auth/register",
        json={"email": "bank@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert blocked.status_code == 400
    assert blocked.json()["error"]["code"] == "invalid_invite"

    # Admin reactivates link
    reactivated = client.post(f"/api/v1/invites/{invite['id']}/toggle", json={"is_active": True})
    assert reactivated.json()["is_active"] is True

    # Invitee registers and gets institution_admin role
    ok = client.post(
        "/api/v1/auth/register",
        json={"email": "bank@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert ok.status_code == 201
    assert _role_for(users, "bank@example.com") == "institution_admin"

    # Second use is rejected because max_uses=1 is exhausted
    second = client.post(
        "/api/v1/auth/register",
        json={"email": "bank2@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert second.status_code == 400
    assert second.json()["error"]["code"] == "invalid_invite"


def test_selectable_role_invite_allows_choosing_role(invite_env):
    client, users, _ = invite_env

    created = client.post(
        "/api/v1/invites",
        json={"role_name": "selectable", "label": "Staff Self-Select Onboarding"},
    )
    assert created.status_code == 201
    token = created.json()["token"]

    preview = client.get(f"/api/v1/auth/invite/{token}").json()
    assert preview["valid"] is True
    assert preview["role_name"] == "selectable"
    assert "analyst" in preview["selectable_roles"]
    assert "system_admin" in preview["selectable_roles"]

    # Missing selected_role fails cleanly
    missing = client.post(
        "/api/v1/auth/register",
        json={"email": "soc@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert missing.status_code == 400

    # Choosing analyst succeeds
    ok = client.post(
        "/api/v1/auth/register",
        json={
            "email": "soc@example.com",
            "password": PASSWORD,
            "invite_token": token,
            "selected_role": "analyst",
        },
    )
    assert ok.status_code == 201
    assert _role_for(users, "soc@example.com") == "analyst"


def test_failed_registration_does_not_burn_single_use_invite(invite_env):
    client, users, _ = invite_env
    # Pre-register email as subscriber
    assert (
        client.post(
            "/api/v1/auth/register", json={"email": "taken@example.com", "password": PASSWORD}
        ).status_code
        == 201
    )

    invite = client.post(
        "/api/v1/invites",
        json={"role_name": "system_admin", "label": "Founder Admin", "max_uses": 1},
    ).json()
    token = invite["token"]

    # Attempt with already-taken email -> 409 Conflict
    conflict = client.post(
        "/api/v1/auth/register",
        json={"email": "taken@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert conflict.status_code == 409

    # Invite is still valid and unused!
    assert client.get(f"/api/v1/auth/invite/{token}").json()["valid"] is True

    # Retry with fresh email succeeds and grants system_admin
    ok = client.post(
        "/api/v1/auth/register",
        json={"email": "founder@example.com", "password": PASSWORD, "invite_token": token},
    )
    assert ok.status_code == 201
    assert _role_for(users, "founder@example.com") == "system_admin"
