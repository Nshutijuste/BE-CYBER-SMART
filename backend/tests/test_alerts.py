from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.deps import get_db
from app.core.permissions import Permission
from app.db.base import Base
from app.db.models.alert import CommunityAlert
from app.db.models.user import Role, User
from app.main import app


@pytest.fixture
def alert_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[Role.__table__, User.__table__, CommunityAlert.__table__])
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_list_community_alerts_returns_baseline_and_published(alert_db) -> None:
    client = TestClient(app)

    # Empty DB falls back to curated baseline advisories
    baseline_res = client.get("/api/v1/alerts")
    assert baseline_res.status_code == 200
    assert len(baseline_res.json()) >= 3

    # Unauthenticated publish -> 401
    assert (
        client.post(
            "/api/v1/alerts",
            json={
                "title": "Fake Bank SMS",
                "category": "phishing_link",
                "severity": "high",
                "language": "en",
                "summary": "Ignore SMS links claiming your bank account is locked.",
                "indicators": ["bk-verify.xyz"],
            },
        ).status_code
        == 401
    )

    # Subscriber lacks PUBLISH_ALERTS -> 403
    sub_user = CurrentUser(
        id=uuid.uuid4(),
        role="subscriber",
        permissions=frozenset({Permission.MANAGE_OWN_REPORTS}),
        mfa_verified=False,
    )
    app.dependency_overrides[get_current_user] = lambda: sub_user
    assert (
        client.post(
            "/api/v1/alerts",
            json={
                "title": "Fake Bank SMS",
                "category": "phishing_link",
                "severity": "high",
                "language": "en",
                "summary": "Ignore SMS links claiming your bank account is locked.",
                "indicators": ["bk-verify.xyz"],
            },
        ).status_code
        == 403
    )

    # Analyst with PUBLISH_ALERTS -> 201 and appears in GET /api/v1/alerts
    analyst_user = CurrentUser(
        id=uuid.uuid4(),
        role="analyst",
        permissions=frozenset({Permission.REVIEW_CASES, Permission.PUBLISH_ALERTS}),
        mfa_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: analyst_user
    pub_res = client.post(
        "/api/v1/alerts",
        json={
            "title": "Fake BK SMS Alert",
            "category": "phishing_link",
            "severity": "high",
            "language": "en",
            "summary": "Ignore SMS links claiming your Bank of Kigali account is locked.",
            "indicators": ["bk-verify.xyz"],
        },
    )
    assert pub_res.status_code == 201
    assert pub_res.json()["title"] == "Fake BK SMS Alert"

    feed_res = client.get("/api/v1/alerts?severity=high")
    assert feed_res.status_code == 200
    assert any(a["title"] == "Fake BK SMS Alert" for a in feed_res.json())
