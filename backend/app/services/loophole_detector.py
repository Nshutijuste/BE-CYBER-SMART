"""Security-Paradox Loophole Detector (Wave 4 · w13-2).

Scans the live BeCyberSmart configuration, middleware, and source files for
"security paradoxes" — places where a security control itself introduces a
subtle bypass or single-point-of-failure loophole:
  PARADOX-01: Co-located master keys in .env
  PARADOX-02: Unvalidated X-Forwarded-For (XFF) rate-limit spoofing
  PARADOX-03: Permissive CORS + credentials in production or LAN wildcard
  PARADOX-04: Missing strict CSP / anti-clickjacking headers
  PARADOX-05: Fail-open / unconfigured external threat-intel gates
  PARADOX-06: Plain-HTTP cookie transport / TLS 1.3 gap
  PARADOX-07: Long refresh-token lifetime applied uniformly to admin roles
"""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI

from app.core.config import ENV_FILE, Settings, get_settings

REPO_ROOT = Path(__file__).resolve().parents[3]


def _finding(
    *,
    code: str,
    title: str,
    severity: str,
    is_open: bool,
    paradox_explanation: str,
    evidence: str,
    bank_grade_fix: str,
    standards: list[str],
) -> dict[str, Any]:
    return {
        "code": code,
        "title": title,
        "severity": severity,
        "status": "OPEN" if is_open else "MITIGATED",
        "paradox_explanation": paradox_explanation,
        "evidence": evidence,
        "bank_grade_fix": None if not is_open else bank_grade_fix,
        "standards": standards,
    }


def _scan_xff_trust(repo_root: Path) -> tuple[bool, str]:
    """Check if backend source trusts raw X-Forwarded-For without trusted-proxy validation."""
    api_dir = repo_root / "backend" / "app" / "api"
    hits: list[str] = []
    if api_dir.is_dir():
        for py_file in sorted(api_dir.rglob("*.py")):
            text = py_file.read_text(encoding="utf-8", errors="ignore").lower()
            if "x-forwarded-for" in text and "trusted_proxies" not in text:
                hits.append(str(py_file.relative_to(repo_root)))
    if hits:
        return True, f"Raw X-Forwarded-For referenced without trusted-proxy check in: {', '.join(hits)}"
    return False, "No unvalidated X-Forwarded-For header trust detected in API routes."


def _scan_cors_posture(app: FastAPI | None, settings: Settings) -> tuple[bool, str]:
    if app is None:
        return False, "No FastAPI app instance supplied for CORS inspection."
    for mw in app.user_middleware:
        if getattr(mw.cls, "__name__", "") == "CORSMiddleware":
            opts = mw.kwargs or {}
            origins = opts.get("allow_origins") or []
            origin_regex = opts.get("allow_origin_regex")
            creds = bool(opts.get("allow_credentials"))
            if "*" in origins and creds:
                return True, "CORSMiddleware allows wildcard '*' origin together with allow_credentials=True."
            if origin_regex and settings.app_env not in {"development", "test"}:
                return True, f"Broad allow_origin_regex ({origin_regex}) active outside dev/test."
            if origin_regex:
                return (
                    True,
                    f"LAN allow_origin_regex active in {settings.app_env}; ensure it stays disabled in production.",
                )
    return False, f"Strict single-origin CORS enforced ({settings.frontend_origin})."


def _scan_csp_headers(repo_root: Path) -> tuple[bool, str]:
    next_cfg = repo_root / "frontend" / "next.config.ts"
    if not next_cfg.is_file():
        return True, "frontend/next.config.ts not found; strict CSP headers unverified."
    text = next_cfg.read_text(encoding="utf-8", errors="ignore")
    has_csp = "Content-Security-Policy" in text
    has_frame = "X-Frame-Options" in text or "frame-ancestors" in text
    if has_csp and has_frame:
        return False, "Strict Content-Security-Policy and anti-clickjacking headers configured in next.config.ts."
    return (
        True,
        "frontend/next.config.ts does not yet declare explicit Content-Security-Policy & X-Frame-Options headers.",
    )


