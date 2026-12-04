import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth_deps import CurrentUser, get_optional_current_user
from app.api.deps import get_db
from app.db.models.report import ScamReport
from app.schemas.report import CreateReportRequest, CreateReportResponse, ReportStatusResponse
from app.services.input_guard import sanitize_user_input

router = APIRouter(prefix="/reports", tags=["reports"])


def _generate_reference_code(db: Session) -> str:
    for _ in range(5):
        code = f"BCS-{secrets.token_hex(4).upper()}"
        exists = db.scalar(select(ScamReport.id).where(ScamReport.reference_code == code))
        if exists is None:
            return code
    return f"BCS-{secrets.token_hex(6).upper()}"


@router.post("", response_model=CreateReportResponse, status_code=status.HTTP_201_CREATED)
def submit_report(
    body: CreateReportRequest,
    db: Session = Depends(get_db),
    current_user: Annotated[CurrentUser | None, Depends(get_optional_current_user)] = None,
) -> CreateReportResponse:
    """Submit a scam or incident report anonymously or with optional contact details."""
    guard = sanitize_user_input(body.summary, language="en")
    suspect_guard = (
        sanitize_user_input(body.suspect_identifier.strip(), language="en").sanitized_text
        if body.suspect_identifier and body.suspect_identifier.strip()
        else None
    )

    # Enforce anonymity: never store name, contact, or user_id when is_anonymous is True.
    reporter_name = None if body.is_anonymous else (body.reporter_name.strip() if body.reporter_name else None)
    reporter_contact = (
        None if body.is_anonymous else (body.reporter_contact.strip() if body.reporter_contact else None)
    )
    user_id = None if body.is_anonymous or current_user is None else current_user.id

    report = ScamReport(
        reference_code=_generate_reference_code(db),
        user_id=user_id,
        is_anonymous=body.is_anonymous,
        reporter_name=reporter_name or None,
        reporter_contact=reporter_contact or None,
        category=body.category,
        channel=body.channel,
        suspect_identifier=suspect_guard,
        amount_lost_rwf=body.amount_lost_rwf,
        summary=guard.sanitized_text,
        status="submitted",
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return CreateReportResponse(
        reference_code=report.reference_code,
        is_anonymous=report.is_anonymous,
        category=report.category,
        channel=report.channel,
        status=report.status,
        redacted_secrets=list(guard.detected_types),
        privacy_warning=guard.warning_message,
        created_at=report.created_at,
    )


@router.get("/{reference_code}", response_model=ReportStatusResponse)
def lookup_report_status(reference_code: str, db: Session = Depends(get_db)) -> ReportStatusResponse:
    """Look up non-PII status for a submitted scam report by reference code."""
    report = db.scalar(
        select(ScamReport).where(ScamReport.reference_code == reference_code.strip().upper())
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return ReportStatusResponse(
        reference_code=report.reference_code,
        is_anonymous=report.is_anonymous,
        category=report.category,
        channel=report.channel,
        status=report.status,
        created_at=report.created_at,
    )
