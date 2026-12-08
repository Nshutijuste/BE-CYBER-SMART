"""SSRF-safe passive SME security posture scan (verified institution domains only)."""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass

import dns.exception
import dns.resolver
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
class SiteProbeResult:
    reachable: bool = False
    http_status: int | None = None
    final_url: str = ""
    headers: dict[str, str] | None = None
    page_title: str = ""
    meta_description: str = ""


@dataclass(frozen=True)
class SmeScanResult:
    domain: str
    score: int
    grade: str
    checks: tuple[SecurityCheckItem, ...]
    root_txt_records: tuple[str, ...] = ()
    dmarc_txt_records: tuple[str, ...] = ()
    resolved_ips: tuple[str, ...] = ()
    mx_records: tuple[str, ...] = ()
    captured_headers: dict[str, str] | None = None
    http_status: int | None = None
    final_url: str = ""
    page_title: str = ""
    meta_description: str = ""


def _default_a_lookup(domain: str) -> list[str]:
    ips: list[str] = []
    for rtype in ("A", "AAAA"):
        try:
            answers = dns.resolver.resolve(domain, rtype, lifetime=3.0)
            for ans in answers:
                ips.append(ans.to_text())
        except (dns.exception.DNSException, OSError):
            continue
    return ips


def _default_mx_lookup(domain: str) -> list[str]:
    try:
        answers = dns.resolver.resolve(domain, "MX", lifetime=3.0)
        return [ans.to_text() for ans in answers]
    except (dns.exception.DNSException, OSError):
        return []


def _extract_html_meta(html: str) -> tuple[str, str]:
    title_match = re.search(r"<title[^>]*>(.*?)</title>", html, flags=re.IGNORECASE | re.DOTALL)
    title = re.sub(r"\s+", " ", title_match.group(1)).strip()[:160] if title_match else ""
    desc_match = re.search(
        r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']',
        html,
        flags=re.IGNORECASE,
    )
    if not desc_match:
        desc_match = re.search(
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']description["\']',
            html,
            flags=re.IGNORECASE,
        )
    desc = re.sub(r"\s+", " ", desc_match.group(1)).strip()[:280] if desc_match else ""
    return title, desc


def _default_site_probe(domain: str) -> SiteProbeResult:
    url = f"https://{domain}"
    _, _, blocked = validate_url_ssrf_safe(url)
    if blocked:
        return SiteProbeResult(reachable=False, final_url=url)
    try:
        with httpx.Client(
            timeout=5.0,
            follow_redirects=True,
            max_redirects=3,
            headers={"User-Agent": "BeCyberSmart-PassiveVerifier/1.0"},
        ) as client:
            resp = client.get(url)
        headers = {k.lower(): v for k, v in resp.headers.items()}
        title, desc = ("", "")
        if "text/html" in headers.get("content-type", "").lower():
            title, desc = _extract_html_meta(resp.text[:24000])
        return SiteProbeResult(
            reachable=True,
            http_status=resp.status_code,
            final_url=str(resp.url),
            headers=headers,
            page_title=title,
            meta_description=desc,
        )
    except (httpx.HTTPError, ValueError, OSError):
        return SiteProbeResult(reachable=False, final_url=url)


def _default_https_headers(domain: str) -> dict[str, str]:
    probe = _default_site_probe(domain)
    return probe.headers or {}


_ORIGINAL_DEFAULT_HTTPS_HEADERS = _default_https_headers


def run_sme_security_scan(
    domain: str,
    *,
    txt_lookup: Callable[[str], list[str]] | None = None,
    header_lookup: Callable[[str], dict[str, str]] | None = None,
    a_lookup: Callable[[str], list[str]] | None = None,
    mx_lookup: Callable[[str], list[str]] | None = None,
    site_probe: Callable[[str], SiteProbeResult] | None = None,
) -> SmeScanResult:
    """Run passive DNS (A/AAAA/MX/SPF/DMARC) and HTTPS security-header checks for a verified domain."""
    txt = txt_lookup or default_txt_lookup
    ip_fn = a_lookup or _default_a_lookup
    mx_fn = mx_lookup or _default_mx_lookup

    checks: list[SecurityCheckItem] = []

    # 0. Live DNS A/AAAA & MX verification proof
    resolved_ips = list(ip_fn(domain)) if a_lookup or txt_lookup is None else []
    mx_records = list(mx_fn(domain)) if mx_lookup or txt_lookup is None else []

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

    # 3. HTTPS + HSTS + live site fingerprint
    if header_lookup is not None:
        headers = header_lookup(domain)
        probe = SiteProbeResult(
            reachable=len(headers) > 0,
            http_status=200 if headers else None,
            final_url=f"https://{domain}",
            headers=headers,
        )
    elif _default_https_headers is not _ORIGINAL_DEFAULT_HTTPS_HEADERS:
        headers = _default_https_headers(domain)
        probe = SiteProbeResult(
            reachable=len(headers) > 0,
            http_status=200 if headers else None,
            final_url=f"https://{domain}",
            headers=headers,
        )
    else:
        probe = (site_probe or _default_site_probe)(domain)
        headers = probe.headers or {}

    has_https = probe.reachable and len(headers) > 0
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
        resolved_ips=tuple(resolved_ips),
        mx_records=tuple(mx_records),
        captured_headers=dict(headers),
        http_status=probe.http_status,
        final_url=probe.final_url or f"https://{domain}",
        page_title=probe.page_title,
        meta_description=probe.meta_description,
    )
