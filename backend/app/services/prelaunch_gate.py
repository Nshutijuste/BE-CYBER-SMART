"""Defensive Pre-Launch Security Gate for unpublished / pre-DNS sites.

Performs passive architecture fingerprinting, HTTP header & cookie posture checks
on SSRF-safe staging URLs, static config/HTML/dependency hygiene checks (offline,
no DNS needed), and generates a Go / No-Go verdict + launch-day DNS blueprint.
"""

from __future__ import annotations

import json
import re
from typing import Any

import httpx

from app.services.link_number_checker import validate_url_ssrf_safe

_SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("AWS Access Key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("Private Key Block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("Hardcoded API Secret", re.compile(r"(?i)(?:api[_-]?key|secret[_-]?key|jwt[_-]?secret)\s*[:=]\s*['\"][A-Za-z0-9_\-]{16,}['\"]")),
    ("Database URL with Credentials", re.compile(r"(?i)(?:postgresql|postgres|mysql|mongodb)(?:\+\w+)?://[^:\s]+:[^@\s]+@")),
)


def detect_architecture(headers: dict[str, str], html: str, config_text: str) -> list[str]:
    """Passively identify the application/server architecture from headers, HTML, or config."""
    found: list[str] = []
    server = headers.get("server", "").lower()
    powered = headers.get("x-powered-by", "").lower()
    blob = f"{html[:20000]} {config_text[:10000]}".lower()

    if "next.js" in powered or "__next_data__" in blob or "/_next/" in blob:
        found.append("Next.js / React")
    if "vercel" in server or "x-vercel-id" in headers:
        found.append("Vercel Edge")
    if "cloudflare" in server or "cf-ray" in headers:
        found.append("Cloudflare CDN/WAF")
    if "nginx" in server or "server_name" in blob:
        found.append("Nginx")
    if "apache" in server:
        found.append("Apache HTTP Server")
    if "wp-content" in blob or "wordpress" in blob:
        found.append("WordPress")
    if "fastapi" in blob or "uvicorn" in server or "uvicorn" in blob:
        found.append("FastAPI / Python")
    if "django" in blob or "csrftoken" in headers.get("set-cookie", "").lower():
        found.append("Django / Python")
    if "laravel" in blob or "laravel_session" in headers.get("set-cookie", "").lower():
        found.append("Laravel / PHP")

    return found or ["Standard Web Application"]


def _probe_staging_url(staging_url: str) -> tuple[dict[str, str], str, int | None, str | None]:
    _, _, blocked = validate_url_ssrf_safe(staging_url)
    if blocked:
        return {}, "", None, "Blocked by SSRF protection (private/internal IP addresses cannot be probed remotely)."
    try:
        with httpx.Client(
            timeout=5.0,
            follow_redirects=True,
            max_redirects=3,
            headers={"User-Agent": "BeCyberSmart-PreLaunchGate/1.0"},
        ) as client:
            resp = client.get(staging_url)
        headers = {k.lower(): v for k, v in resp.headers.items()}
        html = resp.text[:30000] if "text/html" in headers.get("content-type", "").lower() else ""
        return headers, html, resp.status_code, None
    except (httpx.HTTPError, ValueError, OSError) as exc:
        return {}, "", None, f"Could not reach staging URL: {exc}"


