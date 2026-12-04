from __future__ import annotations

import socket

from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.services import link_number_checker

client = TestClient(app)


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://127.0.0.1:8001/health",
        "http://localhost:3000",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1/internal",
        "file:///etc/passwd",
        "javascript:alert(1)",
    ],
)
def test_ssrf_blocks_internal_and_unsafe_targets(monkeypatch, bad_url: str) -> None:
    called = False

    def _fail_if_called(*args, **kwargs):
        nonlocal called
        called = True
        raise AssertionError("VirusTotal must not be called for SSRF-blocked targets")

    monkeypatch.setattr(link_number_checker, "lookup_virustotal_url", _fail_if_called)

    resp = client.post("/api/v1/detect/link", json={"url": bad_url, "language": "en"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["ssrf_blocked"] is True
    assert data["blocked_reason"]
    assert data["risk_level"] == "high"
    assert data["virustotal"]["status"] == "skipped"
    assert called is False


def test_ssrf_blocks_dns_rebinding_to_private_ip(monkeypatch) -> None:
    def _fake_getaddrinfo(host, port, proto=0):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("192.168.1.50", 80))]

    monkeypatch.setattr(socket, "getaddrinfo", _fake_getaddrinfo)
    resp = client.post("/api/v1/detect/link", json={"url": "https://evil-rebind.example.com", "language": "en"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["ssrf_blocked"] is True
    assert "192.168.1.50" in (data["blocked_reason"] or "")


def test_detect_lookalike_link_and_virustotal_gui_link(monkeypatch) -> None:
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **kw: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 80))],
    )
    monkeypatch.setattr(
        link_number_checker,
        "lookup_virustotal_url",
        lambda url: link_number_checker.VirusTotalSummary(
            status="live",
            gui_url="https://www.virustotal.com/gui/url/test123",
            malicious=4,
            suspicious=1,
            harmless=60,
            undetected=10,
        ),
    )

    resp = client.post(
        "/api/v1/detect/link",
        json={"url": "http://mtn-momo-verify.xyz/login", "language": "en"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["ssrf_blocked"] is False
    assert data["risk_level"] == "high"
    assert data["risk_score"] >= 80
    signal_ids = {s["id"] for s in data["signals"]}
    assert "brand_lookalike" in signal_ids
    assert "suspicious_tld" in signal_ids
    assert "virustotal_flagged" in signal_ids
    assert data["virustotal"]["malicious"] == 4
    assert data["virustotal"]["gui_url"] == "https://www.virustotal.com/gui/url/test123"


def test_detect_trusted_rwanda_shortcode() -> None:
    resp = client.post("/api/v1/detect/number", json={"number": "166", "language": "rw"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["number_type"] == "rw_shortcode"
    assert data["risk_level"] == "low"
    assert "RIB" in data["carrier_or_region"]


def test_detect_ussd_and_international_scam_context() -> None:
    resp = client.post(
        "/api/v1/detect/number",
        json={
            "number": "+2348012345678",
            "context": "Said I won a prize and asked for my PIN 4321",
            "language": "en",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["number_type"] == "international"
    assert data["risk_level"] == "high"
    assert "pin" in data["redacted_secrets"]
    signal_ids = {s["id"] for s in data["signals"]}
    assert "international_number" in signal_ids
    assert "context_secret_request" in signal_ids
