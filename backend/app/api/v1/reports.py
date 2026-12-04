import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth_deps import CurrentUser, get_optional_current_user
from app.api.deps import get_db, get_field_cipher
from app.core.crypto import FieldCipher
from app.db.models.report import ScamReport
from app.schemas.report import CreateReportRequest, CreateReportResponse, ReportStatusResponse
from app.services.input_guard import sanitize_user_input
from app.services.report_crypto import encrypt_optional
from app.services.report_pdf import build_report_pdf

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
    cipher: Annotated[FieldCipher, Depends(get_field_cipher)] = None,  # type: ignore[assignment]
    current_user: Annotated[CurrentUser | None, Depends(get_optional_current_user)] = None,
) -> CreateReportResponse:
    """Submit a scam or incident report anonymously or with optional contact details."""
    guard = sanitize_user_input(body.summary, language="en")
    suspect_plain = (
        sanitize_user_input(body.suspect_identifier.strip(), language="en").sanitized_text
        if body.suspect_identifier and body.suspect_identifier.strip()
        else None
    )

    # Enforce anonymity: never store name, contact, or user_id when is_anonymous is True.
    reporter_name_plain = None if body.is_anonymous else (body.reporter_name.strip() if body.reporter_name else None)
    reporter_contact_plain = (
        None if body.is_anonymous else (body.reporter_contact.strip() if body.reporter_contact else None)
    )
    user_id = None if body.is_anonymous or current_user is None else current_user.id

    ref_code = _generate_reference_code(db)
    report = ScamReport(
        reference_code=ref_code,
        user_id=user_id,
        is_anonymous=body.is_anonymous,
        reporter_name=encrypt_optional(cipher, reporter_name_plain or None, reference_code=ref_code),
        reporter_contact=encrypt_optional(cipher, reporter_contact_plain or None, reference_code=ref_code),
        category=body.category,
        channel=body.channel,
        suspect_identifier=encrypt_optional(cipher, suspect_plain, reference_code=ref_code),
        amount_lost_rwf=body.amount_lost_rwf,
        summary=cipher.encrypt(guard.sanitized_text, aad=ref_code.encode("utf-8")),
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


@router.get("/{reference_code}/pdf")
def download_report_pdf(
    reference_code: str,
    db: Session = Depends(get_db),
    cipher: Annotated[FieldCipher, Depends(get_field_cipher)] = None,  # type: ignore[assignment]
) -> Response:
    """Generate and download a shareable PDF evidence summary for a report."""
    report = db.scalar(
        select(ScamReport).where(ScamReport.reference_code == reference_code.strip().upper())
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    pdf_bytes = build_report_pdf(report, cipher)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{report.reference_code}-evidence-report.pdf"'
        },
    )
