"""CISA KEV + OSV.dev SBOM Vulnerability Correlator (Wave 4 · w13-1).

Extracts the live project SBOM (PyPI from backend/requirements.txt and npm from
frontend/package.json) or accepts an external SBOM list, correlates packages
against OSV.dev advisories and the CISA Known Exploited Vulnerabilities (KEV)
catalog, and raises 24-hour SLA emergency alerts for any active exploit.
"""

from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

REPO_ROOT = Path(__file__).resolve().parents[3]
OSV_BATCH_URL = "https://api.osv.dev/v1/querybatch"
CISA_KEV_URL = (
    "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
)

# Curated offline KEV baseline for air-gapped / sovereign data-center deployments
_OFFLINE_KEV_BASELINE: dict[str, dict[str, str]] = {
    "CVE-2025-29927": {
        "vendor": "Vercel",
        "product": "Next.js",
        "name": "Next.js Middleware Authorization Bypass",
        "ransomware_use": "Unknown",
    },
    "CVE-2023-44487": {
        "vendor": "Multiple",
        "product": "HTTP/2 Protocol",
        "name": "HTTP/2 Rapid Reset DoS",
        "ransomware_use": "Unknown",
    },
    "CVE-2023-38545": {
        "vendor": "cURL",
        "product": "libcurl",
        "name": "SOCKS5 Heap Buffer Overflow",
        "ransomware_use": "Unknown",
    },
    "CVE-2024-21626": {
        "vendor": "OpenContainers",
        "product": "runc",
        "name": "Container Escape via File Descriptor Leak",
        "ransomware_use": "Unknown",
    },
    "CVE-2024-3094": {
        "vendor": "Tukaani",
        "product": "XZ Utils",
        "name": "XZ Utils Supply-Chain Backdoor",
        "ransomware_use": "Known",
    },
}

_KEV_CACHE: dict[str, Any] = {"fetched_at": 0.0, "catalog": dict(_OFFLINE_KEV_BASELINE)}
_KEV_TTL_SECONDS = 6 * 3600

_REQ_LINE_RE = re.compile(r"^\s*([A-Za-z0-9_.-]+)\s*==\s*([A-Za-z0-9_.*+-]+)")
_CVE_RE = re.compile(r"CVE-\d{4}-\d{4,7}", re.IGNORECASE)


@dataclass(slots=True)
class SbomComponent:
    ecosystem: str  # "PyPI" | "npm"
    name: str
    version: str


