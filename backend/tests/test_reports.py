import pytest
from cryptography.exceptions import InvalidTag
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db, get_field_cipher
from app.core.crypto import FieldCipher
from app.db.base import Base
from app.db.models.report import ScamReport
from app.db.models.user import Role, User
from app.main import app
from app.services.report_crypto import decrypt_report_fields

TEST_CIPHER = FieldCipher("test-secret-key-for-aes-256-gcm-reports")


@pytest.fixture
def report_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine, tables=[Role.__table__, User.__table__, ScamReport.__table__])
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        app.dependency_overrides[get_field_cipher] = lambda: TEST_CIPHER
        yield session
    app.dependency_overrides.clear()


def test_submit_anonymous_report_strips_identity_and_encrypts_summary(report_db):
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
    ref = body["reference_code"]
    assert ref.startswith("BCS-")
    assert body["is_anonymous"] is True
    assert body["status"] == "submitted"
    assert "pin" in body["redacted_secrets"]

    stored = report_db.scalar(select(ScamReport).where(ScamReport.reference_code == ref))
    assert stored is not None
    assert stored.reporter_name is None
    assert stored.reporter_contact is None
    assert stored.summary.startswith("v1.")
    assert stored.suspect_identifier is not None and stored.suspect_identifier.startswith("v1.")
    assert "MTN support" not in stored.summary
    assert "+250788123456" not in stored.suspect_identifier

    decrypted = decrypt_report_fields(stored, TEST_CIPHER)
    assert "MTN support" in (decrypted["summary"] or "")
    assert "4829" not in (decrypted["summary"] or "")
    assert decrypted["suspect_identifier"] == "+250788123456"


def test_submit_named_report_encrypts_pii_with_aad_binding(report_db):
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
    assert stored.reporter_name is not None and stored.reporter_name.startswith("v1.")
    assert stored.reporter_contact is not None and stored.reporter_contact.startswith("v1.")
    assert "Jean Bosco" not in stored.reporter_name
    assert "jean@example.com" not in stored.reporter_contact

    decrypted = decrypt_report_fields(stored, TEST_CIPHER)
    assert decrypted["reporter_name"] == "Jean Bosco"
    assert decrypted["reporter_contact"] == "jean@example.com"

    # AAD binds ciphertext to this reference_code; wrong AAD must fail authentication.
    with pytest.raises(InvalidTag):
        TEST_CIPHER.decrypt(stored.reporter_name, aad=b"BCS-WRONGREF")

    lookup = client.get(f"/api/v1/reports/{ref.lower()}")
    assert lookup.status_code == 200
    assert lookup.json()["reference_code"] == ref
    assert lookup.json()["status"] == "submitted"
    assert lookup.json()["status_label"] == "Submitted"
    assert lookup.json()["pdf_url"] == f"/api/v1/reports/{ref}/pdf"
    assert [s["state"] for s in lookup.json()["stages"]] == [
        "current",
        "upcoming",
        "upcoming",
        "upcoming",
    ]

    # Advance status to investigating and verify timeline updates
    stored.status = "investigating"
    report_db.commit()
    inv_lookup = client.get(f"/api/v1/reports/{ref}")
    assert inv_lookup.status_code == 200
    assert inv_lookup.json()["status_label"] == "Investigating"
    assert [s["state"] for s in inv_lookup.json()["stages"]] == [
        "completed",
        "completed",
        "current",
        "upcoming",
    ]

    assert client.get("/api/v1/reports/BCS-MISSING").status_code == 404

    pdf_res = client.get(f"/api/v1/reports/{ref}/pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    assert client.get("/api/v1/reports/BCS-MISSING/pdf").status_code == 404
    assert client.get("/api/v1/reports/mine").status_code == 401
