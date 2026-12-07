"""Global Threat-News Learner & Internal Asset Correlator (Wave 4 · w13-3).

Ingests global threat intelligence (active ransomware, infostealers, RATs,
AI social-engineering campaigns, CISA KEV CVEs, and custom breaking advisories),
correlates each outside attack directly to live internal SecurityAssets (DBs,
users, roles, keys, APIs, backups, endpoints), and generates concrete
international-bank strengthening plans where gaps exist.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.db.models.asset import SecurityAsset
from app.services.asset_scoring import evaluate_asset_protection
from app.services.sbom_correlator import load_cisa_kev


@dataclass(slots=True)
class ThreatAdvisory:
    threat_id: str
    title: str
    family: str
    severity: str  # CRITICAL | HIGH | MEDIUM
    vector: str
    target_categories: tuple[str, ...]
    required_controls: tuple[str, ...]
    summary: str
    bank_strengthening: tuple[str, ...]
    source: str = "global_threat_intel"
    cves: tuple[str, ...] = ()


# Curated active global threat feed covering major real-world threat families
_ACTIVE_GLOBAL_THREATS: tuple[ThreatAdvisory, ...] = (
    ThreatAdvisory(
        threat_id="THREAT-RANSOM-01",
        title="LockBit / Akira / Cl0p Critical Infrastructure Ransomware",
        family="Ransomware & Data Extortion",
        severity="CRITICAL",
        vector="Initial access via unpatched edge services or stolen admin creds -> DB encryption & backup deletion",
        target_categories=("backup", "database"),
        required_controls=("backup_worm", "backup_encrypted", "backup_restore_drill", "db_rls_dam"),
        summary=(
            "Active ransomware groups target financial and government databases and explicitly "
            "destroy online backups before encrypting primary PostgreSQL volumes."
        ),
        bank_strengthening=(
            "Enforce 3-2-1-1-0 WORM immutable backups isolated from primary admin credentials.",
            "Enable PostgreSQL Row-Level Security (RLS) & real-time Database Activity Monitoring (DAM).",
            "Execute quarterly encrypted backup restore drills and verify offline RPO/RTO.",
        ),
    ),
    ThreatAdvisory(
        threat_id="THREAT-STEALER-02",
        title="Lumma / Agent Tesla / Formbook / AsyncRAT Infostealers",
        family="Credential & Token Infostealer",
        severity="CRITICAL",
        vector="Malicious downloads, clipboard hijacking & host credential/env scraping",
        target_categories=("crypto_key", "endpoint", "users"),
        required_controls=("key_kms_hsm", "endpoint_disk_enc", "endpoint_firewall", "users_mfa_coverage"),
        summary=(
            "Infostealer malware harvests browser session cookies, clipboard secrets, and local .env "
            "files to bypass password authentication and hijack privileged sessions."
        ),
        bank_strengthening=(
            "Move all master keys out of .env into HashiCorp Vault / Cloud KMS / HSM.",
            "Deploy Desktop Guard download & clipboard protection plus full-disk encryption (LUKS/BitLocker).",
            "Enforce FIDO2/WebAuthn hardware MFA and short-lived admin sessions.",
        ),
    ),
    ThreatAdvisory(
        threat_id="THREAT-WORM-03",
        title="Raspberry Robin / PlugX / Mirai Endpoint & Lateral-Movement Malware",
        family="USB / Network Worm & RAT",
        severity="HIGH",
        vector="Infected USB/removable media, exposed host ports & unsegmented east-west networks",
        target_categories=("endpoint", "api"),
        required_controls=("endpoint_firewall", "endpoint_disk_enc", "api_auth_rbac"),
        summary=(
            "Removable-media worms and RATs establish persistent beacons on Linux/Windows hosts "
            "and pivot across internal APIs lacking strict micro-segmentation."
        ),
        bank_strengthening=(
            "Enforce OS host firewall isolation (nftables/WFP/pf) and removable-media SHA-256 scanning.",
            "Segment data-center zones with east-west mTLS 1.3 and strict RBAC on all sensitive APIs.",
        ),
    ),
    ThreatAdvisory(
        threat_id="THREAT-AISOCENG-04",
        title="AI-Driven Deepfake Phishing & Tailored Social Engineering",
        family="AI Social Engineering",
        severity="HIGH",
        vector="Voice/video deepfakes & hyper-personalized lures targeting staff and bank customers",
        target_categories=("role", "users"),
        required_controls=("role_mfa_mandate", "users_mfa_coverage"),
        summary=(
            "Attackers combine generative AI lures with real-time phishing kits to steal OTPs and "
            "trick privileged staff into approving fraudulent transfers or policy changes."
        ),
        bank_strengthening=(
            "Upgrade staff from SMS/TOTP to phishing-resistant FIDO2/WebAuthn hardware keys.",
            "Enforce Four-Eyes Dual Control approval for all sensitive admin & containment actions.",
            "Publish rapid localized advisories & run interactive phishing drills across EN/RW/FR.",
        ),
    ),
    ThreatAdvisory(
        threat_id="THREAT-PQC-05",
        title="Harvest-Now-Decrypt-Later (Quantum Risk) & Legacy TLS Downgrades",
        family="Cryptographic Longevity & MITM",
        severity="MEDIUM",
        vector="Passive interception of encrypted traffic & long-lived archives for future decryption",
        target_categories=("crypto_key", "database"),
        required_controls=("key_secure_transport", "key_kms_hsm", "db_field_crypto"),
        summary=(
            "Nation-state actors capture encrypted traffic and long-retention database archives today "
            "to decrypt later as quantum computing advances."
        ),
        bank_strengthening=(
            "Enforce TLS 1.3 with hybrid post-quantum key exchange (ML-KEM) readiness and HSTS.",
            "Use AES-256/Fernet envelope encryption with automated KMS key rotation for Tier-0 DBs.",
        ),
    ),
)


def _correlate_single_advisory(
    adv: ThreatAdvisory,
    assets: list[SecurityAsset],
    eval_cache: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    matched_assets: list[dict[str, Any]] = []
    exposed_count = 0

    for asset in assets:
        if asset.category not in adv.target_categories:
            continue
        ev = eval_cache[asset.asset_key]
        failed_ids = {g["control_id"] for g in ev["gaps"]}
        relevant_gaps = [
            g for g in ev["gaps"] if not adv.required_controls or g["control_id"] in adv.required_controls
        ]
        is_exposed = bool(relevant_gaps) or (
            asset.criticality_tier == "tier_0" and ev["score"] < 70 and bool(failed_ids)
        )
        if is_exposed:
            exposed_count += 1

        matched_assets.append(
            {
                "asset_key": asset.asset_key,
                "asset_name": asset.name,
                "category": asset.category,
                "criticality_tier": asset.criticality_tier,
                "protection_score": ev["score"],
                "protection_grade": ev["grade"],
                "exposure": "EXPOSED" if is_exposed else "GUARDED",
                "relevant_gaps": [g["label"] for g in relevant_gaps],
            }
        )

    matched_assets.sort(
        key=lambda m: (0 if m["exposure"] == "EXPOSED" else 1, m["protection_score"])
    )
    overall_status = "EXPOSED" if exposed_count > 0 else "GUARDED"

    return {
        "threat_id": adv.threat_id,
        "title": adv.title,
        "family": adv.family,
        "severity": adv.severity,
        "source": adv.source,
        "cves": list(adv.cves),
        "vector": adv.vector,
        "summary": adv.summary,
        "exposure_status": overall_status,
        "exposed_asset_count": exposed_count,
        "matched_asset_count": len(matched_assets),
        "matched_assets": matched_assets[:10],
        "strengthening_plan": list(adv.bank_strengthening),
    }


def run_threat_learner(
    assets: list[SecurityAsset],
    *,
    extra_advisories: list[ThreatAdvisory] | None = None,
    include_live_kev: bool = False,
) -> dict[str, Any]:
    """Correlate global outside threats & CVEs directly against live internal assets."""
    eval_cache = {a.asset_key: evaluate_asset_protection(a) for a in assets}

    advisories: list[ThreatAdvisory] = list(_ACTIVE_GLOBAL_THREATS)
    if extra_advisories:
        advisories = list(extra_advisories) + advisories

    kev_live = False
    if include_live_kev:
        kev_map, kev_live = load_cisa_kev(offline=False)
        for cve_id, info in list(kev_map.items())[:3]:
            advisories.append(
                ThreatAdvisory(
                    threat_id=f"KEV-{cve_id}",
                    title=f"{cve_id} · {info.get('name') or info.get('product', 'Active Exploit')}",
                    family="CISA KEV Active Exploit",
                    severity="CRITICAL",
                    vector=f"Actively exploited vulnerability in {info.get('vendor', 'external')} {info.get('product', 'software')}",
                    target_categories=("api", "endpoint", "database"),
                    required_controls=("api_auth_rbac", "endpoint_firewall", "db_prod_engine"),
                    summary=f"Listed in CISA KEV (ransomware use: {info.get('ransomware_use', 'Unknown')}).",
                    bank_strengthening=(
                        f"Verify SBOM and patch {cve_id} within 24 hours across all affected hosts.",
                        "Apply virtual WAF/firewall rules and monitor SIEM for exploit indicators.",
                    ),
                    source="cisa_kev",
                    cves=(cve_id,),
                )
            )

    correlated = [_correlate_single_advisory(adv, assets, eval_cache) for adv in advisories]
    sev_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    correlated.sort(
        key=lambda c: (
            0 if c["exposure_status"] == "EXPOSED" else 1,
            sev_rank.get(c["severity"], 9),
            -c["exposed_asset_count"],
        )
    )

    exposed_threats = [c for c in correlated if c["exposure_status"] == "EXPOSED"]
    critical_exposed = [c for c in exposed_threats if c["severity"] == "CRITICAL"]

    return {
        "learned_at": datetime.now(UTC).isoformat(),
        "sources": {
            "global_threat_intel": True,
            "cisa_kev_live": kev_live,
            "custom_ingested": len(extra_advisories or []),
        },
        "threats_analyzed": len(correlated),
        "active_exposure_alerts": len(exposed_threats),
        "critical_exposure_alerts": len(critical_exposed),
        "advisories": correlated,
    }


def build_custom_advisory(
    *,
    title: str,
    family: str,
    severity: str,
    vector: str,
    target_categories: list[str],
    summary: str,
    cves: list[str],
    strengthening_plan: list[str],
) -> ThreatAdvisory:
    slug = "".join(ch for ch in title.upper() if ch.isalnum())[:10] or "CUSTOM"
    return ThreatAdvisory(
        threat_id=f"LEARNED-{slug}",
        title=title.strip(),
        family=family.strip(),
        severity=severity.upper(),
        vector=vector.strip(),
        target_categories=tuple(target_categories),
        required_controls=(),
        summary=summary.strip(),
        bank_strengthening=tuple(s.strip() for s in strengthening_plan if s.strip())
        or ("Audit affected assets immediately and apply vendor patches within 24h.",),
        source="ingested_advisory",
        cves=tuple(c.upper().strip() for c in cves if c.strip()),
    )


def summarize_threat_metadata(asset: SecurityAsset) -> dict[str, Any]:
    try:
        return json.loads(asset.metadata_json or "{}")
    except json.JSONDecodeError:
        return {}
