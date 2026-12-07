from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.api.auth_deps import CurrentUser, require_permission
from app.api.deps import DbSession
from app.core.permissions import Permission
from app.db.models.alert import CommunityAlert
from app.db.models.asset import SecurityAsset
from app.db.models.audit_entry import AuditEntry
from app.db.models.institution import BrandImpersonationAlert
from app.db.models.report import ScamReport
from app.schemas.alert import CommunityAlertOut, CreateCommunityAlertRequest
from app.services.asset_scoring import evaluate_asset_protection
from app.services.input_guard import sanitize_user_input
from app.services.loophole_detector import run_loophole_scan

router = APIRouter(prefix="/alerts", tags=["alerts"])


class OperationalAlertOut(BaseModel):
    id: str
    source: Literal["client", "institution", "system", "security"]
    severity: Literal["critical", "high", "medium", "low"]
    title: str
    summary: str
    action_href: str
    action_label: str
    created_at: datetime

_BASELINE_ALERTS: list[CommunityAlertOut] = [
    CommunityAlertOut(
        id="baseline-momo-reversal",
        title="Fake MoMo Wrong-Transfer & Reversal Calls",
        category="mobile_money_scam",
        severity="high",
        language="en",
        summary=(
            "Scammers send a fake SMS claiming money was sent to your MoMo by mistake, then call asking you "
            "to dial a USSD code or send a refund. Always verify your real balance via *182# first."
        ),
        indicators=["Fake reversal SMS", "*182* refund lure", "Never share MoMo PIN"],
        created_at=datetime(2026, 12, 1, 9, 0, tzinfo=UTC),
    ),
    CommunityAlertOut(
        id="baseline-lookalike-links",
        title="Lookalike MTN / Irembo Phishing Domains",
        category="phishing_link",
        severity="high",
        language="en",
        summary=(
            "Fraudulent domains impersonating MTN MoMo and Irembo ask users to enter OTP codes or PINs. "
            "Only trust official domains like mtn.co.rw, irembo.gov.rw, and bk.rw."
        ),
        indicators=["mtn-momo-verify.xyz", "irembo-gov-rw.top", "Shortened SMS links"],
        created_at=datetime(2026, 12, 2, 10, 30, tzinfo=UTC),
    ),
    CommunityAlertOut(
        id="baseline-whatsapp-otp",
        title="WhatsApp 6-Digit Verification Code Hijack",
        category="account_hijack",
        severity="medium",
        language="en",
        summary=(
            "Attackers posing as friends or community admins ask you to forward a 6-digit SMS code. "
            "Enable Two-Step Verification inside WhatsApp Settings -> Account."
        ),
        indicators=["6-digit SMS OTP request", "Hijacked friend account"],
        created_at=datetime(2026, 12, 3, 14, 15, tzinfo=UTC),
    ),
]


@router.get("", response_model=list[CommunityAlertOut])
def list_community_alerts(
    db: DbSession,
    severity: str | None = Query(default=None),
    lang: str | None = Query(default=None),
) -> list[CommunityAlertOut]:
    """Return published non-PII community scam advisories."""
    items: list[CommunityAlertOut] = []
    try:
        stmt = (
            select(CommunityAlert)
            .where(CommunityAlert.is_published.is_(True))
            .order_by(CommunityAlert.created_at.desc())
            .limit(50)
        )
        if severity in {"high", "medium", "low"}:
            stmt = stmt.where(CommunityAlert.severity == severity)
        if lang in {"en", "rw", "fr"}:
            stmt = stmt.where(CommunityAlert.language == lang)
        rows = db.scalars(stmt).all()
        for row in rows:
            inds = [s.strip() for s in row.indicators.split("\n") if s.strip()]
            items.append(
                CommunityAlertOut(
                    id=str(row.id),
                    title=row.title,
                    category=row.category,
                    severity=row.severity,  # type: ignore[arg-type]
                    language=row.language,  # type: ignore[arg-type]
                    summary=row.summary,
                    indicators=inds,
                    created_at=row.created_at,
                )
            )
    except SQLAlchemyError:
        items = []

    if not items:
        filtered = _BASELINE_ALERTS
        if severity in {"high", "medium", "low"}:
            filtered = [a for a in filtered if a.severity == severity]
        return filtered
    return items


