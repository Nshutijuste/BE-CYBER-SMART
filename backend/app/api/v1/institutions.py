from __future__ import annotations

import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth_deps import (
    CurrentUser,
    get_optional_current_user,
    require_permission,
)
from app.api.deps import DbSession
from app.core.permissions import Permission
from app.db.models.institution import (
    BrandImpersonationAlert,
    Institution,
    OfficialSender,
)
from app.schemas.institution import (
    DomainVerifyResponse,
    ImpersonationAlertCreateRequest,
    ImpersonationAlertOut,
    InstitutionApprovalRequest,
    InstitutionOut,
    InstitutionSignupRequest,
    SenderCreateRequest,
    SenderLookupResponse,
    SenderOut,
)
from app.services.domain_proof import normalize_public_domain, verify_domain_txt_proof

router = APIRouter(prefix="/institutions", tags=["institutions"])


def _to_institution_out(inst: Institution) -> InstitutionOut:
    return InstitutionOut(
        id=str(inst.id),
        name=inst.name,
        domain=inst.domain,
        contact_email=inst.contact_email,
        verification_token=inst.verification_token,
        dns_record_host=f"_becybersmart-verify.{inst.domain}",
        domain_verified=inst.domain_verified,
        approval_status=inst.approval_status,
        created_at=inst.created_at,
    )


