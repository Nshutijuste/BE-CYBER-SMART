"""Live Asset Inventory & Data Classification Engine (Wave 4 · w12-1).

Introspects the running BeCyberSmart environment across 7 asset categories:
  1. database   — live SQL tables, row counts, encryption & sensitivity class
  2. users      — live user directory, MFA coverage, active session counts
  3. role       — RBAC roles, permission sets, MFA mandate, member counts
  4. crypto_key — cryptographic keys & secrets posture (ZERO secret leakage)
  5. api        — live FastAPI /api/v1/* route groups & HTTP methods
  6. backup     — database backup & WORM immutability posture
  7. endpoint   — API host + enrolled servers / Desktop & Mobile endpoints
"""

from __future__ import annotations

import json
import platform
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI
from sqlalchemy import func, inspect, select, table
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.permissions import MFA_REQUIRED_ROLES, ROLE_PERMISSIONS
from app.db.models.asset import SecurityAsset
from app.db.models.mfa_credential import MfaCredential
from app.db.models.refresh_token import RefreshToken
from app.db.models.user import Role, User
from app.services.asset_scoring import evaluate_asset_protection

VALID_CATEGORIES = frozenset(
    {"database", "users", "role", "crypto_key", "api", "backup", "endpoint"}
)
VALID_CLASSIFICATIONS = frozenset({"PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"})
VALID_TIERS = frozenset({"tier_0", "tier_1", "tier_2"})

# Table classification map (table_name -> (classification, tier, owner, encrypted_fields))
_TABLE_POLICY: dict[str, tuple[str, str, str, bool]] = {
    "users": ("RESTRICTED", "tier_0", "identity-team", True),
    "mfa_credentials": ("RESTRICTED", "tier_0", "identity-team", True),
    "refresh_tokens": ("RESTRICTED", "tier_0", "identity-team", True),
    "scam_reports": ("RESTRICTED", "tier_0", "incident-response", True),
    "audit_entries": ("RESTRICTED", "tier_0", "security-ops", False),
    "security_assets": ("CONFIDENTIAL", "tier_0", "platform-security", False),
    "known_devices": ("CONFIDENTIAL", "tier_1", "identity-team", False),
    "login_attempts": ("CONFIDENTIAL", "tier_1", "identity-team", False),
    "institutions": ("CONFIDENTIAL", "tier_1", "trust-registry", False),
    "official_senders": ("CONFIDENTIAL", "tier_1", "trust-registry", False),
    "brand_impersonation_alerts": ("CONFIDENTIAL", "tier_1", "threat-intel", False),
    "roles": ("INTERNAL", "tier_1", "identity-team", False),
    "lesson_progress": ("INTERNAL", "tier_2", "education", False),
    "content_reviews": ("INTERNAL", "tier_2", "education", False),
    "phishing_simulations": ("INTERNAL", "tier_2", "education", False),
    "community_alerts": ("PUBLIC", "tier_2", "threat-intel", False),
    "content_items": ("PUBLIC", "tier_2", "education", False),
    "content_translations": ("PUBLIC", "tier_2", "education", False),
    "content_audiences": ("PUBLIC", "tier_2", "education", False),
    "kb_chunks": ("PUBLIC", "tier_2", "ai-triage", False),
}

_API_GROUP_POLICY: dict[str, tuple[str, str, bool]] = {
    "auth": ("RESTRICTED", "tier_0", False),
    "admin": ("RESTRICTED", "tier_0", True),
    "assets": ("RESTRICTED", "tier_0", True),
    "reports": ("RESTRICTED", "tier_0", False),
    "me": ("CONFIDENTIAL", "tier_0", True),
    "institutions": ("CONFIDENTIAL", "tier_1", False),
    "detect": ("CONFIDENTIAL", "tier_1", False),
    "triage": ("CONFIDENTIAL", "tier_1", False),
    "alerts": ("INTERNAL", "tier_2", False),
    "learn": ("PUBLIC", "tier_2", False),
    "health": ("PUBLIC", "tier_2", False),
}


@dataclass(slots=True)
class DiscoveredAsset:
    asset_key: str
    name: str
    category: str
    data_classification: str
    criticality_tier: str
    owner: str
    source: str
    metadata: dict[str, Any]