def _audit_dependencies(dep_text: str) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    stripped = dep_text.strip()
    if not stripped:
        return findings

    if stripped.startswith("{"):
        try:
            pkg = json.loads(stripped)
            deps = {**(pkg.get("dependencies") or {}), **(pkg.get("devDependencies") or {})}
            unpinned = [k for k, v in deps.items() if isinstance(v, str) and v.strip() in {"*", "latest"}]
            if unpinned:
                findings.append(
                    {
                        "id": "dep-unpinned-npm",
                        "severity": "HIGH",
                        "passed": False,
                        "title": f"Unpinned npm dependencies ({len(unpinned)})",
                        "detail": f"Wildcard versions detected: {', '.join(unpinned[:8])}.",
                        "fix": "Pin exact or caret semver versions and commit package-lock.json before launch.",
                    }
                )
            else:
                findings.append(
                    {
                        "id": "dep-npm-clean",
                        "severity": "INFO",
                        "passed": True,
                        "title": f"npm manifest parsed ({len(deps)} packages)",
                        "detail": "No wildcard ('*' / 'latest') dependency versions found.",
                        "fix": "",
                    }
                )
        except json.JSONDecodeError:
            findings.append(
                {
                    "id": "dep-json-invalid",
                    "severity": "LOW",
                    "passed": False,
                    "title": "Malformed package.json snippet",
                    "detail": "Could not parse pasted JSON.",
                    "fix": "Paste valid package.json or requirements.txt lines.",
                }
            )
    else:
        lines = [ln.strip() for ln in stripped.splitlines() if ln.strip() and not ln.strip().startswith("#")]
        unpinned = [ln for ln in lines if "==" not in ln]
        if unpinned:
            findings.append(
                {
                    "id": "dep-unpinned-py",
                    "severity": "MEDIUM",
                    "passed": False,
                    "title": f"Unpinned Python requirements ({len(unpinned)}/{len(lines)})",
                    "detail": f"Packages without '==': {', '.join(unpinned[:8])}.",
                    "fix": "Pin exact package versions (pkg==x.y.z) for reproducible, auditable builds.",
                }
            )
        else:
            findings.append(
                {
                    "id": "dep-py-clean",
                    "severity": "INFO",
                    "passed": True,
                    "title": f"Python requirements pinned ({len(lines)} packages)",
                    "detail": "All listed packages use exact version pins.",
                    "fix": "",
                }
            )
    return findings


