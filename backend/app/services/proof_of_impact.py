"""Consent-gated Proof-of-Impact evidence builder for verified institutions.

Shows real live DNS/HTTP verification proof (IPs, MX, TXT, live homepage title),
a formal plain-English executive note explaining what the system does and why the
findings matter to non-technical leaders, AND live database/user records (strictly
hiding passwords, MFA secrets, and raw cryptographic keys).
"""

from __future__ import annotations

from datetime import UTC, datetime
from urllib.parse import quote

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
    DefensiveVerifierLink,
    DnsEvidenceOut,
    ExposedUserRecord,
    HttpEvidenceOut,
    OrganizationProfileOut,
    ProofOfImpactOut,
)
from app.services.sme_scanner import SmeScanResult

_SECTOR_RULES: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    (
        "Hospital / Healthcare Institution",
        "delivers healthcare, medical, or clinical services where patient trust, appointment portals, and confidential health communications must be strictly protected",
        ("hospital", "clinic", "health", "medical", "pharma", "doctor", "patient", "care", "med"),
    ),
    (
        "Bank / Financial Institution",
        "provides banking, payments, credit, or financial services where spoofed emails or compromised accounts directly threaten customer funds",
        ("bank", "finance", "credit", "sacco", "microfinance", "pay", "wallet", "capital", "insur", "bk.rw"),
    ),
    (
        "Telecom / Mobile Money Operator",
        "operates telecommunications or mobile money services frequently targeted by SIM-swap, USSD, and brand-impersonation scammers",
        ("telecom", "momo", "mtn", "airtel", "mobile", "network", "isp", "fiber"),
    ),
    (
        "Government / Public Service Portal",
        "provides public administration or citizen e-services where impersonation can deceive citizens into sharing national IDs or fees",
        (".gov", "gov.rw", "ministry", "authority", "public", "municipality", "irembo", "rra", "citizen"),
    ),
    (
        "Education / University Institution",
        "serves students, parents, and faculty with academic portals, tuition notices, and institutional email accounts",
        ("university", "school", "college", "academy", "edu", "ac.rw", "institute", "student"),
    ),
    (
        "Media, Creative Studio & Digital Production",
        "operates a creative studio, media production, or digital agency website serving commercial clients and online bookings",
        ("studio", "media", "film", "photo", "music", "design", "creative", "production", "agency"),
    ),
    (
        "E-Commerce & Commercial Enterprise",
        "operates an online business platform interacting with customers, invoices, and digital orders",
        ("shop", "store", "market", "mart", "commerce", "hotel", "travel", "logistics", "delivery"),
    ),
)


