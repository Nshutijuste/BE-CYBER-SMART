"""Wave 7 verification tests: HTTP Security Headers, Bank/Gov Posture, SIEM CEF Export & Infra Audit."""

from __future__ import annotations

import hashlib
import uuid
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.core.permissions import permissions_for
from app.db.base import Base
from app.db.models.audit_entry import AuditEntry
from app.db.session import get_db
from app.main import app

REPO_ROOT = Path(__file__).resolve().parents[2]
_client = TestClient(app)


def _seed_audit_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    h0 = "0" * 64
    h1 = hashlib.sha256(b"entry-1").hexdigest()
    h2 = hashlib.sha256(b"entry-2").hexdigest()
    db.add_all(
        [
            AuditEntry(action="auth.login_success", details={}, prev_hash=h0, entry_hash=h1),
            AuditEntry(action="admin.user_delete", details={}, prev_hash=h1, entry_hash=h2),
        ]
    )
    db.commit()
    db.close()

    def _override_db():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    return _override_db


def test_security_headers_and_no_store_on_sensitive_paths() -> None:
    resp = _client.get("/api/v1/hardening/release-manifest")
    assert resp.status_code == 200
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert "default-src 'none'" in (resp.headers.get("Content-Security-Policy") or "")

    manifest = resp.json()
    assert manifest["waves_completed"] == 7
    assert manifest["release_version"] == "1.0.0"
    assert "desktop_guard" in manifest["components"]
    assert "mobile_app" in manifest["components"]
    assert "browser_extension" in manifest["components"]

    # Sensitive auth endpoint gets Cache-Control: no-store
    auth_resp = _client.get("/api/v1/me")
    assert auth_resp.headers.get("Cache-Control") == "no-store"


def test_hardening_posture_and_siem_cef_export_require_mfa_admin() -> None:
    override_db = _seed_audit_db()
    admin_mfa = CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    admin_no_mfa = CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=False,
    )

    app.dependency_overrides[get_db] = override_db
    try:
        # 1. Blocked without MFA
        app.dependency_overrides[get_current_user] = lambda: admin_no_mfa
        r_no_mfa = _client.get("/api/v1/hardening/posture")
        assert r_no_mfa.status_code == 403

        # 2. Allowed with MFA-verified system_admin
        app.dependency_overrides[get_current_user] = lambda: admin_mfa
        r_posture = _client.get("/api/v1/hardening/posture")
        assert r_posture.status_code == 200
        posture = r_posture.json()
        assert posture["audit_chain_verified"] is True
        assert posture["audit_records_total"] == 2
        assert 0 <= posture["posture_score"] <= 100
        assert any("058/2021" in fw for fw in posture["compliance_frameworks"])

        # 3. SIEM CEF export
        r_cef = _client.get("/api/v1/hardening/siem-export?fmt=cef&limit=10")
        assert r_cef.status_code == 200
        assert r_cef.headers.get("Cache-Control") == "no-store"
        cef = r_cef.json()
        assert cef["format"] == "cef"
        assert cef["count"] == 2
        assert all(line.startswith("CEF:0|BeCyberSmart|Platform|1.0.0|") for line in cef["records"])

        # 4. SIEM JSON export
        r_json = _client.get("/api/v1/hardening/siem-export?fmt=json&limit=10")
        assert r_json.status_code == 200
        assert r_json.json()["count"] == 2
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_wave7_production_hardening_infra_files() -> None:
    hardening_dir = REPO_ROOT / "infra" / "hardening"
    compose = (hardening_dir / "docker-compose.prod.yml").read_text(encoding="utf-8")
    assert "read_only: true" in compose
    assert "cap_drop:" in compose
    assert "no-new-privileges:true" in compose
    assert "internal: true" in compose

    nginx = (hardening_dir / "nginx-tls.conf").read_text(encoding="utf-8")
    assert "TLSv1.3" in nginx
    assert "Strict-Transport-Security" in nginx
    assert "limit_req_zone" in nginx

    dockerfile = (hardening_dir / "Dockerfile.backend").read_text(encoding="utf-8")
    assert "USER bcs:bcs" in dockerfile
    assert "HEALTHCHECK" in dockerfile

    runbook = (REPO_ROOT / "docs" / "BANK_GOV_DEPLOYMENT_RUNBOOK.md").read_text(encoding="utf-8")
    assert "058/2021" in runbook
    assert "BNR" in runbook