def run_prelaunch_security_gate(
    *,
    project_name: str,
    planned_domain: str | None = None,
    staging_url: str | None = None,
    config_or_html: str = "",
    dependencies_text: str = "",
) -> dict[str, Any]:
    """Run defensive Pre-Launch Readiness checks on an unpublished / pre-DNS site."""
    headers: dict[str, str] = {}
    html = ""
    http_status: int | None = None
    probe_warning: str | None = None

    if staging_url and staging_url.strip():
        headers, html, http_status, probe_warning = _probe_staging_url(staging_url.strip())

    architecture = detect_architecture(headers, html, f"{config_or_html}\n{dependencies_text}")
    checks: list[dict[str, Any]] = []

    # 1. Staging URL checks (if provided & reachable)
    if staging_url and staging_url.strip():
        if probe_warning:
            checks.append(
                {
                    "id": "staging-probe",
                    "severity": "MEDIUM",
                    "passed": False,
                    "title": "Staging URL probe status",
                    "detail": probe_warning,
                    "fix": "Use a public staging/preview HTTPS URL or paste your HTML/config below for offline auditing.",
                }
            )
        else:
            is_https = staging_url.strip().lower().startswith("https://")
            checks.append(
                {
                    "id": "staging-https",
                    "severity": "CRITICAL",
                    "passed": is_https,
                    "title": "HTTPS Transport Encryption",
                    "detail": f"Staging responded HTTP {http_status} over {'HTTPS' if is_https else 'plain HTTP'}.",
                    "fix": "" if is_https else "Enforce HTTPS with TLS 1.2+ before exposing to real users.",
                }
            )
            for hdr, label, sev in (
                ("strict-transport-security", "HSTS Header", "HIGH"),
                ("content-security-policy", "Content-Security-Policy (XSS defense)", "HIGH"),
                ("x-frame-options", "X-Frame-Options (Clickjacking defense)", "MEDIUM"),
                ("x-content-type-options", "X-Content-Type-Options: nosniff", "MEDIUM"),
            ):
                present = hdr in headers
                checks.append(
                    {
                        "id": f"hdr-{hdr}",
                        "severity": sev,
                        "passed": present,
                        "title": label,
                        "detail": f"Present: {headers[hdr][:80]}" if present else f"Missing {hdr} response header.",
                        "fix": "" if present else f"Add `{hdr}` to your server/CDN response headers.",
                    }
                )
            set_cookie = headers.get("set-cookie", "")
            if set_cookie:
                low = set_cookie.lower()
                cookie_ok = "httponly" in low and "secure" in low
                checks.append(
                    {
                        "id": "cookie-flags",
                        "severity": "HIGH",
                        "passed": cookie_ok,
                        "title": "Session Cookie Hardening (HttpOnly + Secure)",
                        "detail": "Set-Cookie includes HttpOnly and Secure." if cookie_ok else "Set-Cookie is missing HttpOnly and/or Secure flag.",
                        "fix": "" if cookie_ok else "Set `HttpOnly; Secure; SameSite=Lax` on all session cookies.",
                    }
                )

    # 2. Static secret & misconfiguration scan across HTML + pasted config
    combined_static = f"{html}\n{config_or_html}"
    if combined_static.strip():
        leaked_labels = [name for name, pat in _SECRET_PATTERNS if pat.search(combined_static)]
        checks.append(
            {
                "id": "static-secrets",
                "severity": "CRITICAL",
                "passed": len(leaked_labels) == 0,
                "title": "Exposed Secrets / Credentials Scan",
                "detail": (
                    "No hardcoded API keys, private keys, or DB passwords detected."
                    if not leaked_labels
                    else f"Sensitive secret pattern(s) detected: {', '.join(leaked_labels)}."
                ),
                "fix": "" if not leaked_labels else "Remove secrets from HTML/config immediately, rotate leaked keys, and use a secret vault.",
            }
        )

        debug_on = bool(re.search(r"(?i)\bdebug\s*[:=]\s*true\b", combined_static))
        checks.append(
            {
                "id": "static-debug-flag",
                "severity": "HIGH",
                "passed": not debug_on,
                "title": "Production Debug Mode Check",
                "detail": "DEBUG=true was not found." if not debug_on else "DEBUG=true detected in config/code.",
                "fix": "" if not debug_on else "Disable DEBUG mode before publishing to prevent stack-trace and secret leaks.",
            }
        )

        wildcard_cors = bool(re.search(r"(?i)access-control-allow-origin\s*[:=]\s*['\"]?\*", combined_static))
        checks.append(
            {
                "id": "static-cors",
                "severity": "HIGH",
                "passed": not wildcard_cors,
                "title": "Strict CORS Policy Check",
                "detail": "No wildcard CORS ('*') detected." if not wildcard_cors else "Wildcard Access-Control-Allow-Origin: * detected.",
                "fix": "" if not wildcard_cors else "Restrict CORS allowed origins strictly to your official domain.",
            }
        )

    # 3. Offline Dependency Audit
    checks.extend(_audit_dependencies(dependencies_text))

    if not checks:
        checks.append(
            {
                "id": "baseline-input",
                "severity": "LOW",
                "passed": False,
                "title": "No staging URL, config, or dependencies provided",
                "detail": "Provide a staging preview URL, paste config/HTML, or paste package.json/requirements.txt.",
                "fix": "Add at least one input to run a live Pre-Launch Security Gate check.",
            }
        )

    passed_count = sum(1 for c in checks if c["passed"])
    score = int((passed_count / len(checks)) * 100)
    grade = "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 65 else "D" if score >= 50 else "F"
    critical_failures = [c for c in checks if not c["passed"] and c["severity"] == "CRITICAL"]
    verdict = "READY_TO_PUBLISH" if score >= 80 and not critical_failures else "BLOCKED_FIX_BEFORE_LAUNCH"

    dom = (planned_domain or "").strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0] or "yourdomain.rw"
    dns_blueprint = [
        f"TXT  {dom}  \"v=spf1 include:_spf.yourmailprovider.com -all\"",
        f"TXT  _dmarc.{dom}  \"v=DMARC1; p=quarantine; rua=mailto:security@{dom}\"",
        f"CAA  {dom}  0 issue \"letsencrypt.org\"",
    ]

    return {
        "project_name": project_name.strip(),
        "planned_domain": dom,
        "detected_architecture": architecture,
        "score": score,
        "grade": grade,
        "verdict": verdict,
        "checks": checks,
        "dns_launch_blueprint": dns_blueprint,
    }