@router.post("", response_model=CommunityAlertOut, status_code=status.HTTP_201_CREATED)
def publish_community_alert(
    body: CreateCommunityAlertRequest,
    analyst: Annotated[CurrentUser, Depends(require_permission(Permission.PUBLISH_ALERTS))],
    db: DbSession,
) -> CommunityAlertOut:
    """Publish a sanitized non-PII community scam alert (analyst role required)."""
    safe_summary = sanitize_user_input(body.summary, language=body.language).sanitized_text
    safe_indicators = [
        sanitize_user_input(ind.strip(), language=body.language).sanitized_text
        for ind in body.indicators
        if ind.strip()
    ]
    alert = CommunityAlert(
        title=body.title.strip(),
        category=body.category,
        severity=body.severity,
        language=body.language,
        summary=safe_summary,
        indicators="\n".join(safe_indicators),
        is_published=True,
        created_by_id=analyst.id,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return CommunityAlertOut(
        id=str(alert.id),
        title=alert.title,
        category=alert.category,
        severity=alert.severity,  # type: ignore[arg-type]
        language=alert.language,  # type: ignore[arg-type]
        summary=alert.summary,
        indicators=safe_indicators,
        created_at=alert.created_at,
    )


@router.get("/operations", response_model=list[OperationalAlertOut])
def list_operational_alerts(
    request: Request,
    db: DbSession,
    _: Annotated[CurrentUser, Depends(require_permission(Permission.READ_ASSETS))],
) -> list[OperationalAlertOut]:
    """Live client, institution, and system security alerts for authorized operators."""
    now = datetime.now(UTC)
    items: list[OperationalAlertOut] = []

    # 1. Open client scam reports waiting for triage/investigation
    try:
        open_reports = db.scalars(
            select(ScamReport)
            .where(ScamReport.status.notin_(["resolved", "closed"]))
            .order_by(ScamReport.created_at.desc())
            .limit(15)
        ).all()
        for rep in open_reports:
            items.append(
                OperationalAlertOut(
                    id=f"client-report-{rep.id}",
                    source="client",
                    severity="high" if rep.category in {"mobile_money_scam", "account_hijack"} else "medium",
                    title=f"Client Scam Report {rep.reference_code} ({rep.category.replace('_', ' ')})",
                    summary=f"Submitted via {rep.channel}. Current status: {rep.status}. Needs analyst triage.",
                    action_href="/analyst",
                    action_label="Open Analyst Queue",
                    created_at=rep.created_at or now,
                )
            )
    except SQLAlchemyError:
        pass

    # 2. Brand impersonation alerts targeting onboarded institutions
    try:
        brand_alerts = db.scalars(
            select(BrandImpersonationAlert)
            .where(BrandImpersonationAlert.status != "resolved")
            .order_by(BrandImpersonationAlert.created_at.desc())
            .limit(15)
        ).all()
        for ba in brand_alerts:
            items.append(
                OperationalAlertOut(
                    id=f"brand-alert-{ba.id}",
                    source="institution",
                    severity="high",
                    title=f"Brand Impersonation Detected: {ba.suspected_indicator}",
                    summary=(
                        f"Channel: {ba.channel}. Status: {ba.status}. "
                        f"{ba.notes or 'Review and issue takedown/advisory.'}"
                    ),
                    action_href="/institutions",
                    action_label="Review in Institutions",
                    created_at=ba.created_at or now,
                )
            )
    except SQLAlchemyError:
        pass

    # 3. Live system security loopholes (PARADOX-01..07)
    try:
        report = run_loophole_scan(app=request.app)
        for finding in report.get("findings", []):
            if finding.get("status") != "OPEN":
                continue
            f_sev = str(finding.get("severity", "HIGH")).lower()
            norm_f_sev: Literal["critical", "high", "medium", "low"] = (
                f_sev if f_sev in {"critical", "high", "medium", "low"} else "high"  # type: ignore[assignment]
            )
            items.append(
                OperationalAlertOut(
                    id=f"system-loophole-{finding['code']}",
                    source="system",
                    severity=norm_f_sev,
                    title=f"[{finding['code']}] {finding['title']}",
                    summary=str(finding.get("evidence") or finding.get("paradox_explanation") or ""),
                    action_href="/command-center",
                    action_label="Inspect in Command Center",
                    created_at=now,
                )
            )
    except (SQLAlchemyError, RuntimeError, ValueError):
        pass

    # 4. Degraded or low-scoring internal assets
    try:
        all_assets = db.scalars(select(SecurityAsset).limit(50)).all()
        for asset in all_assets:
            scored = evaluate_asset_protection(asset)
            if scored["grade"] not in {"D", "F"}:
                continue
            items.append(
                OperationalAlertOut(
                    id=f"asset-grade-{asset.id}",
                    source="system",
                    severity="critical" if scored["grade"] == "F" else "high",
                    title=f"Low Protection Asset: {asset.name} (Grade {scored['grade']})",
                    summary=(
                        f"Category: {asset.category}, Score: {scored['score']}/100, "
                        f"Tier: {asset.criticality_tier}."
                    ),
                    action_href="/command-center",
                    action_label="Harden Asset",
                    created_at=asset.updated_at or now,
                )
            )
    except SQLAlchemyError:
        pass

    # 5. Recent high-signal security audit events (lockouts, token reuse, MFA failures)
    try:
        sec_events = db.scalars(
            select(AuditEntry)
            .where(
                AuditEntry.action.in_(
                    [
                        "login.lockout",
                        "token.reuse",
                        "mfa.failed",
                        "command_center.lockdown",
                    ]
                )
            )
            .order_by(AuditEntry.created_at.desc())
            .limit(10)
        ).all()
        for ev in sec_events:
            items.append(
                OperationalAlertOut(
                    id=f"audit-sec-{ev.id}",
                    source="security",
                    severity="critical" if ev.action in {"token.reuse", "command_center.lockdown"} else "high",
                    title=f"Security Event: {ev.action}",
                    summary=f"Recorded in tamper-evident audit log. Details: {ev.details or 'n/a'}",
                    action_href="/command-center",
                    action_label="Open Command Center",
                    created_at=ev.created_at or now,
                )
            )
    except SQLAlchemyError:
        pass

    sev_rank = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    items.sort(key=lambda a: (sev_rank[a.severity], -a.created_at.timestamp()))
    return items
