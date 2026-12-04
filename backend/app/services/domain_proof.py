"""DNS TXT domain-ownership verification helper (SSRF-safe)."""

from __future__ import annotations

import ipaddress
import re
import subprocess
from collections.abc import Callable

_DOMAIN_RE = re.compile(r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$")
_BLOCKED_DOMAINS = {"localhost", "localdomain", "internal", "local"}


def normalize_public_domain(raw: str) -> str:
    cleaned = raw.strip().lower().rstrip(".")
    if cleaned.startswith(("http://", "https://")):
        cleaned = cleaned.split("://", 1)[1].split("/", 1)[0]
    cleaned = cleaned.split(":", 1)[0]
    try:
        ipaddress.ip_address(cleaned)
        raise ValueError("IP addresses cannot be registered as institution domains.")
    except ValueError as exc:
        if "IP addresses" in str(exc):
            raise
    if any(cleaned == b or cleaned.endswith(f".{b}") for b in _BLOCKED_DOMAINS):
        raise ValueError("Internal or local domains cannot be registered.")
    if not _DOMAIN_RE.match(cleaned):
        raise ValueError("Please enter a valid public domain (e.g. bankofkigali.rw).")
    return cleaned


def default_txt_lookup(record_host: str) -> list[str]:
    """Query DNS TXT records using system nslookup without opening arbitrary HTTP connections."""
    try:
        proc = subprocess.run(
            ["nslookup", "-type=TXT", record_host],
            capture_output=True,
            text=True,
            timeout=4,
            check=False,
        )
        return [proc.stdout] if proc.stdout else []
    except (OSError, subprocess.SubprocessError):
        return []


def verify_domain_txt_proof(
    domain: str,
    expected_token: str,
    *,
    txt_lookup: Callable[[str], list[str]] | None = None,
) -> tuple[bool, str]:
    """Check whether _becybersmart-verify.<domain> or <domain> publishes expected_token."""
    lookup = txt_lookup or default_txt_lookup
    candidates = [f"_becybersmart-verify.{domain}", domain]
    for host in candidates:
        records = lookup(host)
        for entry in records:
            if expected_token in entry:
                return True, f"Verified DNS TXT proof on {host}."
    return (
        False,
        f"TXT record '{expected_token}' not found on _becybersmart-verify.{domain} yet.",
    )
