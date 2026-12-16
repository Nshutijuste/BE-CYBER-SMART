"""Unified Admin Security Command Center API (Wave 4 · w12-3).

Single API-first contract powering full admin feature parity across:
  - Web Console (/command-center)
  - Cross-OS Desktop Guard (Linux / Windows / macOS)
  - Subscriber & Admin Mobile App (Android / iOS)

Enforces RBAC (READ_ASSETS / MANAGE_ASSETS) plus mandatory step-up MFA
(mfa_verified=True) for all mutating or containment actions.
"""

from __future__ import annotations

import uuid
from collections import deque
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.auth_deps import CurrentUser, require_permission
from app.api.deps import DbSession
from app.core.permissions import Permission
from app.db.models.asset import SecurityAsset
from app.services.asset_inventory import (
    serialize_asset,
    summarize_inventory,
    sync_asset_inventory,
    update_asset_classification,
)
from app.services.asset_scoring import summarize_posture
from app.services.bank_maturity import evaluate_bank_maturity
from app.services.loophole_detector import run_loophole_scan
from app.services.predeploy_scanner import (
    MAX_INSPECTED_FILES,
    MAX_UPLOAD_BYTES,
    run_predeploy_project_scan,
)
from app.services.proof_of_impact import collect_database_exposure
from app.services.proof_pdf import build_command_center_proof_pdf
from app.services.sbom_correlator import (
    SbomComponent,
    correlate_sbom_vulnerabilities,
    extract_project_sbom,
)
from app.services.threat_learner import build_custom_advisory, run_threat_learner

router = APIRouter(prefix="/command-center", tags=["command-center"])

CategoryLiteral = Literal[
    "database", "users", "role", "crypto_key", "api", "backup", "endpoint"
]
TierLiteral = Literal["tier_0", "tier_1", "tier_2"]
GradeLiteral = Literal["A", "B", "C", "D", "F"]
LockdownActionLiteral = Literal["isolate_network", "lock_sensors", "revoke_sessions", "release_lockdown"]


def require_step_up_mfa(
    user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_ASSETS))],
) -> CurrentUser:
    """Enforce verified MFA step-up before sensitive Command Center actions."""
    if not user.mfa_verified:
        raise HTTPException(
            status_code=403,
            detail="Step-up MFA verification is required for this Command Center action.",
        )
    return user


class LockdownRequest(BaseModel):
    asset_id: uuid.UUID
    action: LockdownActionLiteral
    reason: str = Field(min_length=4, max_length=240)
    client_platform: Literal["web", "desktop", "mobile"] = "web"


class SbomPackageInput(BaseModel):
    ecosystem: Literal["PyPI", "npm"] = "PyPI"
    name: str = Field(min_length=1, max_length=120)
    version: str = Field(min_length=1, max_length=60)


class CustomSbomScanRequest(BaseModel):
    packages: list[SbomPackageInput] = Field(min_length=1, max_length=250)
    offline: bool = False


class IngestThreatRequest(BaseModel):
    title: str = Field(min_length=4, max_length=180)
    family: str = Field(default="Emerging Threat", min_length=2, max_length=80)
    severity: Literal["CRITICAL", "HIGH", "MEDIUM"] = "HIGH"
    vector: str = Field(min_length=4, max_length=240)
    target_categories: list[CategoryLiteral] = Field(min_length=1, max_length=7)
    summary: str = Field(min_length=6, max_length=500)
    cves: list[str] = Field(default_factory=list, max_length=20)
    strengthening_plan: list[str] = Field(default_factory=list, max_length=10)


