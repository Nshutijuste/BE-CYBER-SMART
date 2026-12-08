"""Week 15 verification tests (w15-1..w15-6): Active Safeguards, Dev Advisor, Zero-PII Feedback & Encrypted Sync."""

from __future__ import annotations

import hashlib
import json
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from app.api.auth_deps import CurrentUser, csrf_protect, get_current_user
from app.core.permissions import permissions_for
from app.main import app
from app.services.extension_feedback_sync import (
    _ENCRYPTED_SYNC_STORE,
    reset_extension_w15_state,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
EXTENSION_DIR = REPO_ROOT / "extension"
_client = TestClient(app)


def test_zero_pii_feedback_validation_and_retraining_hook() -> None:
    reset_extension_w15_state()
    dom_hash = hashlib.sha256(b"mtn-momo-verify.xyz").hexdigest()

    # 1. Valid zero-PII feedback accepted
    resp = _client.post(
        "/api/v1/extension/feedback",
        json={
            "domain_hash": dom_hash,
            "verdict_feedback": "confirmed_threat",
            "signal_kinds": ["form_action_hijack", "clipboard_hijack_detected"],
            "feature_vector": {
                "risk_score": 88,
                "has_punycode": 1,
                "has_cross_origin_form": 1,
                "missing_sri_count": 2,
                "http_downgrade": 0,
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["accepted"] is True
    assert data["zero_pii_verified"] is True
    assert 0.0 <= data["anomaly_score"] <= 1.0
    assert data["domain_aggregate"]["confirmed_threat"] == 1

    # 2. Reject accidental PII in signal_kinds (email address)
    r_pii = _client.post(
        "/api/v1/extension/feedback",
        json={
            "domain_hash": dom_hash,
            "verdict_feedback": "false_positive",
            "signal_kinds": ["user@example.com"],
            "feature_vector": {"risk_score": 10},
        },
    )
    assert r_pii.status_code == 422

    # 3. Reject non-SHA256 raw domain string
    r_raw = _client.post(
        "/api/v1/extension/feedback",
        json={
            "domain_hash": "not-a-sha256-hash" + "x" * 47,
            "verdict_feedback": "confirmed_threat",
            "signal_kinds": ["form_action_hijack"],
            "feature_vector": {"risk_score": 80},
        },
    )
    assert r_raw.status_code == 422

    # 4. Feed 12+ samples to verify Isolation Forest readiness & stats endpoint
    for idx in range(12):
        h = hashlib.sha256(f"site-{idx}.rw".encode()).hexdigest()
        r_loop = _client.post(
            "/api/v1/extension/feedback",
            json={
                "domain_hash": h,
                "verdict_feedback": "false_positive" if idx % 2 == 0 else "confirmed_threat",
                "signal_kinds": ["missing_sri"],
                "feature_vector": {"risk_score": float(10 + idx * 5), "missing_sri_count": float(idx % 3)},
            },
        )
        assert r_loop.status_code == 200

    stats = _client.get("/api/v1/extension/feedback/stats").json()
    assert stats["samples_buffered"] >= 13
    assert stats["isolation_forest_ready"] is True


def test_encrypted_cross_device_sync_roundtrip_and_isolation() -> None:
    reset_extension_w15_state()
    user_a = CurrentUser(
        id=uuid.uuid4(),
        role="subscriber",
        permissions=permissions_for("subscriber"),
        mfa_verified=True,
    )
    user_b = CurrentUser(
        id=uuid.uuid4(),
        role="subscriber",
        permissions=permissions_for("subscriber"),
        mfa_verified=True,
    )

    app.dependency_overrides[get_current_user] = lambda: user_a
    app.dependency_overrides[csrf_protect] = lambda: None
    try:
        save_resp = _client.put(
            "/api/v1/extension/sync",
            json={
                "language": "rw",
                "protectionEnabled": True,
                "strictHttpsWarn": True,
                "trustedDomains": ["irembo.gov.rw", "bk.rw"],
            },
        )
        assert save_resp.status_code == 200
        saved = save_resp.json()
        assert saved["synced"] is True
        assert saved["encrypted"] is True
        assert saved["cipher"] == "AES-256-GCM"

        # Verify at-rest ciphertext does NOT leak plaintext domain names
        stored_entry = _ENCRYPTED_SYNC_STORE[str(user_a.id)]
        assert stored_entry["ciphertext"].startswith("v1.")
        assert "irembo.gov.rw" not in stored_entry["ciphertext"]
        assert "bk.rw" not in stored_entry["ciphertext"]

        # User A decrypts their own profile cleanly
        load_a = _client.get("/api/v1/extension/sync")
        assert load_a.status_code == 200
        a_data = load_a.json()
        assert a_data["found"] is True
        assert a_data["profile"]["language"] == "rw"
        assert a_data["profile"]["trustedDomains"] == ["irembo.gov.rw", "bk.rw"]

        # User B does not see User A's profile
        app.dependency_overrides[get_current_user] = lambda: user_b
        load_b = _client.get("/api/v1/extension/sync")
        assert load_b.status_code == 200
        assert load_b.json()["found"] is False
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        app.dependency_overrides.pop(csrf_protect, None)


def test_week15_extension_guards_registered_and_safe() -> None:
    manifest = json.loads((EXTENSION_DIR / "manifest.json").read_text(encoding="utf-8"))
    content_js = manifest["content_scripts"][0]["js"]

    required_content_scripts = [
        "src/guards/eskimmingGuard.js",
        "src/guards/clipboardKeyloggerGuard.js",
        "src/guards/devAdvisor.js",
        "src/content/holdOverlay.js",
        "src/content/content.js",
    ]
    for rel in required_content_scripts:
        assert rel in content_js, f"Missing {rel} in manifest content_scripts"
        assert (EXTENSION_DIR / rel).exists(), f"File missing: {rel}"

    # Download & Extension Auditor exists and is imported by service_worker.js
    dl_guard = EXTENSION_DIR / "src" / "guards" / "downloadAndExtGuard.js"
    assert dl_guard.exists()
    sw_src = (EXTENSION_DIR / "src" / "background" / "service_worker.js").read_text(encoding="utf-8")
    assert "downloadAndExtGuard.js" in sw_src
    assert "BCS_FORCE_LOGOUT" in sw_src
    assert "BCS_AUDIT_EXTENSIONS" in sw_src
    assert "BCS_GET_DEV_ADVISORY" in sw_src

    # Zero unsafe JS sinks across all extension files
    for js_file in EXTENSION_DIR.rglob("*.js"):
        src = js_file.read_text(encoding="utf-8")
        assert "eval(" not in src, f"Unsafe eval() in {js_file}"
        assert "new Function(" not in src, f"Unsafe new Function() in {js_file}"
        assert ".innerHTML" not in src, f"Unsafe innerHTML in {js_file}"