def _infer_organization_profile(
    inst: Institution,
    scan: SmeScanResult,
    *,
    spoofing_possible: bool,
    missing_headers: list[str],
    users_without_mfa: int,
) -> OrganizationProfileOut:
    blob = f"{inst.name} {inst.domain} {scan.page_title} {scan.meta_description}".lower()

    sector = "Digital Organization / Web Platform"
    sector_desc = (
        "operates a public-facing digital platform and email domain serving clients, "
        "partners, and staff online"
    )
    for label, desc, keywords in _SECTOR_RULES:
        if any(kw in blob for kw in keywords):
            sector = label
            sector_desc = desc
            break

    if scan.page_title:
        live_desc = f' Live homepage title observed: "{scan.page_title}".'
        if scan.meta_description:
            live_desc += f' Site summary: "{scan.meta_description}".'
    elif scan.resolved_ips:
        live_desc = (
            f" Live DNS resolution confirmed active server(s) at {', '.join(scan.resolved_ips[:3])}, "
            "though no public HTML title was returned during the passive check."
        )
    else:
        live_desc = (
            " Passive check could not reach a live HTML homepage on this domain at scan time "
            "(either DNS is not publicly pointing to a web server yet or the host blocked passive probes)."
        )

    purpose_note = (
        f"Based on live verification of {inst.name} ({inst.domain}), this system is classified as a "
        f"{sector} that {sector_desc}.{live_desc}"
    )

    plain_findings: list[str] = []
    if spoofing_possible:
        plain_findings.append(
            f"Email Impersonation Risk: Anyone on the internet can currently send fake emails that "
            f"appear to come officially from {inst.domain} (such as fake invoices, payment requests, "
            f"or password resets) because email-authentication records (SPF/DMARC) are incomplete."
        )
    else:
        plain_findings.append(
            f"Email Protection Active: {inst.domain} has published email-authentication records "
            "that help mail providers reject forged messages pretending to be your organization."
        )

    if not scan.http_status:
        plain_findings.append(
            f"Website Reachability Notice: https://{inst.domain} did not respond to our secure HTTPS check. "
            "Visitors or automated security monitors may be unable to verify an encrypted connection."
        )
    elif missing_headers:
        plain_findings.append(
            f"Browser Safety Controls Missing: The website at https://{inst.domain} is reachable "
            f"(HTTP {scan.http_status}), but it is missing {len(missing_headers)} standard browser "
            "protection header(s) that stop attackers from hijacking visitor sessions or embedding fake overlays."
        )
    else:
        plain_findings.append(
            f"Website Browser Protections Active: https://{inst.domain} responded over HTTPS with "
            "recommended browser protection headers enabled."
        )

    if users_without_mfa > 0:
        plain_findings.append(
            f"Account Takeover Exposure: {users_without_mfa} active account(s) in the connected database "
            "do not have 2-Step Verification (MFA) enabled. A single stolen password would grant full login access."
        )

    failed_count = sum(1 for c in scan.checks if not c.passed)
    executive_summary = (
        f"Executive Assessment for {inst.name} ({inst.domain}): Our automated verification rated the "
        f"external security posture at {scan.score}% (Grade {scan.grade}), with {failed_count} of "
        f"{len(scan.checks)} key safeguards needing attention. In practical terms, leaving these gaps open "
        f"makes it significantly easier for scammers to impersonate {inst.name} to your clients or staff "
        "and increases the impact of any stolen credentials."
    )

    return OrganizationProfileOut(
        detected_sector=sector,
        system_purpose_note=purpose_note,
        executive_plain_summary=executive_summary,
        plain_english_findings=plain_findings,
    )


def collect_database_exposure(
    db: Session,
) -> tuple[list[DatabaseTableSnapshot], list[ExposedUserRecord], int]:
    """Collect live BeCyberSmart DB table counts and active password-safe user records (for Command Center)."""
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
            .where(User.is_active.is_(True))
            .order_by(User.created_at.desc())
            .limit(25)
        ).all()
        for row in rows:
            if row.email and row.email.endswith("@deleted.local"):
                continue
            has_mfa = row.id in mfa_enabled_ids
            if not has_mfa:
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