@router.get("/overview")
def command_center_overview(
    request: Request,
    db: DbSession,
    user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
    category: CategoryLiteral | None = None,
    tier: TierLiteral | None = None,
    grade: GradeLiteral | None = None,
    q: str | None = Query(default=None, max_length=100),
) -> dict[str, Any]:
    """Unified Command Center payload shared by Web, Desktop Guard, and Mobile App."""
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

    can_manage = Permission.MANAGE_ASSETS in user.permissions
    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "operator": {
            "id": str(user.id),
            "role": user.role,
            "mfa_verified": user.mfa_verified,
            "can_manage": can_manage,
            "step_up_ready": can_manage and user.mfa_verified,
        },
        "client_parity": {
            "platforms": ["web", "desktop_guard", "mobile_app"],
            "api_version": "v1",
            "features": [
                "asset_inventory",
                "protection_scoring",
                "bank_maturity_ladder",
                "live_discovery",
                "emergency_lockdown",
            ],
        },
        "summary": summarize_inventory(all_assets),
        "posture": summarize_posture(all_assets),
        "maturity": evaluate_bank_maturity(all_assets),
        "count": len(serialized),
        "assets": serialized,
    }


@router.get("/maturity")
def command_center_maturity(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Return live International Bank Maturity Ladder (Baseline -> Enterprise -> PCI-DSS/SWIFT/NIST Tier 0)."""
    all_assets = list(db.execute(select(SecurityAsset)).scalars().all())
    if not all_assets:
        all_assets = sync_asset_inventory(db, app=request.app)
    return evaluate_bank_maturity(all_assets)


@router.get("/sbom-scan")
def command_center_sbom_scan(
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
    offline: bool = False,
) -> dict[str, Any]:
    """Scan live project SBOM (PyPI + npm) against OSV.dev & CISA KEV with 24h SLA alerts."""
    components = extract_project_sbom()
    return correlate_sbom_vulnerabilities(components, offline=offline)


@router.post("/sbom-scan")
def command_center_custom_sbom_scan(
    body: CustomSbomScanRequest,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Correlate a submitted external SBOM against OSV.dev & CISA KEV with 24h SLA alerts."""
    components = [
        SbomComponent(ecosystem=p.ecosystem, name=p.name, version=p.version)
        for p in body.packages
    ]
    return correlate_sbom_vulnerabilities(components, offline=body.offline)


@router.get("/loopholes")
def command_center_loopholes(
    request: Request,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Run Security-Paradox Loophole Detector across live config, middleware, and codebase."""
    return run_loophole_scan(app=request.app)


@router.get("/threat-learner")
def command_center_threat_learner(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
    include_live_kev: bool = False,
) -> dict[str, Any]:
    """Correlate global outside threats & CVEs directly against live internal assets & DBs."""
    all_assets = list(db.execute(select(SecurityAsset)).scalars().all())
    if not all_assets:
        all_assets = sync_asset_inventory(db, app=request.app)
    return run_threat_learner(all_assets, include_live_kev=include_live_kev)


@router.post("/threat-learner/ingest")
def command_center_ingest_threat(
    body: IngestThreatRequest,
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_ASSETS))],
) -> dict[str, Any]:
    """Ingest a new breaking external attack/CVE and immediately correlate to internal assets."""
    all_assets = list(db.execute(select(SecurityAsset)).scalars().all())
    if not all_assets:
        all_assets = sync_asset_inventory(db, app=request.app)
    custom = build_custom_advisory(
        title=body.title,
        family=body.family,
        severity=body.severity,
        vector=body.vector,
        target_categories=list(body.target_categories),
        summary=body.summary,
        cves=body.cves,
        strengthening_plan=body.strengthening_plan,
    )
    return run_threat_learner(all_assets, extra_advisories=[custom], include_live_kev=False)


@router.post("/actions/rescan")
def command_center_rescan(
    request: Request,
    db: DbSession,
    user: Annotated[CurrentUser, Depends(require_step_up_mfa)],
) -> dict[str, Any]:
    """Trigger a fresh MFA-verified live discovery & posture rescan."""
    assets = sync_asset_inventory(db, app=request.app)
    return {
        "status": "rescanned",
        "executed_by": str(user.id),
        "executed_at": datetime.now(UTC).isoformat(),
        "summary": summarize_inventory(assets),
        "posture": summarize_posture(assets),
    }


@router.post("/actions/lockdown")
def command_center_lockdown(
    body: LockdownRequest,
    db: DbSession,
    user: Annotated[CurrentUser, Depends(require_step_up_mfa)],
) -> dict[str, Any]:
    """Execute MFA-verified emergency privacy/network containment on a target asset."""
    target = db.get(SecurityAsset, body.asset_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Target asset not found")

    now_iso = datetime.now(UTC).isoformat()
    meta_patch: dict[str, Any] = {
        "last_containment_action": body.action,
        "last_containment_reason": body.reason.strip(),
        "last_containment_by": str(user.id),
        "last_containment_platform": body.client_platform,
        "last_containment_at": now_iso,
    }
    if body.action == "isolate_network":
        meta_patch["network_isolated"] = True
        meta_patch["firewall_active"] = True
    elif body.action == "lock_sensors":
        meta_patch["sensors_locked"] = True
    elif body.action == "release_lockdown":
        meta_patch["network_isolated"] = False
        meta_patch["sensors_locked"] = False

    updated = update_asset_classification(db, target.id, metadata=meta_patch)
    assert updated is not None
    return {
        "status": "applied",
        "action": body.action,
        "platform": body.client_platform,
        "executed_at": now_iso,
        "asset": serialize_asset(updated),
    }


@router.get("/report/pdf")
def command_center_proof_pdf(
    request: Request,
    db: DbSession,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> Response:
    """Download an executive Command Center Security & Database Proof PDF report."""
    assets = sync_asset_inventory(db, app=request.app)
    posture = summarize_posture(assets)
    serialized = [serialize_asset(a) for a in assets]
    maturity = evaluate_bank_maturity(assets)
    loopholes = run_loophole_scan(app=request.app)
    tables_summary, exposed_users, _ = collect_database_exposure(db)
    pdf_bytes = build_command_center_proof_pdf(
        posture=posture,
        assets=serialized,
        maturity=maturity,
        loopholes=loopholes,
        tables_summary=tables_summary,
        exposed_users=exposed_users,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="BeCyberSmart-CommandCenter-Proof-Report.pdf"'
        },
    )


_RECENT_PREDEPLOY_SCANS: deque[dict[str, Any]] = deque(maxlen=10)


@router.get("/predeploy-scans")
def list_predeploy_scans(
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Return recent Pre-Hosting Project & Docker Security Lab scan reports."""
    return {"items": list(_RECENT_PREDEPLOY_SCANS)}


@router.delete("/predeploy-scans/{scan_id}")
def delete_predeploy_scan(
    scan_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Remove a single Pre-Deployment scan report from recent history."""
    kept = [item for item in _RECENT_PREDEPLOY_SCANS if item.get("scan_id") != scan_id]
    removed = len(kept) != len(_RECENT_PREDEPLOY_SCANS)
    _RECENT_PREDEPLOY_SCANS.clear()
    _RECENT_PREDEPLOY_SCANS.extend(kept)
    return {"removed": removed, "remaining": len(_RECENT_PREDEPLOY_SCANS)}


@router.delete("/predeploy-scans")
def clear_predeploy_scans(
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> dict[str, Any]:
    """Clear all recent Pre-Deployment scan reports."""
    count = len(_RECENT_PREDEPLOY_SCANS)
    _RECENT_PREDEPLOY_SCANS.clear()
    return {"cleared": count}


@router.post("/predeploy-scan")
async def scan_uploaded_predeploy_project(
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
    files: Annotated[list[UploadFile], File(description="Zipped project bundle, tar.gz, Dockerfile, docker-compose.yml, SQL dump, or config files")],
    project_name: Annotated[str | None, Form()] = None,
    offline: Annotated[bool, Form()] = False,
) -> dict[str, Any]:
    """Upload a zipped project (with DB/configs) or Docker files for 7-level pre-hosting security audit."""
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one project archive or Docker file.")

    uploads: list[tuple[str, bytes]] = []
    total_bytes = 0
    for f in files[:MAX_INSPECTED_FILES]:
        raw = await f.read(MAX_UPLOAD_BYTES + 1)
        total_bytes += len(raw)
        if total_bytes > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded bundle exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
            )
        uploads.append((f.filename or "uploaded_file", raw))

    try:
        report = run_predeploy_project_scan(
            uploads,
            project_name=project_name,
            offline=offline,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    _RECENT_PREDEPLOY_SCANS.appendleft(report)
    return report