def _get_institution_or_404(db: Session, institution_id: str) -> Institution:
    try:
        inst_uuid = uuid.UUID(institution_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Institution not found") from exc
    inst = db.get(Institution, inst_uuid)
    if inst is None:
        raise HTTPException(status_code=404, detail="Institution not found")
    return inst


@router.get("/lookup/sender", response_model=SenderLookupResponse)
def public_sender_lookup(
    db: DbSession,
    q: Annotated[str, Query(min_length=2, max_length=160)],
) -> SenderLookupResponse:
    """Public lookup to verify whether an SMS sender ID, domain, phone, or USSD is official."""
    needle = q.strip().lower()
    stmt = (
        select(OfficialSender, Institution)
        .join(Institution, OfficialSender.institution_id == Institution.id)
        .where(
            OfficialSender.is_active.is_(True),
            Institution.domain_verified.is_(True),
            Institution.approval_status == "approved",
        )
    )
    rows = db.execute(stmt).all()
    matches: list[SenderOut] = []
    for sender, inst in rows:
        if needle in sender.value.lower() or sender.value.lower() in needle:
            matches.append(
                SenderOut(
                    id=str(sender.id),
                    institution_id=str(inst.id),
                    institution_name=inst.name,
                    kind=sender.kind,
                    value=sender.value,
                    label=sender.label,
                    is_active=sender.is_active,
                    created_at=sender.created_at,
                )
            )
    verified = len(matches) > 0
    msg = (
        f"Verified official sender for {matches[0].institution_name}."
        if verified
        else "No verified institution sender matched that query. Treat unexpected requests cautiously."
    )
    return SenderLookupResponse(query=q.strip(), verified=verified, matches=matches, message=msg)


@router.get("/admin/queue", response_model=list[InstitutionOut])
def list_institutions_for_approval(
    _admin: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
    db: DbSession,
    approval_status: str | None = Query(default=None),
) -> list[InstitutionOut]:
    """Internal queue of institution registrations awaiting manual approval."""
    stmt = select(Institution).order_by(Institution.created_at.desc()).limit(100)
    if approval_status in {"pending", "approved", "rejected"}:
        stmt = stmt.where(Institution.approval_status == approval_status)
    return [_to_institution_out(i) for i in db.scalars(stmt).all()]


@router.post("/signup", response_model=InstitutionOut, status_code=status.HTTP_201_CREATED)
def signup_institution(
    body: InstitutionSignupRequest,
    db: DbSession,
    user: Annotated[CurrentUser | None, Depends(get_optional_current_user)] = None,
) -> InstitutionOut:
    """Register an institution and issue a DNS TXT domain-ownership verification token."""
    try:
        domain = normalize_public_domain(body.domain)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    existing = db.scalar(select(Institution).where(Institution.domain == domain))
    if existing is not None:
        raise HTTPException(status_code=409, detail="Domain is already registered.")

    token = f"bcs-verify-{secrets.token_hex(12)}"
    inst = Institution(
        name=body.name.strip(),
        domain=domain,
        contact_email=body.contact_email.strip().lower(),
        verification_token=token,
        domain_verified=False,
        approval_status="pending",
        owner_user_id=user.id if user else None,
    )
    db.add(inst)
    db.commit()
    db.refresh(inst)
    return _to_institution_out(inst)


@router.post("/{institution_id}/verify-domain", response_model=DomainVerifyResponse)
def verify_institution_domain(institution_id: str, db: DbSession) -> DomainVerifyResponse:
    """Check DNS TXT proof for an institution's registered domain."""
    inst = _get_institution_or_404(db, institution_id)
    verified, msg = verify_domain_txt_proof(inst.domain, inst.verification_token)
    if verified and not inst.domain_verified:
        inst.domain_verified = True
        db.add(inst)
        db.commit()
        db.refresh(inst)
    return DomainVerifyResponse(
        institution_id=str(inst.id),
        domain=inst.domain,
        domain_verified=inst.domain_verified,
        message=msg,
    )


@router.patch("/{institution_id}/approval", response_model=InstitutionOut)
def approve_or_reject_institution(
    institution_id: str,
    body: InstitutionApprovalRequest,
    admin: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
    db: DbSession,
) -> InstitutionOut:
    """Manual internal approval gate for registered institutions."""
    inst = _get_institution_or_404(db, institution_id)
    inst.approval_status = body.approval_status
    inst.approved_by_id = admin.id
    db.add(inst)
    db.commit()
    db.refresh(inst)
    return _to_institution_out(inst)


@router.post("/{institution_id}/senders", response_model=SenderOut, status_code=status.HTTP_201_CREATED)
def register_official_sender(
    institution_id: str,
    body: SenderCreateRequest,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> SenderOut:
    """Register an official SMS sender, domain, phone, or USSD code for a verified, approved institution."""
    inst = _get_institution_or_404(db, institution_id)
    if not inst.domain_verified or inst.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Institution must complete domain proof and manual approval before registering senders.",
        )
    sender = OfficialSender(
        institution_id=inst.id,
        kind=body.kind,
        value=body.value.strip(),
        label=body.label.strip(),
        is_active=True,
    )
    db.add(sender)
    db.commit()
    db.refresh(sender)
    return SenderOut(
        id=str(sender.id),
        institution_id=str(inst.id),
        institution_name=inst.name,
        kind=sender.kind,
        value=sender.value,
        label=sender.label,
        is_active=sender.is_active,
        created_at=sender.created_at,
    )


@router.get("/{institution_id}/senders", response_model=list[SenderOut])
def list_institution_senders(institution_id: str, db: DbSession) -> list[SenderOut]:
    inst = _get_institution_or_404(db, institution_id)
    rows = db.scalars(
        select(OfficialSender)
        .where(OfficialSender.institution_id == inst.id)
        .order_by(OfficialSender.created_at.desc())
    ).all()
    return [
        SenderOut(
            id=str(s.id),
            institution_id=str(inst.id),
            institution_name=inst.name,
            kind=s.kind,
            value=s.value,
            label=s.label,
            is_active=s.is_active,
            created_at=s.created_at,
        )
        for s in rows
    ]


@router.post(
    "/{institution_id}/impersonation-alerts",
    response_model=ImpersonationAlertOut,
    status_code=status.HTTP_201_CREATED,
)
def create_brand_impersonation_alert(
    institution_id: str,
    body: ImpersonationAlertCreateRequest,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> ImpersonationAlertOut:
    """Log a brand impersonation alert targeting a registered institution."""
    inst = _get_institution_or_404(db, institution_id)
    alert = BrandImpersonationAlert(
        institution_id=inst.id,
        suspected_indicator=body.suspected_indicator.strip(),
        channel=body.channel,
        notes=body.notes.strip(),
        status="open",
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return ImpersonationAlertOut(
        id=str(alert.id),
        institution_id=str(inst.id),
        suspected_indicator=alert.suspected_indicator,
        channel=alert.channel,
        notes=alert.notes,
        status=alert.status,
        created_at=alert.created_at,
    )


@router.get("/{institution_id}/impersonation-alerts", response_model=list[ImpersonationAlertOut])
def list_brand_impersonation_alerts(
    institution_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> list[ImpersonationAlertOut]:
    inst = _get_institution_or_404(db, institution_id)
    rows = db.scalars(
        select(BrandImpersonationAlert)
        .where(BrandImpersonationAlert.institution_id == inst.id)
        .order_by(BrandImpersonationAlert.created_at.desc())
    ).all()
    return [
        ImpersonationAlertOut(
            id=str(a.id),
            institution_id=str(inst.id),
            suspected_indicator=a.suspected_indicator,
            channel=a.channel,
            notes=a.notes,
            status=a.status,
            created_at=a.created_at,
        )
        for a in rows
    ]
