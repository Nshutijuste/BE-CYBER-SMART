"""Tests for consent-gated Institution Security Scan & Proof-of-Impact evidence."""

from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.core.permissions import permissions_for
from app.db.base import Base
from app.db.models.institution import Institution
from app.db.models.user import Role, User
from app.db.session import get_db
from app.main import app
from app.services.sme_scanner import SecurityCheckItem, SmeScanResult


@pytest.fixture
def proof_env(monkeypatch):
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    db = Session()
    role = Role(name="system_admin")
    db.add(role)
    db.flush()
    db.add(
        User(
            email="director@verifiedbank.rw",
            password_hash="$argon2id$v=19$m=65536,t=3,p=4$SUPER_SECRET_HASH_DO_NOT_LEAK",
            role_id=role.id,
            is_active=True,
        )
    )
    verified_inst = Institution(
        name="Verified Bank Rwanda",
        domain="verifiedbank.rw",
        contact_email="security@verifiedbank.rw",
        verification_token="bcs-verify-123456",
        domain_verified=True,
        approval_status="approved",
    )
    pending_inst = Institution(
        name="Pending Bank",
        domain="pendingbank.rw",
        contact_email="sec@pendingbank.rw",
        verification_token="bcs-verify-999999",
        domain_verified=False,
        approval_status="pending",
    )
    db.add_all([verified_inst, pending_inst])
    db.commit()
    verified_id = str(verified_inst.id)
    pending_id = str(pending_inst.id)
    db.close()

    def override_db():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    monkeypatch.setattr(
        "app.api.v1.institutions.run_sme_security_scan",
        lambda domain: SmeScanResult(
            domain=domain,
            score=25,
            grade="D",
            checks=(
                SecurityCheckItem(
                    id="spf_record",
                    label="SPF email spoofing protection",
                    passed=False,
                    detail="No SPF record detected.",
                    recommendation="Publish a v=spf1 TXT record.",
                ),
            ),
            root_txt_records=(),
            dmarc_txt_records=(),
            captured_headers={"server": "nginx"},
        ),
    )

    admin_user = CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user] = lambda: admin_user

    try:
        yield TestClient(app), verified_id, pending_id
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_unverified_institution_is_blocked_from_proof_scan(proof_env):
    client, _, pending_id = proof_env
    r = client.post(f"/api/v1/institutions/{pending_id}/security-scan")
    assert r.status_code == 403


def test_verified_institution_scan_returns_live_password_safe_proof(proof_env):
    client, verified_id, _ = proof_env
    r = client.post(f"/api/v1/institutions/{verified_id}/security-scan")
    assert r.status_code == 200
    body = r.json()
    proof = body["proof_of_impact"]
    assert proof is not None
    assert proof["consent_verified"] is True
    assert "HIGH RISK" in proof["dns_evidence"]["email_spoofing_verdict"]
    assert "strict-transport-security" in proof["http_evidence"]["missing_security_headers"]

    # Institution external scan NEVER leaks BeCyberSmart's own platform users table
    assert proof["exposed_users"] == []
    assert "director@verifiedbank.rw" not in r.text
    assert "SUPER_SECRET_HASH_DO_NOT_LEAK" not in r.text
    assert all("verifiedbank.rw" in t["table_name"] for t in proof["tables_summary"])


def test_institution_proof_pdf_and_admin_dns_override(proof_env):
    client, verified_id, pending_id = proof_env

    # Download Proof PDF for verified institution
    pdf_resp = client.get(f"/api/v1/institutions/{verified_id}/proof-of-impact/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"].startswith("application/pdf")
    assert pdf_resp.content.startswith(b"%PDF-")
    assert b"SUPER_SECRET_HASH_DO_NOT_LEAK" not in pdf_resp.content

    # System admin confirms off-band DNS verification on pending institution
    ov = client.post(f"/api/v1/institutions/{pending_id}/admin-verify-domain")
    assert ov.status_code == 200
    assert ov.json()["domain_verified"] is True

    # System admin can delete an institution cleanly
    deleted = client.post(f"/api/v1/institutions/{pending_id}/delete")
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "deleted"

    # Download Command Center Executive Proof PDF
    cc_pdf = client.get("/api/v1/command-center/report/pdf")
    assert cc_pdf.status_code == 200
    assert cc_pdf.headers["content-type"].startswith("application/pdf")
    assert cc_pdf.content.startswith(b"%PDF-")
