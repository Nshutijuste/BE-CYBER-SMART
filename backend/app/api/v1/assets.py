"""Live Asset Inventory & Data Classification API (Wave 4 · w12-1)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.auth_deps import CurrentUser, require_permission
from app.api.deps import DbSession
from app.core.permissions import Permission
from app.db.models.asset import SecurityAsset
from app.services.asset_inventory import (
    register_manual_asset,
    serialize_asset,
    summarize_inventory,
    sync_asset_inventory,
    update_asset_classification,
)
from app.services.asset_scoring import summarize_posture

router = APIRouter(prefix="/assets", tags=["assets"])

CategoryLiteral = Literal[
    "database", "users", "role", "crypto_key", "api", "backup", "endpoint"
]
ClassificationLiteral = Literal["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"]
TierLiteral = Literal["tier_0", "tier_1", "tier_2"]
GradeLiteral = Literal["A", "B", "C", "D", "F"]


class RegisterAssetRequest(BaseModel):
    asset_key: str = Field(min_length=3, max_length=160)
    name: str = Field(min_length=2, max_length=180)
    category: CategoryLiteral
    data_classification: ClassificationLiteral = "CONFIDENTIAL"
    criticality_tier: TierLiteral = "tier_1"
    owner: str = Field(default="platform-security", min_length=2, max_length=80)
    source: Literal["manual", "agent_enrolled"] = "manual"
    metadata: dict[str, Any] = Field(default_factory=dict)


class UpdateAssetRequest(BaseModel):
    data_classification: ClassificationLiteral | None = None
    criticality_tier: TierLiteral | None = None
    owner: str | None = Field(default=None, min_length=2, max_length=80)
    metadata: dict[str, Any] | None = None


@router.get("/posture")
def get_posture(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Return Tier-weighted executive protection posture, grade breakdown & top Tier-0 gaps."""
    all_assets = list(db.execute(select(SecurityAsset)).scalars().all())
    if not all_assets:
        all_assets = sync_asset_inventory(db, app=request.app)
    return summarize_posture(all_assets)


@router.get("")
def list_assets(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
    category: CategoryLiteral | None = None,
    classification: ClassificationLiteral | None = None,
    tier: TierLiteral | None = None,
    grade: GradeLiteral | None = None,
    q: str | None = Query(default=None, max_length=100),
) -> dict[str, Any]:
    """Return live asset inventory with per-asset Protection Scores (auto-discovers if empty)."""
    all_assets = list(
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
    if not all_assets:
        all_assets = sync_asset_inventory(db, app=request.app)

    filtered = all_assets
    if category:
        filtered = [a for a in filtered if a.category == category]
    if classification:
        filtered = [a for a in filtered if a.data_classification == classification]
    if tier:
        filtered = [a for a in filtered if a.criticality_tier == tier]
    if q:
        needle = q.strip().lower()
        filtered = [
            a
            for a in filtered
            if needle in a.name.lower()
            or needle in a.asset_key.lower()
            or needle in a.owner.lower()
        ]

    serialized = [serialize_asset(a) for a in filtered]
    if grade:
        serialized = [s for s in serialized if s["protection"]["grade"] == grade]

    return {
        "summary": summarize_inventory(all_assets),
        "posture": summarize_posture(all_assets),
        "count": len(serialized),
        "items": serialized,
    }


@router.post("/discover")
def trigger_discovery(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_ASSETS))],
) -> dict[str, Any]:
    """Run a fresh live discovery scan across DBs, users, roles, keys, APIs, backups & endpoints."""
    assets = sync_asset_inventory(db, app=request.app)
    return {
        "status": "discovered",
        "summary": summarize_inventory(assets),
        "items": [serialize_asset(a) for a in assets],
    }


@router.post("", status_code=201)
def create_asset(
    body: RegisterAssetRequest,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_ASSETS))],
) -> dict[str, Any]:
    """Manually register an external crown-jewel asset or enrolled endpoint."""
    asset = register_manual_asset(
        db,
        asset_key=body.asset_key.strip(),
        name=body.name.strip(),
        category=body.category,
        data_classification=body.data_classification,
        criticality_tier=body.criticality_tier,
        owner=body.owner.strip(),
        metadata=body.metadata,
        source=body.source,
    )
    return serialize_asset(asset)


@router.patch("/{asset_id}")
def patch_asset(
    asset_id: uuid.UUID,
    body: UpdateAssetRequest,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_ASSETS))],
) -> dict[str, Any]:
    """Update an asset's data classification, criticality tier, owner, or telemetry metadata."""
    asset = update_asset_classification(
        db,
        asset_id,
        data_classification=body.data_classification,
        criticality_tier=body.criticality_tier,
        owner=body.owner.strip() if body.owner else None,
        metadata=body.metadata,
    )
    if asset is None:
        raise HTTPException(status_code=404, detail="Asset not found")
    return serialize_asset(asset)
