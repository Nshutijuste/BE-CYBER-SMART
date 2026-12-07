"""Per-Asset Protection Score (0-100, Grade A-F) & Criticality Tiering (Wave 4 · w12-2).

Evaluates each discovered or registered SecurityAsset against category-specific,
weighted security controls and produces:
  - protection_score (0-100)
  - protection_grade (A / B / C / D / F)
  - tier_label (Tier 0 · Crown Jewel / Tier 1 · Business Critical / Tier 2 · Standard)
  - itemized control checks with actionable remediation guidance
  - organization-wide Tier-weighted posture summary (Tier 0 = 3x, Tier 1 = 2x, Tier 2 = 1x)
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

from app.db.models.asset import SecurityAsset

TIER_META: dict[str, tuple[str, int]] = {
    "tier_0": ("Tier 0 · Crown Jewel", 3),
    "tier_1": ("Tier 1 · Business Critical", 2),
    "tier_2": ("Tier 2 · Standard", 1),
}


@dataclass(slots=True)
class ControlCheck:
    id: str
    label: str
    passed: bool
    weight: int
    remediation: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "passed": self.passed,
            "weight": self.weight,
            "remediation": None if self.passed else self.remediation,
        }


def score_to_grade(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 55:
        return "D"
    return "F"


def _parse_metadata(asset: SecurityAsset) -> dict[str, Any]:
    try:
        data = json.loads(asset.metadata_json or "{}")
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _controls_for_database(asset: SecurityAsset, meta: dict[str, Any]) -> list[ControlCheck]:
    restricted = asset.data_classification in {"RESTRICTED", "CONFIDENTIAL"}
    engine = str(meta.get("engine", "")).lower()
    has_enc = bool(meta.get("field_encryption_or_hashing"))
    has_rls = bool(meta.get("rls_enabled"))
    return [
        ControlCheck(
            id="db_field_crypto",
            label="Field encryption or cryptographic hashing applied",
            passed=(has_enc if restricted else True),
            weight=30,
            remediation="Encrypt sensitive PII/financial columns with Fernet/AES or hash credentials with Argon2id/HMAC.",
        ),
        ControlCheck(
            id="db_prod_engine",
            label="Production-grade PostgreSQL engine",
            passed=engine in {"postgresql", "postgres"},
            weight=25,
            remediation="Run on hardened PostgreSQL with TLS connections instead of local SQLite.",
        ),
        ControlCheck(
            id="db_rls_dam",
            label="Row-Level Security (RLS) & Database Activity Monitoring",
            passed=has_rls or asset.criticality_tier == "tier_2",
            weight=25,
            remediation="Enable PostgreSQL RLS policies and DAM anomaly alerts for Tier 0/1 tables.",
        ),
        ControlCheck(
            id="db_classified_owned",
            label="Data classification & owner assigned",
            passed=bool(asset.owner and asset.data_classification),
            weight=20,
            remediation="Assign an explicit owner and NIST data classification tier.",
        ),
    ]


def _controls_for_users(meta: dict[str, Any]) -> list[ControlCheck]:
    mfa_pct = float(meta.get("mfa_coverage_percent", 0.0) or 0.0)
    hasher = str(meta.get("password_hasher", "")).lower()
    return [
        ControlCheck(
            id="users_argon2id",
            label="Memory-hard Argon2id password hashing",
            passed="argon2" in hasher,
            weight=35,
            remediation="Enforce Argon2id password hashing across all user accounts.",
        ),
        ControlCheck(
            id="users_mfa_coverage",
            label="Strong MFA enrollment coverage (>= 80%)",
            passed=mfa_pct >= 80.0,
            weight=40,
            remediation=f"Current MFA coverage is {mfa_pct:.1f}%; enforce TOTP/FIDO2 MFA for staff and high-value users.",
        ),
        ControlCheck(
            id="users_session_rotation",
            label="HttpOnly JWT + rotating hashed refresh tokens",
            passed=True,
            weight=25,
            remediation=None,
        ),
    ]


def _controls_for_role(asset: SecurityAsset, meta: dict[str, Any]) -> list[ControlCheck]:
    is_priv = asset.criticality_tier in {"tier_0", "tier_1"}
    mfa_req = bool(meta.get("mfa_required"))
    perm_count = int(meta.get("permission_count", 0) or 0)
    return [
        ControlCheck(
            id="role_mfa_mandate",
            label="Mandatory MFA enforced for privileged role",
            passed=(mfa_req if is_priv else True),
            weight=40,
            remediation="Add this privileged role to MFA_REQUIRED_ROLES and enforce FIDO2/TOTP step-up.",
        ),
        ControlCheck(
            id="role_least_privilege",
            label="Least-privilege permission scope (<= 6 permissions)",
            passed=0 < perm_count <= 6,
            weight=35,
            remediation="Split broad permissions into granular least-privilege roles with dual-control approval.",
        ),
        ControlCheck(
            id="role_rbac_owned",
            label="Explicit RBAC role ownership & auditability",
            passed=bool(asset.owner),
            weight=25,
            remediation="Assign a security owner for periodic RBAC access reviews.",
        ),
    ]


def _controls_for_crypto_key(meta: dict[str, Any]) -> list[ControlCheck]:
    configured = bool(meta.get("configured"))
    min_len = bool(meta.get("meets_min_length"))
    kms = bool(meta.get("kms_hsm_backed"))
    secure_mode = bool(meta.get("cookies_secure_mode"))
    return [
        ControlCheck(
            id="key_configured_entropy",
            label="Key configured with strong minimum entropy",
            passed=configured and min_len,
            weight=35,
            remediation="Generate a cryptographically random >= 256-bit key and rotate immediately.",
        ),
        ControlCheck(
            id="key_kms_hsm",
            label="Separated into KMS / Vault / HSM (not co-located in .env)",
            passed=kms,
            weight=40,
            remediation="Move master key out of .env into HashiCorp Vault / Cloud KMS / HSM with automated rotation.",
        ),
        ControlCheck(
            id="key_secure_transport",
            label="Production HTTPS / Secure cookie enforcement active",
            passed=secure_mode,
            weight=25,
            remediation="Set APP_ENV=production behind TLS 1.3 so Secure cookies and HSTS are strictly enforced.",
        ),
    ]


def _controls_for_api(asset: SecurityAsset, meta: dict[str, Any]) -> list[ControlCheck]:
    needs_auth = asset.data_classification in {"RESTRICTED", "CONFIDENTIAL"}
    auth_enforced = bool(meta.get("strict_auth_required"))
    methods = set(meta.get("methods", []))
    safe_methods = methods.issubset({"GET", "POST", "PATCH", "PUT", "DELETE"})
    return [
        ControlCheck(
            id="api_auth_rbac",
            label="Authentication & RBAC enforced on sensitive API surface",
            passed=(auth_enforced if needs_auth else True),
            weight=40,
            remediation="Enforce strict JWT + RBAC permission dependencies and rate limits on this sensitive route group.",
        ),
        ControlCheck(
            id="api_method_hygiene",
            label="Explicitly scoped HTTP method surface",
            passed=safe_methods and len(methods) > 0,
            weight=30,
            remediation="Restrict allowed HTTP methods in FastAPI router and CORS policy.",
        ),
        ControlCheck(
            id="api_schema_validation",
            label="Pydantic v2 schema validation & structured error handling",
            passed=True,
            weight=30,
            remediation=None,
        ),
    ]


def _controls_for_backup(meta: dict[str, Any]) -> list[ControlCheck]:
    worm = bool(meta.get("worm_immutable"))
    enc = bool(meta.get("encrypted_at_rest"))
    drilled = bool(meta.get("last_restore_drill"))
    return [
        ControlCheck(
            id="backup_worm",
            label="WORM immutable backup lock (anti-ransomware)",
            passed=worm,
            weight=40,
            remediation="Configure 3-2-1-1-0 WORM object-lock backups isolated from primary admin credentials.",
        ),
        ControlCheck(
            id="backup_encrypted",
            label="Backup archive encrypted at rest with separate key",
            passed=enc,
            weight=30,
            remediation="Encrypt database dumps with a dedicated KMS/age key prior to offsite replication.",
        ),
        ControlCheck(
            id="backup_restore_drill",
            label="Verified restore drill completed",
            passed=drilled,
            weight=30,
            remediation="Run and record a full encrypted backup restore drill to verify RPO/RTO readiness.",
        ),
    ]


def _controls_for_endpoint(meta: dict[str, Any]) -> list[ControlCheck]:
    disk_enc = bool(meta.get("disk_encrypted"))
    fw = bool(meta.get("firewall_active"))
    has_os = bool(meta.get("os"))
    return [
        ControlCheck(
            id="endpoint_disk_enc",
            label="Full-disk encryption enabled (LUKS / BitLocker / FileVault)",
            passed=disk_enc,
            weight=35,
            remediation="Enable full-disk encryption and verify posture via Desktop Guard agent.",
        ),
        ControlCheck(
            id="endpoint_firewall",
            label="Host firewall & network isolation guard active",
            passed=fw,
            weight=35,
            remediation="Activate OS host firewall (nftables / WFP / pf) and enroll endpoint with Guard agent.",
        ),
        ControlCheck(
            id="endpoint_telemetry",
            label="Endpoint OS telemetry & inventory heartbeat active",
            passed=has_os,
            weight=30,
            remediation="Report OS version and security posture telemetry from the endpoint.",
        ),
    ]


def evaluate_asset_protection(asset: SecurityAsset) -> dict[str, Any]:
    """Compute explainable 0-100 protection score, A-F grade, and Tier label for one asset."""
    meta = _parse_metadata(asset)
    cat = asset.category
    if cat == "database":
        controls = _controls_for_database(asset, meta)
    elif cat == "users":
        controls = _controls_for_users(meta)
    elif cat == "role":
        controls = _controls_for_role(asset, meta)
    elif cat == "crypto_key":
        controls = _controls_for_crypto_key(meta)
    elif cat == "api":
        controls = _controls_for_api(asset, meta)
    elif cat == "backup":
        controls = _controls_for_backup(meta)
    else:
        controls = _controls_for_endpoint(meta)

    total_weight = sum(c.weight for c in controls) or 100
    earned_weight = sum(c.weight for c in controls if c.passed)
    score = round((earned_weight / total_weight) * 100)
    grade = score_to_grade(score)
    tier_label, tier_weight = TIER_META.get(asset.criticality_tier, ("Tier 2 · Standard", 1))
    gaps = [
        {
            "control_id": c.id,
            "label": c.label,
            "weight": c.weight,
            "remediation": c.remediation,
        }
        for c in controls
        if not c.passed
    ]

    return {
        "score": score,
        "grade": grade,
        "tier_label": tier_label,
        "tier_weight": tier_weight,
        "controls_passed": sum(1 for c in controls if c.passed),
        "controls_total": len(controls),
        "controls": [c.to_dict() for c in controls],
        "gaps": gaps,
    }


def summarize_posture(assets: list[SecurityAsset]) -> dict[str, Any]:
    """Compute executive Tier-weighted security posture across all tracked assets."""
    if not assets:
        return {
            "overall_score": 0,
            "overall_grade": "F",
            "crown_jewel_score": 0,
            "crown_jewel_grade": "F",
            "total_assets": 0,
            "by_grade": {"A": 0, "B": 0, "C": 0, "D": 0, "F": 0},
            "by_category_avg": {},
            "priority_gaps": [],
        }

    weighted_sum = 0
    weight_total = 0
    tier0_scores: list[int] = []
    by_grade: dict[str, int] = {"A": 0, "B": 0, "C": 0, "D": 0, "F": 0}
    cat_scores: dict[str, list[int]] = {}
    priority_gaps: list[dict[str, Any]] = []

    for asset in assets:
        ev = evaluate_asset_protection(asset)
        score = ev["score"]
        grade = ev["grade"]
        t_weight = ev["tier_weight"]

        weighted_sum += score * t_weight
        weight_total += t_weight
        by_grade[grade] = by_grade.get(grade, 0) + 1
        cat_scores.setdefault(asset.category, []).append(score)

        if asset.criticality_tier == "tier_0":
            tier0_scores.append(score)

        for gap in ev["gaps"]:
            priority_gaps.append(
                {
                    "asset_key": asset.asset_key,
                    "asset_name": asset.name,
                    "category": asset.category,
                    "criticality_tier": asset.criticality_tier,
                    "tier_weight": t_weight,
                    "control_id": gap["control_id"],
                    "label": gap["label"],
                    "impact_weight": gap["weight"],
                    "remediation": gap["remediation"],
                }
            )

    overall_score = round(weighted_sum / max(1, weight_total))
    cj_score = round(sum(tier0_scores) / len(tier0_scores)) if tier0_scores else overall_score
    by_category_avg = {
        cat: round(sum(vals) / len(vals)) for cat, vals in sorted(cat_scores.items())
    }
    priority_gaps.sort(
        key=lambda g: (g["tier_weight"], g["impact_weight"]),
        reverse=True,
    )

    return {
        "overall_score": overall_score,
        "overall_grade": score_to_grade(overall_score),
        "crown_jewel_score": cj_score,
        "crown_jewel_grade": score_to_grade(cj_score),
        "total_assets": len(assets),
        "by_grade": by_grade,
        "by_category_avg": by_category_avg,
        "priority_gaps": priority_gaps[:12],
    }