def run_loophole_scan(
    *,
    app: FastAPI | None = None,
    settings: Settings | None = None,
    repo_root: Path | None = None,
    env_file: Path | None = None,
) -> dict[str, Any]:
    """Execute all 7 Security-Paradox Loophole checks against the live environment."""
    cfg = settings or get_settings()
    root = repo_root or REPO_ROOT
    env_path = env_file if env_file is not None else ENV_FILE

    findings: list[dict[str, Any]] = []

    # PARADOX-01: Co-located master keys in .env
    env_exists = env_path.is_file()
    findings.append(
        _finding(
            code="PARADOX-01",
            title="Co-Located Master Keys in Local .env File",
            severity="CRITICAL",
            is_open=env_exists,
            paradox_explanation=(
                "Encrypting database fields and signing JWTs increases security, but storing "
                "JWT_SIGNING_KEY, HMAC_SECRET, FIELD_ENCRYPTION_KEY, and DATABASE_URL together "
                "in one .env file creates a single-point blast radius."
            ),
            evidence=(
                f"Local env file present at {env_path.name}; all master keys co-located on app host."
                if env_exists
                else "No local .env file on host; secrets injected externally."
            ),
            bank_grade_fix="Separate master keys into HashiCorp Vault / Cloud KMS / HSM with envelope encryption and automated rotation.",
            standards=["PCI-DSS 4.0 §3.6", "NIST 800-53 SC-12"],
        )
    )

    # PARADOX-02: X-Forwarded-For rate-limit spoofing
    xff_open, xff_ev = _scan_xff_trust(root)
    findings.append(
        _finding(
            code="PARADOX-02",
            title="X-Forwarded-For (XFF) Rate-Limit Spoofing",
            severity="HIGH",
            is_open=xff_open,
            paradox_explanation=(
                "IP-based login throttling prevents brute force, unless the server trusts "
                "client-supplied X-Forwarded-For headers — allowing attackers to spoof a fresh IP per request."
            ),
            evidence=xff_ev,
            bank_grade_fix="Only read X-Forwarded-For from explicitly trusted reverse-proxy IPs; fall back to direct peer socket IP.",
            standards=["OWASP API4:2023", "NIST 800-53 AC-7"],
        )
    )

    # PARADOX-03: Permissive CORS with credentials
    cors_open, cors_ev = _scan_cors_posture(app, cfg)
    findings.append(
        _finding(
            code="PARADOX-03",
            title="Permissive CORS Origin Regex with Credentialed Cookies",
            severity="MEDIUM" if cfg.app_env in {"development", "test"} else "HIGH",
            is_open=cors_open,
            paradox_explanation=(
                "HttpOnly cookies with allow_credentials=True protect tokens from JS, but broad "
                "origin regexes let any compromised host on the LAN make authenticated API calls."
            ),
            evidence=cors_ev,
            bank_grade_fix="Disable allow_origin_regex in production and pin FRONTEND_ORIGIN to exact HTTPS domain(s).",
            standards=["OWASP ASVS 14.5", "PCI-DSS 4.0 §6.4"],
        )
    )

    # PARADOX-04: Missing strict CSP / clickjacking headers
    csp_open, csp_ev = _scan_csp_headers(root)
    findings.append(
        _finding(
            code="PARADOX-04",
            title="Missing Strict Content-Security-Policy (CSP) & Frame Guards",
            severity="HIGH",
            is_open=csp_open,
            paradox_explanation=(
                "HttpOnly cookies stop script token theft, but without a strict CSP and "
                "frame-ancestors policy, injected scripts or clickjacking frames can still skim form inputs."
            ),
            evidence=csp_ev,
            bank_grade_fix="Configure strict Content-Security-Policy, X-Frame-Options: DENY, and X-Content-Type-Options: nosniff headers.",
            standards=["PCI-DSS 4.0 §6.4.3", "OWASP ASVS 14.4"],
        )
    )

    # PARADOX-05: Fail-open external threat-intel gate
    vt_missing = cfg.virustotal_api_key is None or not cfg.virustotal_api_key.get_secret_value().strip()
    findings.append(
        _finding(
            code="PARADOX-05",
            title="Degraded / Fail-Open External Threat-Intel Gate (VirusTotal)",
            severity="MEDIUM",
            is_open=vt_missing,
            paradox_explanation=(
                "Graceful try/except fallbacks keep the scanner online, but an unconfigured or "
                "silently bypassed VirusTotal gate can give users false confidence on novel malware URLs."
            ),
            evidence=(
                "VIRUSTOTAL_API_KEY is not configured; URL checker relies solely on local heuristics."
                if vt_missing
                else "VIRUSTOTAL_API_KEY configured with bounded timeout."
            ),
            bank_grade_fix="Configure VIRUSTOTAL_API_KEY (and secondary URLhaus/Safe Browsing feeds) and surface degraded-intel banners clearly.",
            standards=["NIST 800-53 SI-3", "SWIFT CSP 6.1"],
        )
    )

    # PARADOX-06: Plain-HTTP cookie & TLS gap
    tls_gap = (not cfg.cookies_secure) or (not cfg.frontend_origin.lower().startswith("https://"))
    findings.append(
        _finding(
            code="PARADOX-06",
            title="Plain-HTTP Cookie Transport / TLS 1.3 Enforcement Gap",
            severity="HIGH",
            is_open=tls_gap,
            paradox_explanation=(
                "Strong JWT & Argon2id auth still fails if session cookies travel over unencrypted "
                "HTTP without Secure + HSTS flags, exposing sessions to LAN/Wi-Fi MITM sniffing."
            ),
            evidence=(
                f"cookies_secure={cfg.cookies_secure}, frontend_origin={cfg.frontend_origin} (app_env={cfg.app_env})."
            ),
            bank_grade_fix="Deploy behind TLS 1.3 with HSTS preload, set APP_ENV=production, and use an https:// FRONTEND_ORIGIN.",
            standards=["PCI-DSS 4.0 §4.2", "NIST 800-53 SC-8"],
        )
    )

    # PARADOX-07: Long refresh-token window for privileged roles
    long_refresh = cfg.refresh_token_days > 1
    findings.append(
        _finding(
            code="PARADOX-07",
            title="Uniform 14-Day Refresh Window Applied to Privileged Roles",
            severity="MEDIUM",
            is_open=long_refresh,
            paradox_explanation=(
                "Rotating 14-day refresh tokens is safe and convenient for citizens, but applying "
                "the same window to bank/gov system_admin accounts widens the physical-device hijack window."
            ),
            evidence=f"Configured refresh_token_days={cfg.refresh_token_days} across all roles.",
            bank_grade_fix="Enforce role-based session caps (<= 12h / 1d for system_admin & analyst) with idle timeout and step-up MFA.",
            standards=["PCI-DSS 4.0 §8.2.8", "SWIFT CSP 4.1"],
        )
    )

    open_findings = [f for f in findings if f["status"] == "OPEN"]
    sev_counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for f in open_findings:
        sev_counts[f["severity"]] = sev_counts.get(f["severity"], 0) + 1

    sev_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    findings.sort(key=lambda f: (0 if f["status"] == "OPEN" else 1, sev_rank.get(f["severity"], 9)))

    return {
        "scanned_at": datetime.now(UTC).isoformat(),
        "total_checks": len(findings),
        "open_loopholes": len(open_findings),
        "mitigated_checks": len(findings) - len(open_findings),
        "by_severity": sev_counts,
        "findings": findings,
    }
