import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.db.base import Base
from app.db.models.report import ScamReport
from app.db.models.user import Role, User
from app.main import app


@pytest.fixture
def report_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[Role.__table__, User.__table__, ScamReport.__table__])
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_submit_anonymous_report_strips_identity_and_redacts_pin(report_db):
    client = TestClient(app)
    res = client.post(
        "/api/v1/reports",
        json={
            "is_anonymous": True,
            "reporter_name": "Should Be Stripped",
            "reporter_contact": "+250788000000",
            "category": "mobile_money_scam",
            "channel": "call",
            "suspect_identifier": "+250788123456",
            "amount_lost_rwf": 25000,
            "summary": "Caller claimed to be MTN support and asked for my PIN is 4829.",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["reference_code"].startswith("BCS-")
    assert body["is_anonymous"] is True
    assert body["status"] == "submitted"
    assert "pin" in body["redacted_secrets"]

    stored = report_db.scalar(
        select(ScamReport).where(ScamReport.reference_code == body["reference_code"])
    )
    assert stored is not None
    assert stored.reporter_name is None
    assert stored.reporter_contact is None
    assert "4829" not in stored.summary


def test_submit_named_report_and_lookup_status(report_db):
    client = TestClient(app)
    res = client.post(
        "/api/v1/reports",
        json={
            "is_anonymous": False,
            "reporter_name": "Jean Bosco",
            "reporter_contact": "jean@example.com",
            "category": "phishing_link",
            "channel": "sms",
            "summary": "Received a fake bank suspension SMS with a phishing URL.",
        },
    )
    assert res.status_code == 201
    ref = res.json()["reference_code"]

    stored = report_db.scalar(select(ScamReport).where(ScamReport.reference_code == ref))
    assert stored is not None
    assert stored.reporter_name == "Jean Bosco"
    assert stored.reporter_contact == "jean@example.com"

    lookup = client.get(f"/api/v1/reports/{ref.lower()}")
    assert lookup.status_code == 200
    assert lookup.json()["reference_code"] == ref
    assert lookup.json()["status"] == "submitted"

    assert client.get("/api/v1/reports/BCS-MISSING").status_code == 404
