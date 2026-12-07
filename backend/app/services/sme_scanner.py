"""SSRF-safe passive SME security posture scan (verified institution domains only)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

import httpx

from app.services.domain_proof import default_txt_lookup
from app.services.link_number_checker import validate_url_ssrf_safe


@dataclass(frozen=True)
class SecurityCheckItem:
    id: str
    label: str
    passed: bool
    detail: str
    recommendation: str


@dataclass(frozen=True)
class SmeScanResult:
    domain: str
    score: int
    grade: str
    checks: tuple[SecurityCheckItem, ...]
    root_txt_records: tuple[str, ...] = ()
    dmarc_txt_records: tuple[str, ...] = ()
    captured_headers: dict[str, str] | None = None


def _default_https_headers(domain: str) -> dict[str, str]:
    url = f"https://{domain}"
    _, _, blocked = validate_url_ssrf_safe(url)
    if blocked:
        return {}
    try:
        with httpx.Client(timeout=4.0, follow_redirects=False) as client:
            resp = client.head(url)
        return {k.lower(): v for k, v in resp.headers.items()}
    except (httpx.HTTPError, ValueError, OSError):
        return {}


def run_sme_security_scan(
    domain: str,
    *,
    txt_lookup: Callable[[str], list[str]] | None = None,
    header_lookup: Callable[[str], dict[str, str]] | None = None,
) -> SmeScanResult:
    """Run passive DNS (SPF/DMARC) and HTTPS security-header checks for a verified domain."""
    txt = txt_lookup or default_txt_lookup
    hdrs_fn = header_lookup or _default_https_headers

    checks: list[SecurityCheckItem] = []

    # 1. SPF check
    root_txt_list = list(txt(domain))
    root_txt = " ".join(root_txt_list).lower()
    has_spf = "v=spf1" in root_txt
    checks.append(
        SecurityCheckItem(
            id="spf_record",
            label="SPF email spoofing protection",
            passed=has_spf,
            detail="SPF record found (v=spf1)." if has_spf else "No SPF record detected on root domain.",
            recommendation="Publish a v=spf1 TXT record to block unauthorized mail servers.",
        )
    )

    # 2. DMARC check
    dmarc_txt_list = list(txt(f"_dmarc.{domain}"))
    dmarc_txt = " ".join(dmarc_txt_list).lower()
    has_dmarc = "v=dmarc1" in dmarc_txt
    checks.append(
        SecurityCheckItem(
            id="dmarc_record",
            label="DMARC domain alignment policy",
            passed=has_dmarc,
            detail="DMARC policy found (v=DMARC1)." if has_dmarc else "No _dmarc TXT record detected.",
            recommendation="Add _dmarc.<domain> TXT with v=DMARC1; p=quarantine or p=reject.",
        )
    )

    # 3. HTTPS + HSTS check
    headers = hdrs_fn(domain)
    has_https = len(headers) > 0
    has_hsts = "strict-transport-security" in headers
    checks.append(
        SecurityCheckItem(
            id="https_hsts",
            label="HTTPS & HSTS transport security",
            passed=has_https and has_hsts,
            detail=(
                "HTTPS reachable with HSTS enabled."
                if has_https and has_hsts
                else "HTTPS reachable without HSTS."
                if has_https
                else "HTTPS endpoint not reachable during passive check."
            ),
            recommendation="Serve all pages over HTTPS and enable Strict-Transport-Security.",
        )
    )

    # 4. X-Content-Type-Options
    has_nosniff = headers.get("x-content-type-options", "").lower() == "nosniff"
    checks.append(
        SecurityCheckItem(
            id="nosniff_header",
            label="MIME-sniffing protection header",
            passed=has_nosniff,
            detail="X-Content-Type-Options: nosniff present." if has_nosniff else "Missing X-Content-Type-Options: nosniff.",
            recommendation="Add X-Content-Type-Options: nosniff on web responses.",
        )
    )

    passed_count = sum(1 for c in checks if c.passed)
    score = int((passed_count / len(checks)) * 100)
    grade = "A" if score >= 90 else "B" if score >= 75 else "C" if score >= 50 else "D"
    return SmeScanResult(
        domain=domain,
        score=score,
        grade=grade,
        checks=tuple(checks),
        root_txt_records=tuple(root_txt_list),
        dmarc_txt_records=tuple(dmarc_txt_list),
        captured_headers=dict(headers),
    )