def _safe_row_count(db: Session, table_name: str) -> int | None:
    try:
        tbl = table(table_name)
        count = db.execute(select(func.count()).select_from(tbl)).scalar()
        return int(count or 0)
    except SQLAlchemyError:
        return None


def _discover_databases(db: Session) -> list[DiscoveredAsset]:
    bind = db.get_bind()
    inspector = inspect(bind)
    dialect = bind.dialect.name
    table_names = sorted(inspector.get_table_names())
    results: list[DiscoveredAsset] = []

    for tbl_name in table_names:
        if tbl_name == "alembic_version":
            continue
        classification, tier, owner, has_encrypted = _TABLE_POLICY.get(
            tbl_name, ("INTERNAL", "tier_2", "platform-dba", False)
        )
        rows = _safe_row_count(db, tbl_name)
        results.append(
            DiscoveredAsset(
                asset_key=f"db:{tbl_name}",
                name=f"Database Table · {tbl_name}",
                category="database",
                data_classification=classification,
                criticality_tier=tier,
                owner=owner,
                source="auto_discovered",
                metadata={
                    "engine": dialect,
                    "table": tbl_name,
                    "row_count": rows,
                    "field_encryption_or_hashing": has_encrypted,
                },
            )
        )
    return results


def _discover_users_and_roles(db: Session) -> list[DiscoveredAsset]:
    results: list[DiscoveredAsset] = []
    total_users = int(db.execute(select(func.count()).select_from(User)).scalar() or 0)
    mfa_enrolled = int(
        db.execute(
            select(func.count()).select_from(MfaCredential).where(MfaCredential.enabled.is_(True))
        ).scalar()
        or 0
    )
    active_sessions = int(
        db.execute(
            select(func.count())
            .select_from(RefreshToken)
            .where(RefreshToken.revoked_at.is_(None))
        ).scalar()
        or 0
    )

    mfa_pct = round((mfa_enrolled / total_users) * 100, 1) if total_users > 0 else 0.0
    results.append(
        DiscoveredAsset(
            asset_key="users:directory",
            name="User Identity Directory",
            category="users",
            data_classification="RESTRICTED",
            criticality_tier="tier_0",
            owner="identity-team",
            source="auto_discovered",
            metadata={
                "total_users": total_users,
                "mfa_enrolled_users": mfa_enrolled,
                "mfa_coverage_percent": mfa_pct,
                "active_refresh_sessions": active_sessions,
                "password_hasher": "Argon2id",
            },
        )
    )

    # Count users per role
    role_counts_rows = db.execute(
        select(Role.name, func.count(User.id))
        .outerjoin(User, User.role_id == Role.id)
        .group_by(Role.name)
    ).all()
    role_counts = {str(name): int(cnt) for name, cnt in role_counts_rows}

    for role_name, perms in sorted(ROLE_PERMISSIONS.items()):
        mfa_required = role_name in MFA_REQUIRED_ROLES
        is_priv = role_name in {"system_admin", "analyst", "auditor", "institution_admin"}
        results.append(
            DiscoveredAsset(
                asset_key=f"role:{role_name}",
                name=f"RBAC Role · {role_name}",
                category="role",
                data_classification="RESTRICTED" if is_priv else "CONFIDENTIAL",
                criticality_tier="tier_0" if role_name == "system_admin" else (
                    "tier_1" if is_priv else "tier_2"
                ),
                owner="identity-team",
                source="auto_discovered",
                metadata={
                    "role": role_name,
                    "member_count": role_counts.get(role_name, 0),
                    "permission_count": len(perms),
                    "permissions": sorted(p.value for p in perms),
                    "mfa_required": mfa_required,
                },
            )
        )

    return results


