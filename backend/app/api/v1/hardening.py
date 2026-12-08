"""Bank & Government Data-Center Hardening & SIEM Export endpoints (Wave 7)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.api.auth_deps import CurrentUser, require_permission
from app.api.deps import DbSession
from app.core.permissions import Permission
from app.services.hardening_service import (
    build_release_manifest,
    evaluate_datacenter_posture,
    export_audit_siem,
)

router = APIRouter(prefix="/hardening", tags=["hardening"])


@router.get("/posture")
def hardening_posture(
    db: DbSession,
    _user: Annotated[
        CurrentUser,
        Depends(require_permission(Permission.READ_AUDIT)),
    ],
) -> dict[str, Any]:
    """Evaluate live Bank/Gov Data-Center security posture (MFA-gated)."""
    return evaluate_datacenter_posture(db)


@router.get("/siem-export")
def hardening_siem_export(
    db: DbSession,
    _user: Annotated[
        CurrentUser,
        Depends(require_permission(Permission.READ_AUDIT)),
    ],
    fmt: str = Query(default="cef", pattern="^(cef|json)$"),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    """Export immutable audit log entries in ArcSight CEF or JSON for SIEM ingestion (MFA-gated)."""
    return export_audit_siem(db, fmt=fmt, limit=limit)


@router.get("/release-manifest")
def hardening_release_manifest() -> dict[str, Any]:
    """Return the Wave 1-7 platform release readiness manifest."""
    return build_release_manifest()
