"""Consent-gated Proof-of-Impact evidence builder for verified institutions.

Shows real live DNS/HTTP posture and live database/user records (strictly hiding
passwords, MFA secrets, and raw cryptographic keys) so executives immediately see
what an attacker can reach if vulnerabilities are left unfixed.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models.audit_entry import AuditEntry
from app.db.models.institution import (
    BrandImpersonationAlert,
    Institution,
    OfficialSender,
)
from app.db.models.invite_link import RoleInviteLink
from app.db.models.mfa_credential import MfaCredential
from app.db.models.report import ScamReport
from app.db.models.user import Role, User
from app.schemas.institution import (
    DatabaseTableSnapshot,
    DnsEvidenceOut,
    ExposedUserRecord,
    HttpEvidenceOut,
    ProofOfImpactOut,
)
from app.services.sme_scanner import SmeScanResult


def collect_database_exposure(
    db: Session,
) -> tuple[list[DatabaseTableSnapshot], list[ExposedUserRecord], int]:
    """Collect live DB table counts and password-safe user records."""
    table_specs = [
        ("users", User, "Accounts, emails, phones, roles (passwords hidden)"),
        ("mfa_credentials", MfaCredential, "2-Step MFA enrollment records (secrets hidden)"),
        ("scam_reports", ScamReport, "Submitted scam & fraud incident reports"),
        ("institutions", Institution, "Registered institutions & domain proof status"),
        ("official_senders", OfficialSender, "Verified bank/telco SMS & domain senders"),
        ("brand_impersonation_alerts", BrandImpersonationAlert, "Active brand spoofing alerts"),
        ("role_invite_links", RoleInviteLink, "Admin-controlled role onboarding links"),
        ("audit_entries", AuditEntry, "Append-only security audit trail"),
    ]
    tables_summary: list[DatabaseTableSnapshot] = []
    for tname, model, desc in table_specs:
        try:
            cnt = int(db.scalar(select(func.count()).select_from(model)) or 0)
        except SQLAlchemyError:
            cnt = 0
        tables_summary.append(
            DatabaseTableSnapshot(table_name=tname, row_count=cnt, contents_summary=desc)
        )

    exposed_users: list[ExposedUserRecord] = []
    users_without_mfa = 0
    try:
        mfa_enabled_ids = set(
            db.scalars(
                select(MfaCredential.user_id).where(MfaCredential.enabled.is_(True))
            ).all()
        )
        rows = db.execute(
            select(
                User.id,
                User.email,
                User.phone,
                Role.name.label("role_name"),
                User.is_active,
                User.created_at,
            )
            .join(Role, Role.id == User.role_id)
            .order_by(User.created_at.desc())
            .limit(25)
        ).all()
        for row in rows:
            has_mfa = row.id in mfa_enabled_ids
            if row.is_active and not has_mfa:
                users_without_mfa += 1
            exposed_users.append(
                ExposedUserRecord(
                    id=str(row.id),
                    email=row.email,
                    phone=row.phone,
                    role=row.role_name,
                    is_active=bool(row.is_active),
                    mfa_enabled=has_mfa,
                    password_status="[HIDDEN — ARGON2ID HASH REDACTED]",
                    created_at=row.created_at,
                )
            )
    except SQLAlchemyError:
        pass
    return tables_summary, exposed_users, users_without_mfa


def build_institution_proof_of_impact(
    db: Session,
    inst: Institution,
    scan: SmeScanResult,
    *,
    root_txt_records: list[str] | None = None,
    dmarc_txt_records: list[str] | None = None,
    http_headers: dict[str, str] | None = None,
) -> ProofOfImpactOut:
    """Assemble live, password-safe Proof-of-Impact evidence for a verified institution."""
    root_txt = root_txt_records or []
    dmarc_txt = dmarc_txt_records or []
    headers = http_headers or {}

    spf_present = any("v=spf1" in r.lower() for r in root_txt)
    dmarc_present = any("v=dmarc1" in r.lower() for r in dmarc_txt)
    spoofing_possible = not (spf_present and dmarc_present)

    dns_evidence = DnsEvidenceOut(
        domain=inst.domain,
        root_txt_records=root_txt[:10],
        dmarc_txt_records=dmarc_txt[:10],
        spf_present=spf_present,
        dmarc_present=dmarc_present,
        email_spoofing_verdict=(
            f"HIGH RISK: Without both SPF and DMARC, an attacker can send forged emails "
            f"pretending to be security@{inst.domain} right now."
            if spoofing_possible
            else f"PROTECTED: SPF and DMARC records are published for {inst.domain}."
        ),
    )

    watched_headers = (
        "strict-transport-security",
        "content-security-policy",
        "x-frame-options",
        "x-content-type-options",
        "referrer-policy",
    )
    captured = {k: v for k, v in headers.items() if k in (*watched_headers, "server")}
    missing = [h for h in watched_headers if h not in headers]
    http_evidence = HttpEvidenceOut(
        url=f"https://{inst.domain}",
        reachable=len(headers) > 0,
        captured_headers=captured,
        missing_security_headers=missing,
    )

    tables_summary, exposed_users, users_without_mfa = collect_database_exposure(db)

    failed_checks = [c for c in scan.checks if not c.passed]
    total_users = next((t.row_count for t in tables_summary if t.table_name == "users"), 0)
    total_reports = next((t.row_count for t in tables_summary if t.table_name == "scam_reports"), 0)

    blast_radius = (
        f"Proof for {inst.name} ({inst.domain}): {len(failed_checks)} of {len(scan.checks)} external "
        f"controls failed (Score {scan.score}% / Grade {scan.grade}). "
        f"Live database snapshot confirms {total_users} real user accounts ({users_without_mfa} active without 2FA) "
        f"and {total_reports} incident reports would be directly exposed if DB credentials or host secrets are compromised. "
        f"All passwords and cryptographic keys remain strictly hidden."
    )

    remediation_steps = [c.recommendation for c in failed_checks]
    if users_without_mfa > 0:
        remediation_steps.append(
            f"Enforce 2-Step MFA on all {users_without_mfa} active account(s) currently missing MFA."
        )
    if missing:
        remediation_steps.append(
            f"Configure missing HTTP security headers on https://{inst.domain}: {', '.join(missing)}."
        )
    if not remediation_steps:
        remediation_steps.append(
            "All checked external controls passed. Maintain continuous monitoring and quarterly key rotation."
        )

    return ProofOfImpactOut(
        generated_at=datetime.now(UTC),
        consent_verified=bool(inst.domain_verified and inst.approval_status == "approved"),
        blast_radius_summary=blast_radius,
        dns_evidence=dns_evidence,
        http_evidence=http_evidence,
        tables_summary=tables_summary,
        exposed_users=exposed_users,
        remediation_steps=remediation_steps,
    )