def _discover_crypto_keys(settings: Settings) -> list[DiscoveredAsset]:
    """Inspect cryptographic key posture WITHOUT ever exposing raw secret values."""
    key_specs: list[tuple[str, str, str | None, int]] = [
        (
            "jwt_signing_key",
            "JWT Signing Key (Access Tokens)",
            settings.jwt_signing_key.get_secret_value(),
            32,
        ),
        (
            "hmac_secret",
            "HMAC Keyed Hash Secret (Refresh/Identifiers)",
            settings.hmac_secret.get_secret_value(),
            32,
        ),
        (
            "field_encryption_key",
            "Fernet AES Field Encryption Key (PII/Reports)",
            settings.field_encryption_key.get_secret_value(),
            32,
        ),
        (
            "database_url",
            "Primary Database Connection Credential",
            settings.database_url.get_secret_value(),
            16,
        ),
        (
            "virustotal_api_key",
            "VirusTotal Threat-Intel API Key",
            settings.virustotal_api_key.get_secret_value()
            if settings.virustotal_api_key
            else None,
            16,
        ),
    ]

    results: list[DiscoveredAsset] = []
    for key_id, label, raw_val, min_len in key_specs:
        configured = bool(raw_val and raw_val.strip())
        length_ok = bool(raw_val and len(raw_val.strip()) >= min_len)
        results.append(
            DiscoveredAsset(
                asset_key=f"key:{key_id}",
                name=label,
                category="crypto_key",
                data_classification="RESTRICTED",
                criticality_tier="tier_0" if key_id != "virustotal_api_key" else "tier_1",
                owner="platform-security",
                source="auto_discovered",
                metadata={
                    "configured": configured,
                    "meets_min_length": length_ok,
                    "storage_backend": "env_file",
                    "kms_hsm_backed": False,
                    "cookies_secure_mode": settings.cookies_secure,
                },
            )
        )
    return results


def _discover_apis(app: FastAPI | None) -> list[DiscoveredAsset]:
    if app is None:
        return []

    grouped: dict[str, dict[str, Any]] = {}
    schema = app.openapi()
    paths = schema.get("paths", {})
    for path, operations in paths.items():
        if not isinstance(path, str) or not path.startswith("/api/v1/"):
            continue
        parts = [p for p in path.split("/") if p]
        group = parts[2] if len(parts) >= 3 else "root"
        entry = grouped.setdefault(group, {"paths": [], "methods": set()})
        entry["paths"].append(path)
        if isinstance(operations, dict):
            entry["methods"].update(
                m.upper()
                for m in operations
                if m.lower() in {"get", "post", "put", "patch", "delete"}
            )

    results: list[DiscoveredAsset] = []
    for group, info in sorted(grouped.items()):
        classification, tier, auth_enforced = _API_GROUP_POLICY.get(
            group, ("INTERNAL", "tier_1", False)
        )
        results.append(
            DiscoveredAsset(
                asset_key=f"api:/api/v1/{group}",
                name=f"API Surface · /api/v1/{group}",
                category="api",
                data_classification=classification,
                criticality_tier=tier,
                owner="api-security",
                source="auto_discovered",
                metadata={
                    "prefix": f"/api/v1/{group}",
                    "endpoint_count": len(info["paths"]),
                    "methods": sorted(info["methods"]),
                    "strict_auth_required": auth_enforced,
                },
            )
        )
    return results


def _discover_backups_and_host(settings: Settings) -> list[DiscoveredAsset]:
    return [
        DiscoveredAsset(
            asset_key="backup:postgres_primary",
            name="Primary PostgreSQL Backup Vault",
            category="backup",
            data_classification="RESTRICTED",
            criticality_tier="tier_0",
            owner="platform-dba",
            source="auto_discovered",
            metadata={
                "target_policy": "3-2-1-1-0 WORM",
                "worm_immutable": False,
                "encrypted_at_rest": False,
                "last_restore_drill": None,
                "app_env": settings.app_env,
            },
        ),
        DiscoveredAsset(
            asset_key="endpoint:api_host",
            name=f"Backend API Host ({platform.system()})",
            category="endpoint",
            data_classification="CONFIDENTIAL",
            criticality_tier="tier_0",
            owner="infrastructure",
            source="auto_discovered",
            metadata={
                "os": platform.system(),
                "os_release": platform.release(),
                "architecture": platform.machine(),
                "python_version": platform.python_version(),
                "app_env": settings.app_env,
            },
        ),
    ]


