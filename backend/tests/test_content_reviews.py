from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.db.base import Base
from app.db.models.content_review import ContentReview
from app.main import app


@pytest.fixture
def review_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[ContentReview.__table__])
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_community_content_review_and_secret_redaction(review_db) -> None:
    client = TestClient(app)

    res = client.post(
        "/api/v1/learn/reviews",
        json={
            "slug": "protect-your-mobile-money-pin",
            "language": "rw",
            "helpful": True,
            "clarity_score": 5,
            "comment": "Byumvikana neza cyane! (PIN 4829)",
        },
    )
    assert res.status_code == 201
    assert "4829" not in res.json()["comment"]

    summary = client.get("/api/v1/learn/reviews/protect-your-mobile-money-pin")
    assert summary.status_code == 200
    data = summary.json()
    assert data["total_reviews"] == 1
    assert data["helpful_count"] == 1
    assert data["avg_clarity"] == 5.0
    assert len(data["comments"]) == 1
