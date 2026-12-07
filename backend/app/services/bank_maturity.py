"""International Bank Maturity Ladder (Wave 4 · w12-4).

Evaluates the live SecurityAsset inventory against three progressive tiers:
  - L1_BASELINE   : Foundational Zero-Trust & Crypto Hygiene
  - L2_ENTERPRISE : Enterprise Production Hardening & Endpoint Posture
  - L3_BANK_TIER0 : International Bank / Gov / Data-Center (PCI-DSS 4.0 · SWIFT CSP · NIST 800-53)
"""

from __future__ import annotations

import json
from typing import Any

from app.db.models.asset import SecurityAsset


def _meta(asset: SecurityAsset) -> dict[str, Any]:
    try:
        parsed = json.loads(asset.metadata_json or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def _req(
    req_id: str,
    title: str,
    standards: list[str],
    passed: bool,
    evidence: str,
    upgrade_action: str,
) -> dict[str, Any]:
    return {
        "id": req_id,
        "title": title,
        "standards": standards,
        "passed": passed,
        "evidence": evidence,
        "upgrade_action": None if passed else upgrade_action,
    }


def evaluate_bank_maturity(assets: list[SecurityAsset]) -> dict[str, Any]:
    """Evaluate live asset inventory against L1 Baseline -> L2 Enterprise -> L3 Bank Tier 0."""
    by_cat: dict[str, list[SecurityAsset]] = {}
    for a in assets:
        by_cat.setdefault(a.category, []).append(a)

    dbs = by_cat.get("database", [])
    users_assets = by_cat.get("users", [])
    roles = by_cat.get("role", [])
    keys = by_cat.get("crypto_key", [])
    backups = by_cat.get("backup", [])
    endpoints = by_cat.get("endpoint", [])

    # ---- L1: Baseline Security ----
    has_inventory = len(assets) >= 5 and len(by_cat) >= 5
    argon2_ok = any("argon2" in str(_meta(u).get("password_hasher", "")).lower() for u in users_assets)
    priv_roles = [r for r in roles if r.criticality_tier in {"tier_0", "tier_1"}]
    priv_mfa_ok = bool(priv_roles) and all(bool(_meta(r).get("mfa_required")) for r in priv_roles)
    restricted_dbs = [d for d in dbs if d.data_classification == "RESTRICTED"]
    pii_crypto_ok = bool(restricted_dbs) and any(
        bool(_meta(d).get("field_encryption_or_hashing")) for d in restricted_dbs
    )

    l1_reqs = [
        _req(
            "l1_inventory",
            "Live Crown-Jewel Asset Inventory & Data Classification",
            ["NIST 800-53 CM-8", "PCI-DSS 4.0 §2.4"],
            has_inventory,
            f"{len(assets)} assets discovered across {len(by_cat)} categories.",
            "Run live asset discovery across DBs, users, roles, keys, APIs, backups, and endpoints.",
        ),
        _req(
            "l1_argon2",
            "Argon2id Memory-Hard Password Hashing & Rotating JWT",
            ["NIST 800-63B", "OWASP ASVS 2.4"],
            argon2_ok,
            "Argon2id active on user identity directory." if argon2_ok else "Argon2id not detected.",
            "Enforce Argon2id hashing and HttpOnly rotating refresh tokens.",
        ),
        _req(
            "l1_priv_mfa",
            "Mandatory MFA Policy on Privileged Staff Roles",
            ["PCI-DSS 4.0 §8.4", "SWIFT CSP 4.2"],
            priv_mfa_ok,
            f"{len(priv_roles)} privileged roles enforce mandatory MFA." if priv_mfa_ok else "Privileged role missing MFA mandate.",
            "Add all admin, analyst, and auditor roles to MFA_REQUIRED_ROLES.",
        ),
        _req(
            "l1_pii_crypto",
            "Encryption / Hashing of Restricted PII & Credential Tables",
            ["PCI-DSS 4.0 §3.5", "NIST 800-53 SC-28"],
            pii_crypto_ok,
            "Restricted PII & credential tables protected with Fernet/Argon2id/HMAC."
            if pii_crypto_ok
            else "No encrypted restricted tables detected.",
            "Encrypt sensitive columns with Fernet/AES and hash all tokens/passwords.",
        ),
    ]

    # ---- L2: Enterprise Defense ----
    prod_pg_ok = bool(dbs) and all(
        str(_meta(d).get("engine", "")).lower() in {"postgresql", "postgres"} for d in dbs
    )
    tls_cookies_ok = bool(keys) and all(bool(_meta(k).get("cookies_secure_mode")) for k in keys)
    mfa_cov_ok = bool(users_assets) and all(
        float(_meta(u).get("mfa_coverage_percent", 0.0) or 0.0) >= 80.0 for u in users_assets
    )
    endpoints_hardened = bool(endpoints) and all(
        bool(_meta(e).get("disk_encrypted")) and bool(_meta(e).get("firewall_active"))
        for e in endpoints
    )

    l2_reqs = [
        _req(
            "l2_postgres",
            "Production PostgreSQL Persistence (Zero Local SQLite)",
            ["PCI-DSS 4.0 §2.2", "NIST 800-53 SC-8"],
            prod_pg_ok,
            "All database assets running on PostgreSQL." if prod_pg_ok else "Non-PostgreSQL database engine detected.",
            "Migrate all active workloads to TLS-hardened PostgreSQL.",
        ),
        _req(
            "l2_tls_cookies",
            "Production HTTPS & Secure Cookie Enforcement",
            ["PCI-DSS 4.0 §4.2", "NIST 800-53 SC-8(1)"],
            tls_cookies_ok,
            "Secure cookie / HTTPS production mode active." if tls_cookies_ok else "Running in plain-HTTP dev/test mode.",
            "Set APP_ENV=production behind TLS 1.3 with HSTS enabled.",
        ),
        _req(
            "l2_mfa_coverage",
            "High MFA Enrollment Coverage (>= 80% of Accounts)",
            ["SWIFT CSP 4.2", "NIST 800-53 IA-2(1)"],
            mfa_cov_ok,
            "MFA enrollment meets >= 80% threshold." if mfa_cov_ok else "MFA coverage is currently below 80%.",
            "Enforce MFA onboarding for all operators and high-risk accounts.",
        ),
        _req(
            "l2_endpoint_posture",
            "Full-Disk Encryption & Host Firewall on All Endpoints",
            ["CIS Controls v8 #3/#4", "NIST 800-53 SC-28"],
            endpoints_hardened,
            "All tracked endpoints report disk encryption + active firewall."
            if endpoints_hardened
            else "One or more endpoints lack full-disk encryption or host firewall.",
            "Enroll Linux/Windows/macOS hosts with Desktop Guard and enforce LUKS/BitLocker + firewall.",
        ),
    ]

    # ---- L3: International Bank / Gov / Data-Center (Tier 0) ----
    tier0_keys = [k for k in keys if k.criticality_tier == "tier_0"]
    kms_hsm_ok = bool(tier0_keys) and all(bool(_meta(k).get("kms_hsm_backed")) for k in tier0_keys)
    tier0_dbs = [d for d in dbs if d.criticality_tier == "tier_0"]
    rls_dam_ok = bool(tier0_dbs) and all(bool(_meta(d).get("rls_enabled")) for d in tier0_dbs)
    worm_backup_ok = bool(backups) and all(
        bool(_meta(b).get("worm_immutable"))
        and bool(_meta(b).get("encrypted_at_rest"))
        and bool(_meta(b).get("last_restore_drill"))
        for b in backups
    )
    dual_control_ok = any(bool(_meta(e).get("dual_control_enforced")) for e in endpoints)

    l3_reqs = [
        _req(
            "l3_kms_hsm",
            "KMS / Vault / HSM Key Separation (Zero Master Keys in .env)",
            ["PCI-DSS 4.0 §3.6", "SWIFT CSP 5.1", "NIST 800-53 SC-12"],
            kms_hsm_ok,
            "All Tier-0 cryptographic keys backed by KMS/HSM." if kms_hsm_ok else "Tier-0 keys still co-located in .env.",
            "Migrate JWT, HMAC, and Fernet master keys into HashiCorp Vault / Cloud KMS / HSM with automated rotation.",
        ),
        _req(
            "l3_rls_dam",
            "PostgreSQL Row-Level Security (RLS) & Database Activity Monitoring",
            ["PCI-DSS 4.0 §7.2", "NIST 800-53 AC-3 / AU-6"],
            rls_dam_ok,
            "RLS & DAM enabled across all Tier-0 tables." if rls_dam_ok else "Tier-0 tables do not yet enforce PostgreSQL RLS.",
            "Enable PostgreSQL RLS policies and real-time DAM anomaly alerts on Tier-0 tables.",
        ),
        _req(
            "l3_worm_backup",
            "3-2-1-1-0 WORM Immutable Encrypted Backups + Restore Drill",
            ["SWIFT CSP 6.4", "NIST 800-53 CP-9 / CP-10"],
            worm_backup_ok,
            "WORM immutable encrypted backups with verified restore drill."
            if worm_backup_ok
            else "Primary backup vault lacks WORM immutability, encryption, or verified restore drill.",
            "Configure WORM object-lock encrypted backups and execute a documented restore drill.",
        ),
        _req(
            "l3_four_eyes",
            "5-Zone Micro-Segmentation, FIDO2 Hardware MFA & Four-Eyes Dual Control",
            ["SWIFT CSP 2.1", "PCI-DSS 4.0 §1.3", "NIST 800-53 AC-5"],
            dual_control_ok,
            "Dual-control & FIDO2 hardware enforcement active." if dual_control_ok else "Four-eyes dual-control approval not yet enforced.",
            "Enable FIDO2/WebAuthn hardware tokens and dual-admin approval for destructive/containment actions.",
        ),
    ]

    def _build_stage(code: str, name: str, subtitle: str, reqs: list[dict[str, Any]]) -> dict[str, Any]:
        passed = sum(1 for r in reqs if r["passed"])
        total = len(reqs)
        pct = round((passed / total) * 100) if total else 0
        return {
            "code": code,
            "name": name,
            "subtitle": subtitle,
            "passed_count": passed,
            "total_count": total,
            "readiness_percent": pct,
            "achieved": passed == total and total > 0,
            "requirements": reqs,
        }

    stages = [
        _build_stage(
            "L1_BASELINE",
            "Level 1 · Baseline Security",
            "Zero-Trust Auth, Argon2id, Privileged MFA & Live Asset Classification",
            l1_reqs,
        ),
        _build_stage(
            "L2_ENTERPRISE",
            "Level 2 · Enterprise Defense",
            "Production PostgreSQL, TLS 1.3, High MFA Coverage & Endpoint Posture",
            l2_reqs,
        ),
        _build_stage(
            "L3_BANK_TIER0",
            "Level 3 · International Bank / Gov Tier 0",
            "PCI-DSS 4.0 · SWIFT CSP · NIST 800-53 (HSM/KMS, RLS, WORM, Four-Eyes)",
            l3_reqs,
        ),
    ]

    if stages[2]["achieved"] and stages[1]["achieved"] and stages[0]["achieved"]:
        current = "L3_BANK_TIER0"
        next_target = None
    elif stages[1]["achieved"] and stages[0]["achieved"]:
        current = "L2_ENTERPRISE"
        next_target = "L3_BANK_TIER0"
    elif stages[0]["achieved"]:
        current = "L1_BASELINE"
        next_target = "L2_ENTERPRISE"
    else:
        current = "PRE_BASELINE"
        next_target = "L1_BASELINE"

    all_reqs = l1_reqs + l2_reqs + l3_reqs
    overall_pct = round((sum(1 for r in all_reqs if r["passed"]) / len(all_reqs)) * 100)

    return {
        "current_level": current,
        "next_target_level": next_target,
        "overall_bank_readiness_percent": overall_pct,
        "frameworks": ["PCI-DSS 4.0", "SWIFT CSP", "NIST 800-53"],
        "stages": stages,
    }
