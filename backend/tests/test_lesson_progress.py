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
from app.db.models.lesson_progress import LessonProgress
from app.db.models.user import Role, User
from app.main import app


@pytest.fixture
def progress_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[Role.__table__, User.__table__, LessonProgress.__table__])
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_lesson_progress_and_badges(progress_db) -> None:
    client = TestClient(app)
    assert client.get("/api/v1/learn/progress").status_code == 401
    assert client.post("/api/v1/learn/progress/protect-your-mobile-money-pin").status_code == 401

    sub = CurrentUser(
        id=uuid.uuid4(),
        role="subscriber",
        permissions=frozenset({Permission.MANAGE_OWN_REPORTS}),
        mfa_verified=False,
    )
    app.dependency_overrides[get_current_user] = lambda: sub

    res1 = client.post("/api/v1/learn/progress/protect-your-mobile-money-pin")
    assert res1.status_code == 200
    assert res1.json()["completed_count"] == 1
    earned_ids = {b["id"] for b in res1.json()["badges"] if b["earned"]}
    assert "first_step" in earned_ids
    assert "momo_defender" in earned_ids

    # Idempotent repeat completion does not duplicate count
    res_dup = client.post("/api/v1/learn/progress/protect-your-mobile-money-pin")
    assert res_dup.json()["completed_count"] == 1

    client.post("/api/v1/learn/progress/never-share-your-one-time-code")
    res3 = client.post("/api/v1/learn/progress/spot-fake-links-before-you-click")
    assert res3.status_code == 200
    assert res3.json()["completed_count"] == 3
    earned_ids_3 = {b["id"] for b in res3.json()["badges"] if b["earned"]}
    assert "scam_spotter" in earned_ids_3