def extract_project_sbom(repo_root: Path | None = None) -> list[SbomComponent]:
    """Extract live pinned dependencies from backend/requirements.txt and frontend/package.json."""
    root = repo_root or REPO_ROOT
    components: list[SbomComponent] = []

    req_file = root / "backend" / "requirements.txt"
    if req_file.is_file():
        for line in req_file.read_text(encoding="utf-8").splitlines():
            clean = line.split("#", 1)[0].split(";", 1)[0].strip()
            m = _REQ_LINE_RE.match(clean)
            if m:
                components.append(
                    SbomComponent(ecosystem="PyPI", name=m.group(1), version=m.group(2))
                )

    pkg_file = root / "frontend" / "package.json"
    if pkg_file.is_file():
        try:
            pkg = json.loads(pkg_file.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pkg = {}
        for section in ("dependencies", "devDependencies"):
            deps = pkg.get(section, {})
            if not isinstance(deps, dict):
                continue
            for name, raw_ver in deps.items():
                ver = str(raw_ver).lstrip("^~>=< ").strip()
                if ver and ver[0].isdigit():
                    components.append(SbomComponent(ecosystem="npm", name=name, version=ver))

    return components


def load_cisa_kev(*, offline: bool = False, timeout: float = 5.0) -> tuple[dict[str, dict[str, str]], bool]:
    """Return (kev_map, live_fetched). Always includes the offline baseline."""
    if offline:
        return dict(_OFFLINE_KEV_BASELINE), False

    now = time.monotonic()
    if now - _KEV_CACHE["fetched_at"] < _KEV_TTL_SECONDS and len(_KEV_CACHE["catalog"]) > len(
        _OFFLINE_KEV_BASELINE
    ):
        return dict(_KEV_CACHE["catalog"]), True

    merged = dict(_OFFLINE_KEV_BASELINE)
    try:
        resp = httpx.get(CISA_KEV_URL, timeout=timeout)
        resp.raise_for_status()
        data = resp.json()
        for entry in data.get("vulnerabilities", []):
            cve = str(entry.get("cveID", "")).upper().strip()
            if cve:
                merged[cve] = {
                    "vendor": str(entry.get("vendorProject", "")),
                    "product": str(entry.get("product", "")),
                    "name": str(entry.get("vulnerabilityName", "")),
                    "ransomware_use": str(entry.get("knownRansomwareCampaignUse", "Unknown")),
                }
        _KEV_CACHE["fetched_at"] = now
        _KEV_CACHE["catalog"] = merged
        return merged, True
    except (httpx.HTTPError, ValueError):
        return merged, False


def query_osv_batch(
    components: list[SbomComponent],
    *,
    offline: bool = False,
    timeout: float = 6.0,
) -> tuple[list[dict[str, Any]], bool]:
    """Query OSV.dev batch API for a list of SBOM components."""
    if offline or not components:
        return [], False

    queries = [
        {
            "package": {"name": c.name, "ecosystem": c.ecosystem},
            "version": c.version,
        }
        for c in components
    ]
    try:
        resp = httpx.post(OSV_BATCH_URL, json={"queries": queries}, timeout=timeout)
        resp.raise_for_status()
        results = resp.json().get("results", [])
        advisories: list[dict[str, Any]] = []
        for comp, res in zip(components, results, strict=False):
            for vuln in res.get("vulns", []) or []:
                advisories.append(
                    {
                        "ecosystem": comp.ecosystem,
                        "package": comp.name,
                        "version": comp.version,
                        "id": str(vuln.get("id", "UNKNOWN")),
                        "aliases": list(vuln.get("aliases", []) or []),
                        "summary": str(vuln.get("summary") or vuln.get("details") or "")[:240],
                        "severity": _extract_severity(vuln),
                    }
                )
        return advisories, True
    except (httpx.HTTPError, ValueError):
        return [], False


def _extract_severity(vuln: dict[str, Any]) -> str:
    db_spec = vuln.get("database_specific") or {}
    sev = str(db_spec.get("severity", "")).upper()
    if sev in {"CRITICAL", "HIGH", "MEDIUM", "MODERATE", "LOW"}:
        return "MEDIUM" if sev == "MODERATE" else sev
    return "HIGH"


def _extract_cves(advisory: dict[str, Any]) -> list[str]:
    candidates = [str(advisory.get("id", ""))] + [str(a) for a in advisory.get("aliases", [])]
    found: list[str] = []
    for text in candidates:
        for match in _CVE_RE.findall(text):
            cve = match.upper()
            if cve not in found:
                found.append(cve)
    return found


def correlate_sbom_vulnerabilities(
    components: list[SbomComponent],
    *,
    offline: bool = False,
    injected_advisories: list[dict[str, Any]] | None = None,
    injected_kev: dict[str, dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Correlate SBOM components against OSV.dev + CISA KEV and compute 24h SLA alerts."""
    if injected_kev is not None:
        kev_map, kev_live = injected_kev, False
    else:
        kev_map, kev_live = load_cisa_kev(offline=offline)

    if injected_advisories is not None:
        advisories, osv_live = injected_advisories, False
    else:
        advisories, osv_live = query_osv_batch(components, offline=offline)

    now = datetime.now(UTC)
    findings: list[dict[str, Any]] = []
    kev_alerts: list[dict[str, Any]] = []

    sla_map = {"CRITICAL": 24, "HIGH": 72, "MEDIUM": 168, "LOW": 720}

    for adv in advisories:
        cves = _extract_cves(adv)
        matched_kev_cve = next((c for c in cves if c in kev_map), None)
        in_kev = matched_kev_cve is not None

        severity = "CRITICAL" if in_kev else str(adv.get("severity", "HIGH")).upper()
        sla_hours = 24 if in_kev else sla_map.get(severity, 168)
        deadline = (now + timedelta(hours=sla_hours)).isoformat()

        record: dict[str, Any] = {
            "advisory_id": adv.get("id", "UNKNOWN"),
            "cves": cves,
            "ecosystem": adv.get("ecosystem", "PyPI"),
            "package": adv.get("package", "unknown"),
            "version": adv.get("version", ""),
            "severity": severity,
            "in_cisa_kev": in_kev,
            "kev_details": kev_map[matched_kev_cve] if matched_kev_cve else None,
            "sla_hours": sla_hours,
            "sla_deadline_utc": deadline,
            "summary": adv.get("summary", ""),
            "action_required": (
                "EMERGENCY PATCH WITHIN 24 HOURS — Actively exploited in the wild (CISA KEV)."
                if in_kev
                else f"Remediate within {sla_hours}h SLA by upgrading to a patched release."
            ),
        }
        findings.append(record)
        if in_kev:
            kev_alerts.append(record)

    sev_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    findings.sort(key=lambda f: (0 if f["in_cisa_kev"] else 1, sev_rank.get(f["severity"], 9)))

    by_eco: dict[str, int] = {}
    for c in components:
        by_eco[c.ecosystem] = by_eco.get(c.ecosystem, 0) + 1

    return {
        "scanned_at": now.isoformat(),
        "sbom_summary": {
            "total_packages": len(components),
            "by_ecosystem": by_eco,
        },
        "sources": {
            "osv_live": osv_live,
            "cisa_kev_live": kev_live,
            "air_gapped_fallback": not (osv_live and kev_live),
        },
        "kev_24h_alert_count": len(kev_alerts),
        "total_vulnerabilities": len(findings),
        "kev_24h_alerts": kev_alerts,
        "findings": findings,
    }
