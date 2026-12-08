"""Week 14 verification tests (w14-6): MV3 Extension Threat-Intel Proxy, Signed Blocklist & Manifest Audit."""

from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.db.base import Base
from app.db.models.institution import BrandImpersonationAlert, Institution
from app.db.session import get_db
from app.main import app
from app.services.extension_threat_proxy import clear_threat_proxy_cache

REPO_ROOT = Path(__file__).resolve().parents[2]
EXTENSION_DIR = REPO_ROOT / "extension"
_client = TestClient(app)


def test_extension_health() -> None:
    resp = _client.get("/api/v1/extension/health?client_version=1.0.0")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["extension_api"] == "v1"
    assert data["client_version"] == "1.0.0"


def test_extension_check_url_malicious_safe_cache_and_ssrf() -> None:
    clear_threat_proxy_cache()

    # 1. Baseline malicious domain
    r_bad = _client.post(
        "/api/v1/extension/check-url",
        json={"url": "https://mtn-momo-verify.xyz/login", "enable_upstream": False},
    )
    assert r_bad.status_code == 200
    bad = r_bad.json()
    assert bad["verdict"] == "malicious"
    assert bad["risk_level"] == "high"
    assert bad["risk_score"] >= 70
    assert bad["cached"] is False

    # 2. Second request hits TTL cache
    r_cached = _client.post(
        "/api/v1/extension/check-url",
        json={"url": "https://mtn-momo-verify.xyz/login", "enable_upstream": False},
    )
    assert r_cached.status_code == 200
    assert r_cached.json()["cached"] is True

    # 3. Suspicious punycode + brand keyword on risky TLD
    r_puny = _client.post(
        "/api/v1/extension/check-url",
        json={"url": "https://xn--irembo-rw.top/verify", "enable_upstream": False},
    )
    assert r_puny.status_code == 200
    puny = r_puny.json()
    assert puny["risk_score"] >= 45
    assert puny["verdict"] in ("suspicious", "malicious")

    # 4. Safe URL
    r_safe = _client.post(
        "/api/v1/extension/check-url",
        json={"url": "https://irembo.gov.rw/", "enable_upstream": False},
    )
    assert r_safe.status_code == 200
    safe = r_safe.json()
    assert safe["verdict"] == "safe"
    assert safe["risk_level"] == "low"

    # 5. SSRF private/loopback target is blocked from upstream probing
    r_ssrf = _client.post(
        "/api/v1/extension/check-url",
        json={"url": "http://127.0.0.1:8001/admin", "enable_upstream": True},
    )
    assert r_ssrf.status_code == 200
    ssrf = r_ssrf.json()
    assert ssrf["ssrf_blocked"] is True
    assert ssrf["sources"].get("ssrf_guard") == "blocked_private_target"


def test_extension_signed_delta_blocklist_includes_live_impersonation_alerts() -> None:
    # Use isolated in-memory SQLite DB to verify live BrandImpersonationAlert delta sync
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    def _override_db():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    test_domain = "fake-bk-rw-portal.xyz"
    db = Session()
    inst = Institution(
        name="Test Bank RW W14",
        domain="testbank-w14.rw",
        contact_email="sec@testbank-w14.rw",
        verification_token="w14-test-token",
        domain_verified=True,
        approval_status="approved",
    )
    db.add(inst)
    db.flush()
    alert = BrandImpersonationAlert(
        institution_id=inst.id,
        channel="web",
        suspected_indicator=f"https://{test_domain}/login",
        status="open",
        notes="Seeded for w14-6 signed blocklist verification",
    )
    db.add(alert)
    db.commit()
    db.close()

    app.dependency_overrides[get_db] = _override_db
    try:
        resp = _client.get("/api/v1/extension/blocklist")
        assert resp.status_code == 200
        data = resp.json()
        assert data["signature_alg"] == "HMAC-SHA256"
        assert data["count"] == len(data["domains"]) == len(data["dnr_rules"])
        assert test_domain in data["domains"]
        assert "mtn-momo-verify.xyz" in data["domains"]

        # Verify HMAC-SHA256 signature matches canonical payload
        canonical = json.dumps(
            {"version": data["version"], "domains": data["domains"]},
            separators=(",", ":"),
        ).encode("utf-8")
        expected_sig = hmac.new(
            get_settings().hmac_secret.get_secret_value().encode("utf-8"),
            canonical,
            hashlib.sha256,
        ).hexdigest()
        assert hmac.compare_digest(data["signature"], expected_sig)

        # Verify MV3 DNR rule structure
        first_rule = data["dnr_rules"][0]
        assert first_rule["action"]["type"] == "block"
        assert first_rule["condition"]["urlFilter"].startswith("||")
        assert "main_frame" in first_rule["condition"]["resourceTypes"]
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_mv3_extension_manifest_csp_and_static_safety() -> None:
    manifest_path = EXTENSION_DIR / "manifest.json"
    assert manifest_path.exists(), "extension/manifest.json missing"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    assert manifest["manifest_version"] == 3
    csp = manifest["content_security_policy"]["extension_pages"]
    assert "script-src 'self'" in csp
    assert "object-src 'self'" in csp
    assert "unsafe-eval" not in csp
    assert "unsafe-inline" not in csp
    assert "gecko" in manifest["browser_specific_settings"]

    # Verify all referenced files exist
    for icon_rel in manifest["icons"].values():
        assert (EXTENSION_DIR / icon_rel).exists(), f"Missing icon: {icon_rel}"
    assert (EXTENSION_DIR / manifest["action"]["default_popup"]).exists()
    assert (EXTENSION_DIR / manifest["options_page"]).exists()
    assert (EXTENSION_DIR / manifest["background"]["service_worker"]).exists()
    for cs in manifest["content_scripts"]:
        for js_rel in cs["js"]:
            assert (EXTENSION_DIR / js_rel).exists(), f"Missing content script: {js_rel}"

    # Verify baseline DNR rules JSON
    rules_path = EXTENSION_DIR / "rules" / "baseline_rules.json"
    rules = json.loads(rules_path.read_text(encoding="utf-8"))
    assert isinstance(rules, list) and len(rules) >= 3
    for r in rules:
        assert r["action"]["type"] == "block"

    # Static check: no eval(), new Function(), or innerHTML assignments in extension JS
    for js_file in EXTENSION_DIR.rglob("*.js"):
        src = js_file.read_text(encoding="utf-8")
        assert "eval(" not in src, f"Unsafe eval() in {js_file}"
        assert "new Function(" not in src, f"Unsafe new Function() in {js_file}"
        assert ".innerHTML" not in src, f"Unsafe innerHTML in {js_file}"
