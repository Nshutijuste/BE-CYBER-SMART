from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.auth_deps import CurrentUser, require_permission
from app.api.deps import get_db
from app.core.permissions import Permission
from app.db.models.alert import CommunityAlert
from app.schemas.alert import CommunityAlertOut, CreateCommunityAlertRequest
from app.services.input_guard import sanitize_user_input

router = APIRouter(prefix="/alerts", tags=["alerts"])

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
        created_at=datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc),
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
        created_at=datetime(2026, 12, 2, 10, 30, tzinfo=timezone.utc),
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
        created_at=datetime(2026, 12, 3, 14, 15, tzinfo=timezone.utc),
    ),
]


@router.get("", response_model=list[CommunityAlertOut])
def list_community_alerts(
    db: Session = Depends(get_db),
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
    db: Session = Depends(get_db),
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
