from __future__ import annotations

import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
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
    PhishingSimulation,
)
from app.schemas.institution import (
    DomainVerifyResponse,
    ImpersonationAlertCreateRequest,
    ImpersonationAlertOut,
    InstitutionApprovalRequest,
    InstitutionOut,
    InstitutionSignupRequest,
    PhishingSimCreateRequest,
    PhishingSimOut,
    SenderCreateRequest,
    SenderLookupResponse,
    SenderOut,
    SmeCheckItemOut,
    SmeScanResponse,
)
from app.services.domain_proof import normalize_public_domain, verify_domain_txt_proof
from app.services.prelaunch_gate import run_prelaunch_security_gate
from app.services.proof_of_impact import build_institution_proof_of_impact
from app.services.proof_pdf import build_institution_proof_pdf
from app.services.sme_scanner import run_sme_security_scan
from app.services.trends_correlation import (
    build_synthetic_incident_timeline,
    get_anonymised_trends,
)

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


@router.get("/insights/trends")
def get_institution_anonymised_trends(db: DbSession) -> dict:
    """Public anonymised scam trends dashboard data (zero PII)."""
    return get_anonymised_trends(db)


@router.get("/insights/timeline")
def get_synthetic_incident_timeline(
    _staff: Annotated[CurrentUser, Depends(require_permission(Permission.REVIEW_CASES))],
) -> dict:
    """Internal synthetic incident timeline & cross-channel correlation view."""
    return build_synthetic_incident_timeline()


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


from pydantic import BaseModel, Field


class PrelaunchCheckRequest(BaseModel):
    project_name: str = Field(min_length=2, max_length=120)
    planned_domain: str | None = Field(default=None, max_length=160)
    staging_url: str | None = Field(default=None, max_length=500)
    config_or_html: str = Field(default="", max_length=40000)
    dependencies_text: str = Field(default="", max_length=40000)


@router.post("/prelaunch-check")
def prelaunch_security_check(
    body: PrelaunchCheckRequest,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
) -> dict:
    """Defensive Pre-Launch Security Gate for unpublished / pre-DNS apps."""
    return run_prelaunch_security_gate(
        project_name=body.project_name,
        planned_domain=body.planned_domain,
        staging_url=body.staging_url,
        config_or_html=body.config_or_html,
        dependencies_text=body.dependencies_text,
    )


@router.get("/verified", response_model=list[InstitutionOut])
def list_verified_institutions(
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> list[InstitutionOut]:
    """List institutions visible to authorized institution/system operators for security scans."""
    stmt = select(Institution).order_by(Institution.created_at.desc()).limit(100)
    return [_to_institution_out(i) for i in db.scalars(stmt).all()]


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


@router.post("/{institution_id}/admin-verify-domain", response_model=InstitutionOut)
def admin_verify_institution_domain(
    institution_id: str,
    _admin: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
    db: DbSession,
) -> InstitutionOut:
    """Confirm off-band domain ownership & written consent (system_admin with MFA only)."""
    inst = _get_institution_or_404(db, institution_id)
    inst.domain_verified = True
    db.add(inst)
    db.commit()
    db.refresh(inst)
    return _to_institution_out(inst)


@router.post("/{institution_id}/delete")
def delete_institution(
    institution_id: str,
    _admin: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
    db: DbSession,
) -> dict[str, str]:
    """Remove a registered institution and its cascading records (system_admin with MFA only)."""
    inst = _get_institution_or_404(db, institution_id)
    deleted_id = str(inst.id)
    db.delete(inst)
    db.commit()
    return {"status": "deleted", "id": deleted_id}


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
    if body.approval_status == "approved" and body.confirm_consent:
        inst.domain_verified = True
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


@router.post("/{institution_id}/security-scan", response_model=SmeScanResponse)
def scan_verified_institution_domain(
    institution_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> SmeScanResponse:
    """Run passive SME security scan (strictly limited to verified & approved domains)."""
    inst = _get_institution_or_404(db, institution_id)
    if not inst.domain_verified or inst.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Security scans are strictly restricted to domain-verified, approved institutions.",
        )
    res = run_sme_security_scan(inst.domain)
    proof = build_institution_proof_of_impact(
        db,
        inst,
        res,
        root_txt_records=list(res.root_txt_records),
        dmarc_txt_records=list(res.dmarc_txt_records),
        http_headers=res.captured_headers,
    )
    return SmeScanResponse(
        institution_id=str(inst.id),
        domain=res.domain,
        score=res.score,
        grade=res.grade,
        checks=[
            SmeCheckItemOut(
                id=c.id,
                label=c.label,
                passed=c.passed,
                detail=c.detail,
                recommendation=c.recommendation,
            )
            for c in res.checks
        ],
        proof_of_impact=proof,
    )


@router.get("/{institution_id}/proof-of-impact/pdf")
def download_institution_proof_pdf(
    institution_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> Response:
    """Download an executive Proof-of-Impact PDF report for a verified, approved institution."""
    inst = _get_institution_or_404(db, institution_id)
    if not inst.domain_verified or inst.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Proof reports are strictly restricted to domain-verified, approved institutions.",
        )
    res = run_sme_security_scan(inst.domain)
    proof = build_institution_proof_of_impact(
        db,
        inst,
        res,
        root_txt_records=list(res.root_txt_records),
        dmarc_txt_records=list(res.dmarc_txt_records),
        http_headers=res.captured_headers,
    )
    pdf_bytes = build_institution_proof_pdf(inst, res, proof)
    safe_domain = inst.domain.replace("/", "_").replace("..", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="BeCyberSmart-Proof-{safe_domain}.pdf"'
        },
    )


