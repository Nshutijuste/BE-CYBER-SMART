from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.api.auth_deps import CurrentUser, get_current_user
from app.core.permissions import permissions_for
from app.main import app
from app.services.sbom_correlator import (
    SbomComponent,
    correlate_sbom_vulnerabilities,
    extract_project_sbom,
)


def test_extract_project_sbom_reads_backend_and_frontend() -> None:
    components = extract_project_sbom()
    ecosystems = {c.ecosystem for c in components}
    names = {c.name.lower() for c in components}
    assert "PyPI" in ecosystems
    assert "npm" in ecosystems
    assert "fastapi" in names
    assert "next" in names
    assert len(components) >= 20


def test_cisa_kev_match_triggers_critical_24h_sla_alert() -> None:
    components = [
        SbomComponent(ecosystem="npm", name="next", version="14.2.0"),
        SbomComponent(ecosystem="PyPI", name="fastapi", version="0.162.0"),
    ]
    advisories = [
        {
            "ecosystem": "npm",
            "package": "next",
            "version": "14.2.0",
            "id": "GHSA-f82v-jwr5-mffw",
            "aliases": ["CVE-2025-29927"],
            "summary": "Next.js middleware authorization bypass",
            "severity": "HIGH",
        },
        {
            "ecosystem": "PyPI",
            "package": "fastapi",
            "version": "0.162.0",
            "id": "PYSEC-2026-0001",
            "aliases": ["CVE-2026-99999"],
            "summary": "Hypothetical medium advisory",
            "severity": "MEDIUM",
        },
    ]

    result = correlate_sbom_vulnerabilities(
        components,
        offline=True,
        injected_advisories=advisories,
    )
    assert result["kev_24h_alert_count"] == 1
    assert result["total_vulnerabilities"] == 2

    kev_alert = result["kev_24h_alerts"][0]
    assert kev_alert["in_cisa_kev"] is True
    assert kev_alert["severity"] == "CRITICAL"
    assert kev_alert["sla_hours"] == 24
    assert "24 HOURS" in kev_alert["action_required"]
    assert kev_alert["kev_details"]["product"] == "Next.js"

    # KEV alert must sort first; non-KEV MEDIUM gets 168h (7d) SLA
    assert result["findings"][0]["in_cisa_kev"] is True
    assert result["findings"][1]["in_cisa_kev"] is False
    assert result["findings"][1]["sla_hours"] == 168


def test_sbom_scan_endpoints_rbac_and_offline_mode() -> None:
    client = TestClient(app)

    # Unauthenticated -> 401
    assert client.get("/api/v1/command-center/sbom-scan?offline=true").status_code == 401

    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    try:
        res = client.get("/api/v1/command-center/sbom-scan?offline=true")
        assert res.status_code == 200
        body = res.json()
        assert body["sbom_summary"]["total_packages"] >= 20
        assert body["sources"]["air_gapped_fallback"] is True

        custom = client.post(
            "/api/v1/command-center/sbom-scan",
            json={
                "packages": [{"ecosystem": "PyPI", "name": "fastapi", "version": "0.162.0"}],
                "offline": True,
            },
        )
        assert custom.status_code == 200
        assert custom.json()["sbom_summary"]["total_packages"] == 1
    finally:
        app.dependency_overrides.clear()
