"""SSRF-safe Extension Threat-Intel Proxy with TTL cache (w14-2 & w14-3).

Correlates local <5ms heuristics, VirusTotal, URLhaus, Google Safe Browsing,
and AbuseIPDB without ever leaking API keys to the browser extension.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.models.institution import BrandImpersonationAlert
from app.services.link_number_checker import validate_url_ssrf_safe

BASELINE_BLOCKED_DOMAINS: tuple[str, ...] = (
    "mtn-momo-verify.xyz",
    "irembo-gov-rw.top",
    "rra-refund.xyz",
    "bk-rw-secure-login.top",
    "airtel-momo-bonus.xyz",
)

_SUSPICIOUS_TLDS = (".xyz", ".top", ".click", ".gq", ".tk", ".ml", ".cf", ".buzz")
_RW_BRAND_KEYWORDS = ("mtn", "momo", "irembo", "rra", "bk-rw", "airtel", "equity", "bpr")


@dataclass
class _CacheEntry:
    expires_at: float
    payload: dict[str, Any]


_CACHE: dict[str, _CacheEntry] = {}
_CACHE_TTL_SECONDS = 900.0
_CACHE_MAX_SIZE = 2000


def clear_threat_proxy_cache() -> None:
    _CACHE.clear()


def _heuristic_score(url: str, hostname: str) -> tuple[int, list[str]]:
    score = 0
    reasons: list[str] = []
    low_host = hostname.lower()
    low_url = url.lower()

    if low_host in BASELINE_BLOCKED_DOMAINS or any(
        low_host.endswith(f".{d}") for d in BASELINE_BLOCKED_DOMAINS
    ):
        score += 90
        reasons.append(f"Matches BeCyberSmart confirmed phishing blocklist ({low_host}).")

    if "xn--" in low_host:
        score += 45
        reasons.append("Internationalized punycode domain (possible lookalike homograph attack).")

    if any(low_host.endswith(tld) for tld in _SUSPICIOUS_TLDS) and any(
        kw in low_host for kw in _RW_BRAND_KEYWORDS
    ):
        score += 60
        reasons.append("High-risk TLD combined with Rwandan financial/public-service brand keyword.")

    if low_url.startswith("http://") and any(
        k in low_url for k in ("login", "verify", "pin", "otp", "momo", "bank")
    ):
        score += 35
        reasons.append("Unencrypted HTTP URL requesting login/verification credentials.")

    if "@" in url.split("?", 1)[0]:
        score += 40
        reasons.append("URL contains '@' credential-obfuscation syntax.")

    return min(score, 100), reasons


def _query_urlhaus(url: str, *, timeout: float = 3.0) -> tuple[int, list[str], bool]:
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post("https://urlhaus-api.abuse.ch/v1/url/", data={"url": url})
        if resp.status_code != 200:
            return 0, [], False
        data = resp.json()
        if data.get("query_status") == "ok":
            threat = data.get("threat") or "malware_download"
            return 85, [f"URLhaus flagged URL as active threat ({threat})."], True
        return 0, [], True
    except (httpx.HTTPError, ValueError, OSError):
        return 0, [], False


def _query_virustotal(url: str, api_key: str, *, timeout: float = 4.0) -> tuple[int, list[str], bool]:
    try:
        url_id = hashlib.sha256(url.encode("utf-8")).hexdigest()
        with httpx.Client(timeout=timeout) as client:
            resp = client.get(
                f"https://www.virustotal.com/api/v3/urls/{url_id}",
                headers={"x-apikey": api_key},
            )
        if resp.status_code != 200:
            return 0, [], False
        stats = resp.json().get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
        malicious = int(stats.get("malicious", 0))
        suspicious = int(stats.get("suspicious", 0))
        if malicious > 0:
            return min(95, 55 + malicious * 10), [f"VirusTotal: {malicious} engine(s) flagged malicious."], True
        if suspicious > 0:
            return 45, [f"VirusTotal: {suspicious} engine(s) flagged suspicious."], True
        return 0, [], True
    except (httpx.HTTPError, ValueError, OSError):
        return 0, [], False


def _query_safe_browsing(url: str, api_key: str, *, timeout: float = 3.5) -> tuple[int, list[str], bool]:
    try:
        body = {
            "client": {"clientId": "becybersmart", "clientVersion": "1.0.0"},
            "threatInfo": {
                "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                "platformTypes": ["ANY_PLATFORM"],
                "threatEntryTypes": ["URL"],
                "threatEntries": [{"url": url}],
            },
        }
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(
                f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={api_key}",
                json=body,
            )
        if resp.status_code != 200:
            return 0, [], False
        matches = resp.json().get("matches", [])
        if matches:
            t_type = matches[0].get("threatType", "SOCIAL_ENGINEERING")
            return 90, [f"Google Safe Browsing matched threat type: {t_type}."], True
        return 0, [], True
    except (httpx.HTTPError, ValueError, OSError):
        return 0, [], False


def _query_abuseipdb(ip_addr: str, api_key: str, *, timeout: float = 3.5) -> tuple[int, list[str], bool]:
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.get(
                "https://api.abuseipdb.com/api/v2/check",
                params={"ipAddress": ip_addr, "maxAgeInDays": "90"},
                headers={"Key": api_key, "Accept": "application/json"},
            )
        if resp.status_code != 200:
            return 0, [], False
        conf = int(resp.json().get("data", {}).get("abuseConfidenceScore", 0))
        if conf >= 50:
            return min(85, conf), [f"AbuseIPDB confidence score: {conf}% for host IP {ip_addr}."], True
        return 0, [], True
    except (httpx.HTTPError, ValueError, OSError):
        return 0, [], False


def check_url_via_proxy(
    url: str,
    *,
    settings: Settings | None = None,
    enable_upstream: bool = True,
) -> dict[str, Any]:
    """SSRF-safe URL threat verdict with TTL cache."""
    t0 = time.perf_counter()
    cfg = settings or get_settings()
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    hostname = (parsed.hostname or "").lower()

    # SSRF guard: never probe private/loopback IPs upstream
    _, resolved_ips, ssrf_error = validate_url_ssrf_safe(cleaned)
    ssrf_blocked = bool(ssrf_error)

    cache_key = cleaned.lower()
    now = time.monotonic()
    cached = _CACHE.get(cache_key)
    if cached and cached.expires_at > now:
        hit = dict(cached.payload)
        hit["cached"] = True
        hit["latency_ms"] = round((time.perf_counter() - t0) * 1000, 2)
        return hit

    score, reasons = _heuristic_score(cleaned, hostname)
    sources: dict[str, str] = {
        "local_heuristics": "active",
        "virustotal": "skipped",
        "urlhaus": "skipped",
        "safe_browsing": "skipped",
        "abuseipdb": "skipped",
    }

    if ssrf_blocked:
        sources["ssrf_guard"] = "blocked_private_target"
    elif enable_upstream:
        uh_score, uh_reasons, uh_ok = _query_urlhaus(cleaned)
        sources["urlhaus"] = "queried" if uh_ok else "unavailable"
        score = max(score, uh_score)
        reasons.extend(uh_reasons)

        if cfg.virustotal_api_key:
            vt_score, vt_reasons, vt_ok = _query_virustotal(
                cleaned, cfg.virustotal_api_key.get_secret_value()
            )
            sources["virustotal"] = "queried" if vt_ok else "unavailable"
            score = max(score, vt_score)
            reasons.extend(vt_reasons)

        if cfg.safe_browsing_api_key:
            sb_score, sb_reasons, sb_ok = _query_safe_browsing(
                cleaned, cfg.safe_browsing_api_key.get_secret_value()
            )
            sources["safe_browsing"] = "queried" if sb_ok else "unavailable"
            score = max(score, sb_score)
            reasons.extend(sb_reasons)

        if cfg.abuseipdb_api_key and resolved_ips:
            ab_score, ab_reasons, ab_ok = _query_abuseipdb(
                resolved_ips[0], cfg.abuseipdb_api_key.get_secret_value()
            )
            sources["abuseipdb"] = "queried" if ab_ok else "unavailable"
            score = max(score, ab_score)
            reasons.extend(ab_reasons)

    if score >= 70:
        risk_level, verdict = "high", "malicious"
    elif score >= 35:
        risk_level, verdict = "medium", "suspicious"
    else:
        risk_level, verdict = "low", "safe"

    payload: dict[str, Any] = {
        "url": cleaned,
        "hostname": hostname,
        "risk_score": score,
        "risk_level": risk_level,
        "verdict": verdict,
        "reasons": reasons or ["No malicious indicators detected."],
        "sources": sources,
        "ssrf_blocked": ssrf_blocked,
        "ssrf_reason": ssrf_error,
        "cached": False,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    if len(_CACHE) >= _CACHE_MAX_SIZE:
        _CACHE.clear()
    _CACHE[cache_key] = _CacheEntry(expires_at=now + _CACHE_TTL_SECONDS, payload=dict(payload))
    return payload


def build_signed_delta_blocklist(
    db: Session,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Compile baseline + live BrandImpersonationAlert domains into an HMAC-signed DNR delta feed."""
    cfg = settings or get_settings()
    domains: set[str] = set(BASELINE_BLOCKED_DOMAINS)

    try:
        rows = db.scalars(
            select(BrandImpersonationAlert.suspected_indicator)
            .where(
                BrandImpersonationAlert.status != "resolved",
                BrandImpersonationAlert.channel.in_(["web", "email", "sms"]),
            )
            .limit(200)
        ).all()
        for indicator in rows:
            raw = indicator.strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0]
            if "." in raw and " " not in raw and len(raw) <= 160:
                domains.add(raw)
    except SQLAlchemyError:
        pass

    sorted_domains = sorted(domains)
    rules = [
        {
            "id": 2000 + idx,
            "priority": 1,
            "action": {"type": "block"},
            "condition": {
                "urlFilter": f"||{dom}^",
                "resourceTypes": ["main_frame", "sub_frame"],
            },
        }
        for idx, dom in enumerate(sorted_domains)
    ]

    version = datetime.now(UTC).strftime("%Y%m%d%H%M")
    canonical = json.dumps({"version": version, "domains": sorted_domains}, separators=(",", ":")).encode("utf-8")
    sig = hmac.new(
        cfg.hmac_secret.get_secret_value().encode("utf-8"),
        canonical,
        hashlib.sha256,
    ).hexdigest()

    return {
        "version": version,
        "generated_at": datetime.now(UTC).isoformat(),
        "count": len(sorted_domains),
        "domains": sorted_domains,
        "dnr_rules": rules,
        "signature_alg": "HMAC-SHA256",
        "signature": sig,
    }