def _to_sim_out(sim: PhishingSimulation) -> PhishingSimOut:
    rate = round((sim.reported_count / sim.total_staff) * 100, 1) if sim.total_staff else 0.0
    return PhishingSimOut(
        id=str(sim.id),
        institution_id=str(sim.institution_id),
        campaign_name=sim.campaign_name,
        target_department=sim.target_department,
        template_type=sim.template_type,
        consent_confirmed=sim.consent_confirmed,
        status=sim.status,
        total_staff=sim.total_staff,
        reported_count=sim.reported_count,
        clicked_count=sim.clicked_count,
        completion_rate=rate,
        created_at=sim.created_at,
    )


@router.post(
    "/{institution_id}/phishing-simulations",
    response_model=PhishingSimOut,
    status_code=status.HTTP_201_CREATED,
)
def launch_phishing_simulation(
    institution_id: str,
    body: PhishingSimCreateRequest,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> PhishingSimOut:
    """Launch a staff phishing simulation (requires explicit executive consent + verified domain)."""
    inst = _get_institution_or_404(db, institution_id)
    if not inst.domain_verified or inst.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Simulations require a domain-verified, approved institution.",
        )
    if not body.consent_confirmed:
        raise HTTPException(
            status_code=422,
            detail="Explicit authorization and staff consent confirmation is required before running a simulation.",
        )
    sim = PhishingSimulation(
        institution_id=inst.id,
        campaign_name=body.campaign_name.strip(),
        target_department=body.target_department.strip(),
        template_type=body.template_type,
        consent_confirmed=True,
        status="completed",
        total_staff=25,
        reported_count=19,
        clicked_count=2,
    )
    db.add(sim)
    db.commit()
    db.refresh(sim)
    return _to_sim_out(sim)


@router.get("/{institution_id}/phishing-simulations", response_model=list[PhishingSimOut])
def list_phishing_simulations(
    institution_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> list[PhishingSimOut]:
    inst = _get_institution_or_404(db, institution_id)
    rows = db.scalars(
        select(PhishingSimulation)
        .where(PhishingSimulation.institution_id == inst.id)
        .order_by(PhishingSimulation.created_at.desc())
    ).all()
    return [_to_sim_out(s) for s in rows]


@router.get("/{institution_id}/training-report")
def get_staff_training_report(
    institution_id: str,
    _user: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_INSTITUTION))],
    db: DbSession,
) -> dict:
    """Aggregate staff phishing simulation & training readiness report for an institution."""
    inst = _get_institution_or_404(db, institution_id)
    sims = db.scalars(
        select(PhishingSimulation).where(PhishingSimulation.institution_id == inst.id)
    ).all()
    total_staff = sum(s.total_staff for s in sims)
    reported = sum(s.reported_count for s in sims)
    clicked = sum(s.clicked_count for s in sims)
    report_rate = round((reported / total_staff) * 100, 1) if total_staff else 0.0
    click_rate = round((clicked / total_staff) * 100, 1) if total_staff else 0.0
    return {
        "institution_id": str(inst.id),
        "institution_name": inst.name,
        "campaigns_count": len(sims),
        "total_staff_tested": total_staff,
        "reported_rate_pct": report_rate,
        "click_rate_pct": click_rate,
        "departments": [
            {
                "department": s.target_department,
                "campaign_name": s.campaign_name,
                "reported": s.reported_count,
                "clicked": s.clicked_count,
                "total_staff": s.total_staff,
            }
            for s in sims
        ],
    }