def _collect_institution_scoped_records(
    db: Session,
    inst: Institution,
) -> list[DatabaseTableSnapshot]:
    """Collect ONLY records belonging specifically to this institution (never global platform users)."""
    try:
        sender_cnt = int(
            db.scalar(
                select(func.count())
                .select_from(OfficialSender)
                .where(OfficialSender.institution_id == inst.id)
            )
            or 0
        )
    except SQLAlchemyError:
        sender_cnt = 0
    try:
        alert_cnt = int(
            db.scalar(
                select(func.count())
                .select_from(BrandImpersonationAlert)
                .where(BrandImpersonationAlert.institution_id == inst.id)
            )
            or 0
        )
    except SQLAlchemyError:
        alert_cnt = 0

    return [
        DatabaseTableSnapshot(
            table_name=f"official_senders ({inst.domain})",
            row_count=sender_cnt,
            contents_summary=f"Verified official SMS/domain senders registered for {inst.name}",
        ),
        DatabaseTableSnapshot(
            table_name=f"brand_impersonation_alerts ({inst.domain})",
            row_count=alert_cnt,
            contents_summary=f"Brand spoofing & lookalike alerts logged against {inst.name}",
        ),
    ]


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
    root_txt = root_txt_records if root_txt_records is not None else list(scan.root_txt_records)
    dmarc_txt = dmarc_txt_records if dmarc_txt_records is not None else list(scan.dmarc_txt_records)
    headers = http_headers if http_headers is not None else (scan.captured_headers or {})

    spf_present = any("v=spf1" in r.lower() for r in root_txt)
    dmarc_present = any("v=dmarc1" in r.lower() for r in dmarc_txt)
    spoofing_possible = not (spf_present and dmarc_present)

    dns_evidence = DnsEvidenceOut(
        domain=inst.domain,
        resolved_ips=list(scan.resolved_ips),
        mx_records=list(scan.mx_records),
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
        url=scan.final_url or f"https://{inst.domain}",
        reachable=len(headers) > 0,
        http_status=scan.http_status,
        page_title=scan.page_title,
        meta_description=scan.meta_description,
        captured_headers=captured,
        missing_security_headers=missing,
    )

    # Strictly institution-scoped records ONLY (never expose BeCyberSmart's own platform users here!)
    tables_summary = _collect_institution_scoped_records(db, inst)
    exposed_users: list[ExposedUserRecord] = []

    org_profile = _infer_organization_profile(
        inst,
        scan,
        spoofing_possible=spoofing_possible,
        missing_headers=missing,
        users_without_mfa=0,
    )

    failed_checks = [c for c in scan.checks if not c.passed]

    blast_radius = (
        f"External Verification Proof for {inst.name} ({inst.domain}): {len(failed_checks)} of "
        f"{len(scan.checks)} external safeguards failed (Score {scan.score}% / Grade {scan.grade}). "
        f"Resolved IPs: {', '.join(scan.resolved_ips) if scan.resolved_ips else 'none'}. "
        f"Note: BeCyberSmart only inspects public DNS/HTTPS signals for external domains and does not "
        f"access {inst.domain}'s private internal database unless an authorized Read-Only Sensor is deployed."
    )

    remediation_steps = [c.recommendation for c in failed_checks]
    if missing:
        remediation_steps.append(
            f"Configure missing HTTP security headers on https://{inst.domain}: {', '.join(missing)}."
        )
    if not remediation_steps:
        remediation_steps.append(
            "All checked external controls passed. Maintain continuous monitoring and quarterly reviews."
        )

    q_dom = quote(inst.domain, safe="")
    recommended_verifiers = [
        DefensiveVerifierLink(
            name="MXToolbox (SPF / DMARC / Blacklist)",
            purpose="Verify live SPF, DMARC, MX records and email blacklist status.",
            url=f"https://mxtoolbox.com/SuperTool.aspx?action=dmarc%3a{q_dom}",
            recommended_now=spoofing_possible,
        ),
        DefensiveVerifierLink(
            name="SSL Labs TLS Audit",
            purpose="Deep check of TLS certificate chain, expiration, and cipher strength.",
            url=f"https://www.ssllabs.com/ssltest/analyze.html?d={q_dom}",
            recommended_now=(not http_evidence.reachable) or ("strict-transport-security" in missing),
        ),
        DefensiveVerifierLink(
            name="SecurityHeaders.com",
            purpose="Independent HTTP security header grade (CSP, HSTS, X-Frame-Options).",
            url=f"https://securityheaders.com/?q=https%3A%2F%2F{q_dom}&followRedirects=on",
            recommended_now=len(missing) > 0,
        ),
        DefensiveVerifierLink(
            name="Mozilla HTTP Observatory",
            purpose="Comprehensive web security posture & cookie hygiene check.",
            url=f"https://developer.mozilla.org/en-US/observatory/analyze?host={q_dom}",
            recommended_now=len(missing) > 0,
        ),
        DefensiveVerifierLink(
            name="VirusTotal Domain Reputation",
            purpose="Check global threat intelligence for phishing or malware flags on this domain.",
            url=f"https://www.virustotal.com/gui/domain/{q_dom}",
            recommended_now=True,
        ),
        DefensiveVerifierLink(
            name="crt.sh Certificate Transparency",
            purpose="Inspect all TLS certificates and subdomains ever issued for this domain.",
            url=f"https://crt.sh/?q=%25.{q_dom}",
            recommended_now=False,
        ),
    ]

    return ProofOfImpactOut(
        generated_at=datetime.now(UTC),
        consent_verified=bool(inst.domain_verified and inst.approval_status == "approved"),
        organization_profile=org_profile,
        blast_radius_summary=blast_radius,
        dns_evidence=dns_evidence,
        http_evidence=http_evidence,
        tables_summary=tables_summary,
        exposed_users=exposed_users,
        remediation_steps=remediation_steps,
        recommended_verifiers=recommended_verifiers,
    )