def sync_asset_inventory(
    db: Session,
    app: FastAPI | None = None,
    settings: Settings | None = None,
) -> list[SecurityAsset]:
    """Run live discovery across all 7 categories and upsert into security_assets."""
    cfg = settings or get_settings()
    discovered: list[DiscoveredAsset] = []
    discovered.extend(_discover_databases(db))
    discovered.extend(_discover_users_and_roles(db))
    discovered.extend(_discover_crypto_keys(cfg))
    discovered.extend(_discover_apis(app))
    discovered.extend(_discover_backups_and_host(cfg))

    now = datetime.now(UTC)
    existing_map = {
        row.asset_key: row
        for row in db.execute(select(SecurityAsset)).scalars().all()
    }

    for item in discovered:
        row = existing_map.get(item.asset_key)
        meta_str = json.dumps(item.metadata, sort_keys=True)
        if row is None:
            row = SecurityAsset(
                asset_key=item.asset_key,
                name=item.name,
                category=item.category,
                data_classification=item.data_classification,
                criticality_tier=item.criticality_tier,
                owner=item.owner,
                source=item.source,
                metadata_json=meta_str,
                last_seen_at=now,
            )
            db.add(row)
        else:
            row.name = item.name
            row.category = item.category
            row.metadata_json = meta_str
            row.last_seen_at = now
            # Preserve manual reclassification if an admin explicitly overrode it
            if row.source == "auto_discovered":
                row.data_classification = item.data_classification
                row.criticality_tier = item.criticality_tier
                row.owner = item.owner

    db.commit()
    return list(
        db.execute(
            select(SecurityAsset).order_by(
                SecurityAsset.criticality_tier.asc(),
                SecurityAsset.category.asc(),
                SecurityAsset.asset_key.asc(),
            )
        )
        .scalars()
        .all()
    )


def register_manual_asset(
    db: Session,
    *,
    asset_key: str,
    name: str,
    category: str,
    data_classification: str,
    criticality_tier: str,
    owner: str,
    metadata: dict[str, Any],
    source: str = "manual",
) -> SecurityAsset:
    existing = db.execute(
        select(SecurityAsset).where(SecurityAsset.asset_key == asset_key)
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    meta_str = json.dumps(metadata, sort_keys=True)
    if existing is not None:
        existing.name = name
        existing.category = category
        existing.data_classification = data_classification
        existing.criticality_tier = criticality_tier
        existing.owner = owner
        existing.source = source
        existing.metadata_json = meta_str
        existing.last_seen_at = now
        db.commit()
        db.refresh(existing)
        return existing

    asset = SecurityAsset(
        asset_key=asset_key,
        name=name,
        category=category,
        data_classification=data_classification,
        criticality_tier=criticality_tier,
        owner=owner,
        source=source,
        metadata_json=meta_str,
        last_seen_at=now,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def update_asset_classification(
    db: Session,
    asset_id: uuid.UUID,
    *,
    data_classification: str | None = None,
    criticality_tier: str | None = None,
    owner: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> SecurityAsset | None:
    asset = db.get(SecurityAsset, asset_id)
    if asset is None:
        return None
    if data_classification is not None:
        asset.data_classification = data_classification
        asset.source = "manual"
    if criticality_tier is not None:
        asset.criticality_tier = criticality_tier
        asset.source = "manual"
    if owner is not None:
        asset.owner = owner
    if metadata is not None:
        current = json.loads(asset.metadata_json or "{}")
        current.update(metadata)
        asset.metadata_json = json.dumps(current, sort_keys=True)
    asset.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(asset)
    return asset


def serialize_asset(asset: SecurityAsset) -> dict[str, Any]:
    try:
        metadata = json.loads(asset.metadata_json or "{}")
    except json.JSONDecodeError:
        metadata = {}
    return {
        "id": str(asset.id),
        "asset_key": asset.asset_key,
        "name": asset.name,
        "category": asset.category,
        "data_classification": asset.data_classification,
        "criticality_tier": asset.criticality_tier,
        "owner": asset.owner,
        "source": asset.source,
        "metadata": metadata,
        "protection": evaluate_asset_protection(asset),
        "last_seen_at": asset.last_seen_at.isoformat() if asset.last_seen_at else None,
    }


def summarize_inventory(assets: list[SecurityAsset]) -> dict[str, Any]:
    by_category: dict[str, int] = {}
    by_classification: dict[str, int] = {}
    by_tier: dict[str, int] = {}
    for a in assets:
        by_category[a.category] = by_category.get(a.category, 0) + 1
        by_classification[a.data_classification] = (
            by_classification.get(a.data_classification, 0) + 1
        )
        by_tier[a.criticality_tier] = by_tier.get(a.criticality_tier, 0) + 1
    return {
        "total": len(assets),
        "crown_jewels": by_tier.get("tier_0", 0),
        "by_category": by_category,
        "by_classification": by_classification,
        "by_tier": by_tier,
    }
