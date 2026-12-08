"""Wave 6 verification tests: Unified Desktop Guard & Mobile App APIs + Tauri/Expo config audit."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.services.client_registry import reset_client_registry

REPO_ROOT = Path(__file__).resolve().parents[2]
DESKTOP_DIR = REPO_ROOT / "desktop-guard"
MOBILE_DIR = REPO_ROOT / "mobile-app"
_client = TestClient(app)


def test_client_heartbeats_and_fleet_summary() -> None:
    reset_client_registry()

    devices = [
        ("desktop-1", "desktop_guard", "linux", 3),
        ("mobile-1", "mobile_app", "android", 5),
        ("ext-1", "browser_extension", "chrome", 2),
    ]
    for seed, platform, os_family, blocked in devices:
        h = hashlib.sha256(seed.encode()).hexdigest()
        r = _client.post(
            "/api/v1/clients/heartbeat",
            json={
                "device_hash": h,
                "platform": platform,
                "os_family": os_family,
                "app_version": "1.0.0",
                "protection_enabled": True,
                "blocked_today": blocked,
            },
        )
        assert r.status_code == 200
        assert r.json()["accepted"] is True
        assert r.json()["zero_pii_verified"] is True

    # Reject non-SHA256 raw device identifier
    r_bad = _client.post(
        "/api/v1/clients/heartbeat",
        json={
            "device_hash": "my-laptop-hostname" + "x" * 46,
            "platform": "desktop_guard",
            "os_family": "linux",
        },
    )
    assert r_bad.status_code == 422

    summary = _client.get("/api/v1/clients/fleet-summary").json()
    assert summary["total_devices"] == 3
    assert summary["protected_devices"] == 3
    assert summary["total_blocked_today"] == 10
    assert summary["by_platform"] == {
        "browser_extension": 1,
        "desktop_guard": 1,
        "mobile_app": 1,
    }


def test_file_hash_reputation_eicar_double_ext_and_clean() -> None:
    eicar_hash = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"
    clean_hash = hashlib.sha256(b"%PDF-1.7 harmless").hexdigest()

    # 1. EICAR test signature
    r_eicar = _client.post(
        "/api/v1/clients/file-hash-check",
        json={"sha256": eicar_hash, "filename": "eicar.txt", "size_bytes": 68},
    )
    assert r_eicar.status_code == 200
    assert r_eicar.json()["verdict"] == "malicious"
    assert r_eicar.json()["risk_score"] == 100

    # 2. Double-extension lure
    r_dbl = _client.post(
        "/api/v1/clients/file-hash-check",
        json={"sha256": clean_hash, "filename": "Invoice_RRA.pdf.exe", "size_bytes": 4096},
    )
    assert r_dbl.status_code == 200
    assert r_dbl.json()["verdict"] == "malicious"
    assert r_dbl.json()["risk_score"] >= 90

    # 3. Clean PDF
    r_clean = _client.post(
        "/api/v1/clients/file-hash-check",
        json={"sha256": clean_hash, "filename": "report.pdf", "size_bytes": 2048},
    )
    assert r_clean.status_code == 200
    assert r_clean.json()["verdict"] == "clean"
    assert r_clean.json()["risk_level"] == "low"


def test_wave6_desktop_and_mobile_configs_and_static_safety() -> None:
    # Desktop Guard Tauri config & strict CSP
    tauri_conf = json.loads((DESKTOP_DIR / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))
    assert tauri_conf["identifier"] == "rw.becybersmart.desktopguard"
    csp = tauri_conf["app"]["security"]["csp"]
    assert "default-src 'self'" in csp
    assert "unsafe-eval" not in csp

    ui_js = (DESKTOP_DIR / "ui" / "app.js").read_text(encoding="utf-8")
    assert "eval(" not in ui_js
    assert ".innerHTML" not in ui_js

    # Mobile App Expo config & core screens/services
    expo_conf = json.loads((MOBILE_DIR / "app.json").read_text(encoding="utf-8"))
    assert expo_conf["expo"]["android"]["package"] == "rw.becybersmart.safeguard"
    assert expo_conf["expo"]["ios"]["bundleIdentifier"] == "rw.becybersmart.safeguard"
    for rel in [
        "App.tsx",
        "src/i18n/translations.ts",
        "src/services/offlineGuard.ts",
        "src/services/api.ts",
        "src/screens/HomeScreen.tsx",
        "src/screens/ReportScreen.tsx",
    ]:
        p = MOBILE_DIR / rel
        assert p.exists(), f"Missing mobile file: {rel}"
        assert "eval(" not in p.read_text(encoding="utf-8")
