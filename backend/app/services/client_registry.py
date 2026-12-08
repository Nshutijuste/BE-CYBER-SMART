"""Unified Zero-PII Client Fleet Registry & File-Hash Guard (Wave 6).

Supports:
- Browser Extension (MV3)
- Cross-OS Desktop Guard (Tauri / Rust: Windows, macOS, Linux)
- Mobile Safeguard App (React Native / Expo: Android, iOS)

Strictly zero-PII: devices are identified only by a 64-char SHA-256 device_hash.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

_HEX64_RE = re.compile(r"^[0-9a-f]{64}$")
_ALLOWED_PLATFORMS = frozenset({"browser_extension", "desktop_guard", "mobile_app"})
_ALLOWED_OS = frozenset({"windows", "macos", "linux", "android", "ios", "chrome", "firefox", "edge"})

_HIGH_RISK_EXTS: tuple[str, ...] = (
    ".apk",
    ".exe",
    ".msi",
    ".bat",
    ".cmd",
    ".scr",
    ".ps1",
    ".vbs",
    ".hta",
    ".jar",
    ".dmg",
)
_DOUBLE_EXT_RE = re.compile(
    r"\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png|txt)\.(exe|scr|bat|cmd|vbs|ps1|apk|js|msi)$",
    re.IGNORECASE,
)

# Well-known EICAR standard antivirus test file SHA-256 (safe, industry-standard test signature)
KNOWN_MALWARE_SHA256: dict[str, str] = {
    "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f": "EICAR-Standard-AntiVirus-Test-File",
}

_FLEET_HEARTBEATS: dict[str, dict[str, Any]] = {}


def reset_client_registry() -> None:
    _FLEET_HEARTBEATS.clear()


def record_client_heartbeat(
    *,
    device_hash: str,
    platform: str,
    os_family: str,
    app_version: str,
    protection_enabled: bool,
    blocked_today: int = 0,
) -> dict[str, Any]:
    clean_hash = device_hash.strip().lower()
    if not _HEX64_RE.match(clean_hash):
        raise ValueError("device_hash must be a 64-char lowercase SHA-256 hex digest (zero PII).")

    clean_platform = platform.strip().lower()
    if clean_platform not in _ALLOWED_PLATFORMS:
        raise ValueError(f"platform must be one of {sorted(_ALLOWED_PLATFORMS)}.")

    clean_os = os_family.strip().lower()
    if clean_os not in _ALLOWED_OS:
        raise ValueError(f"os_family must be one of {sorted(_ALLOWED_OS)}.")

    now_iso = datetime.now(UTC).isoformat()
    _FLEET_HEARTBEATS[clean_hash] = {
        "device_hash": clean_hash,
        "platform": clean_platform,
        "os_family": clean_os,
        "app_version": app_version.strip()[:32],
        "protection_enabled": bool(protection_enabled),
        "blocked_today": max(0, int(blocked_today)),
        "last_seen": now_iso,
    }
    return {
        "accepted": True,
        "zero_pii_verified": True,
        "platform": clean_platform,
        "last_seen": now_iso,
    }


def check_file_hash_reputation(
    *,
    sha256: str,
    filename: str = "",
    size_bytes: int = 0,
) -> dict[str, Any]:
    clean_hash = sha256.strip().lower()
    if not _HEX64_RE.match(clean_hash):
        raise ValueError("sha256 must be a valid 64-char lowercase SHA-256 hex digest.")

    reasons: list[str] = []
    score = 0

    if clean_hash in KNOWN_MALWARE_SHA256:
        score = 100
        reasons.append(f"Matched known threat signature: {KNOWN_MALWARE_SHA256[clean_hash]}.")

    clean_name = filename.strip().lower()
    if clean_name:
        if _DOUBLE_EXT_RE.search(clean_name):
            score = max(score, 90)
            reasons.append("Double-extension malware lure detected (document disguised as executable).")
        elif any(clean_name.endswith(ext) for ext in _HIGH_RISK_EXTS):
            score = max(score, 55)
            reasons.append("High-risk executable/installer file extension requires user verification.")

    if score >= 80:
        verdict, risk_level = "malicious", "high"
    elif score >= 45:
        verdict, risk_level = "suspicious", "medium"
    else:
        verdict, risk_level = "clean", "low"

    return {
        "sha256": clean_hash,
        "filename": filename.strip()[:255],
        "size_bytes": max(0, int(size_bytes)),
        "risk_score": score,
        "risk_level": risk_level,
        "verdict": verdict,
        "reasons": reasons or ["No known malicious hash or risky filename pattern detected."],
    }


def get_fleet_summary() -> dict[str, Any]:
    by_platform: dict[str, int] = {
        "browser_extension": 0,
        "desktop_guard": 0,
        "mobile_app": 0,
    }
    protected_count = 0
    total_blocked = 0

    for entry in _FLEET_HEARTBEATS.values():
        p = entry["platform"]
        by_platform[p] = by_platform.get(p, 0) + 1
        if entry["protection_enabled"]:
            protected_count += 1
        total_blocked += int(entry.get("blocked_today", 0))

    return {
        "total_devices": len(_FLEET_HEARTBEATS),
        "protected_devices": protected_count,
        "total_blocked_today": total_blocked,
        "by_platform": by_platform,
    }
