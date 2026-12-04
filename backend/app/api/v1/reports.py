import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth_deps import (
    CurrentUser,
    get_current_user,
    get_optional_current_user,
    require_permission,
)
from app.api.deps import get_db, get_field_cipher
from app.core.crypto import FieldCipher
from app.core.permissions import Permission
from app.db.models.report import ScamReport
from app.schemas.report import (
    AnalystCaseOut,
    CaseStageOut,
    CreateReportRequest,
    CreateReportResponse,
    ReportStatusResponse,
    UpdateCaseStatusRequest,
)
from app.services.input_guard import sanitize_user_input
from app.services.report_crypto import decrypt_report_fields, encrypt_optional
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


_STATUS_META: dict[str, tuple[str, str, int]] = {
    "submitted": (
        "Submitted",
        "Your report was received and encrypted. An analyst will triage it shortly.",
        0,
    ),
    "triaged": (
        "Triaged",
        "Your report has been categorized and queued for review.",
        1,
    ),
    "investigating": (
        "Investigating",
        "An analyst is reviewing the indicators and evidence details.",
        2,
    ),
    "resolved": (
        "Resolved",
        "Review is complete. Keep your reference code and PDF if reporting to RIB (166).",
        3,
    ),
    "closed": (
        "Closed",
        "This case has been closed. You can still download the evidence PDF.",
        3,
    ),
}

_TRACK_STAGES: tuple[tuple[str, str], ...] = (
    ("submitted", "Submitted"),
    ("triaged", "Triaged"),
    ("investigating", "Investigating"),
    ("resolved", "Resolved"),
)


def _build_case_status(report: ScamReport) -> ReportStatusResponse:
    status_key = report.status if report.status in _STATUS_META else "submitted"
    label, desc, current_idx = _STATUS_META[status_key]
    stages = []
    for idx, (stage_id, stage_label) in enumerate(_TRACK_STAGES):
        if idx < current_idx:
            state = "completed"
        elif idx == current_idx:
            state = "current"
        else:
            state = "upcoming"
        stages.append(CaseStageOut(id=stage_id, label=stage_label, state=state))  # type: ignore[arg-type]

    return ReportStatusResponse(
        reference_code=report.reference_code,
        is_anonymous=report.is_anonymous,
        category=report.category,
        channel=report.channel,
        status=report.status,
        status_label=label,
        status_description=desc,
        stages=stages,
        pdf_url=f"/api/v1/reports/{report.reference_code}/pdf",
        created_at=report.created_at,
        updated_at=report.updated_at,
    )


@router.get("/mine", response_model=list[ReportStatusResponse])
def list_my_reports(
    current_user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Session = Depends(get_db),
) -> list[ReportStatusResponse]:
    """Return non-PII case tracking status for reports submitted by the signed-in user."""
    rows = db.scalars(
        select(ScamReport)
        .where(ScamReport.user_id == current_user.id)
        .order_by(ScamReport.created_at.desc())
        .limit(50)
    ).all()
    return [_build_case_status(r) for r in rows]


@router.get("/queue", response_model=list[AnalystCaseOut])
def list_analyst_case_queue(
    _analyst: Annotated[CurrentUser, Depends(require_permission(Permission.REVIEW_CASES))],
    db: Session = Depends(get_db),
    cipher: Annotated[FieldCipher, Depends(get_field_cipher)] = None,  # type: ignore[assignment]
    status_filter: str | None = Query(default=None, alias="status"),
) -> list[AnalystCaseOut]:
    """Return decrypted scam reports for analyst triage and investigation."""
    stmt = select(ScamReport).order_by(ScamReport.created_at.desc()).limit(100)
    if status_filter:
        stmt = stmt.where(ScamReport.status == status_filter.strip().lower())
    rows = db.scalars(stmt).all()
    results: list[AnalystCaseOut] = []
    for r in rows:
        dec = decrypt_report_fields(r, cipher)
        results.append(
            AnalystCaseOut(
                reference_code=r.reference_code,
                is_anonymous=r.is_anonymous,
                category=r.category,
                channel=r.channel,
                status=r.status,
                amount_lost_rwf=r.amount_lost_rwf,
                suspect_identifier=dec.get("suspect_identifier"),
                summary=dec.get("summary") or "",
                pdf_url=f"/api/v1/reports/{r.reference_code}/pdf",
                created_at=r.created_at,
                updated_at=r.updated_at,
            )
        )
    return results


@router.patch("/{reference_code}/status", response_model=ReportStatusResponse)
def update_case_status(
    reference_code: str,
    body: UpdateCaseStatusRequest,
    _analyst: Annotated[CurrentUser, Depends(require_permission(Permission.REVIEW_CASES))],
    db: Session = Depends(get_db),
) -> ReportStatusResponse:
    """Transition a scam report through analyst workflow stages."""
    report = db.scalar(
        select(ScamReport).where(ScamReport.reference_code == reference_code.strip().upper())
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    report.status = body.status
    db.add(report)
    db.commit()
    db.refresh(report)
    return _build_case_status(report)


@router.get("/{reference_code}", response_model=ReportStatusResponse)
def lookup_report_status(reference_code: str, db: Session = Depends(get_db)) -> ReportStatusResponse:
    """Look up non-PII case tracking status and timeline for a submitted scam report."""
    report = db.scalar(
        select(ScamReport).where(ScamReport.reference_code == reference_code.strip().upper())
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return _build_case_status(report)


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
