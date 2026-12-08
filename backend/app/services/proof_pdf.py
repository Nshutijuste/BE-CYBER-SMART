"""Generate boardroom-ready PDF Proof-of-Impact reports (passwords strictly hidden)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fpdf import FPDF

from app.db.models.institution import Institution
from app.schemas.institution import (
    DatabaseTableSnapshot,
    ExposedUserRecord,
    ProofOfImpactOut,
)
from app.services.sme_scanner import SmeScanResult


def _safe(text: str) -> str:
    return (
        text.replace("—", "-")
        .replace("–", "-")
        .replace("’", "'")
        .replace("“", '"')
        .replace("”", '"')
        .replace("·", "|")
        .replace("→", "->")
        .encode("latin-1", errors="replace")
        .decode("latin-1")
    )


def _new_doc(title: str, subtitle: str) -> FPDF:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_fill_color(3, 11, 28)
    pdf.rect(0, 0, 210, 30, style="F")
    pdf.set_xy(14, 7)
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 8, _safe(title), new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(186, 230, 253)
    pdf.cell(0, 6, _safe(subtitle))
    pdf.set_y(36)
    pdf.set_text_color(20, 30, 50)
    return pdf


def _section(pdf: FPDF, heading: str) -> None:
    pdf.ln(3)
    pdf.set_x(12)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(0, 65, 129)
    pdf.cell(0, 7, _safe(heading), new_x="LMARGIN", new_y="NEXT")
    pdf.set_draw_color(203, 213, 225)
    pdf.line(12, pdf.get_y(), 198, pdf.get_y())
    pdf.ln(2)
    pdf.set_text_color(20, 30, 50)
    pdf.set_font("Helvetica", "", 9.5)


def _render_db_and_users(
    pdf: FPDF,
    tables_summary: list[DatabaseTableSnapshot],
    exposed_users: list[ExposedUserRecord],
    *,
    section_title: str = "Live Database Exposure Proof (Passwords & Secrets Strictly Hidden)",
) -> None:
    _section(pdf, section_title)
    for tbl in tables_summary:
        pdf.set_x(14)
        pdf.multi_cell(
            182,
            5.5,
            _safe(f"- {tbl.table_name}: {tbl.row_count} row(s) - {tbl.contents_summary}"),
        )

    if not exposed_users:
        pdf.ln(1.5)
        pdf.set_x(14)
        pdf.set_font("Helvetica", "I", 8.8)
        pdf.multi_cell(
            182,
            5,
            "Internal private database records are not accessible from an external passive domain scan. "
            "Deploy an authorized BeCyberSmart Read-Only Sensor inside the organization's network to audit internal DB tables.",
        )
        pdf.set_font("Helvetica", "", 9.5)
        return

    pdf.ln(2)
    pdf.set_x(14)
    pdf.set_font("Helvetica", "B", 9.5)
    pdf.cell(0, 6, "Live Active User Records Snapshot (Passphrase / Hash Field Hidden):", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 8.5)
    for u in exposed_users[:25]:
        ident = u.email or u.phone or u.id
        status_str = "Active" if u.is_active else "Inactive"
        mfa_str = "2FA ON" if u.mfa_enabled else "NO 2FA"
        pdf.set_x(14)
        pdf.multi_cell(
            182,
            5,
            _safe(
                f"  * {ident} | Role: {u.role} | {status_str} | {mfa_str} | Password: {u.password_status}"
            ),
        )


def build_institution_proof_pdf(
    inst: Institution,
    scan: SmeScanResult,
    proof: ProofOfImpactOut,
) -> bytes:
    """Build a dual-audience PDF report: Formal Executive Briefing + Technical Forensic Proof."""
    ts = proof.generated_at.strftime("%Y-%m-%d %H:%M UTC")
    pdf = _new_doc(
        "BE CYBER SMART - Formal Security & Proof-of-Impact Report",
        f"Organization: {inst.name} ({inst.domain})   |   Score: {scan.score}% (Grade {scan.grade})   |   {ts}",
    )

    # ---- PART I: FORMAL EXECUTIVE BRIEFING (NON-TECHNICAL) ----
    _section(pdf, "PART I - FORMAL EXECUTIVE BRIEFING (FOR LEADERSHIP & NON-TECHNICAL READERS)")
    pdf.set_x(14)
    pdf.set_font("Helvetica", "B", 9.5)
    pdf.multi_cell(
        182,
        5.5,
        _safe(f"System Classification: {proof.organization_profile.detected_sector}"),
    )
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_x(14)
    pdf.multi_cell(182, 5.5, _safe(proof.organization_profile.system_purpose_note))
    pdf.ln(1.5)
    pdf.set_x(14)
    pdf.multi_cell(182, 5.5, _safe(proof.organization_profile.executive_plain_summary))
    pdf.ln(1.5)
    pdf.set_x(14)
    pdf.set_font("Helvetica", "B", 9.5)
    pdf.cell(0, 6, "What This Means in Plain Language:", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    for finding in proof.organization_profile.plain_english_findings:
        pdf.set_x(14)
        pdf.multi_cell(182, 5.2, _safe(f"- {finding}"))

    # ---- PART II: TECHNICAL VERIFICATION & LIVE FORENSIC PROOF ----
    _section(pdf, "PART II - TECHNICAL VERIFICATION & LIVE FORENSIC PROOF (FOR IT & SECURITY)")
    pdf.set_x(14)
    pdf.multi_cell(182, 5.5, _safe(proof.blast_radius_summary))

    _section(pdf, "1. Live DNS & Network Resolution Verification")
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5,
        _safe(
            "Resolved IP Address(es) (A/AAAA): "
            + (", ".join(proof.dns_evidence.resolved_ips) or "(no public A/AAAA record returned)")
        ),
    )
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5,
        _safe(
            "Mail Servers (MX): "
            + (", ".join(proof.dns_evidence.mx_records) or "(no MX record returned)")
        ),
    )
    pdf.set_x(14)
    pdf.multi_cell(182, 5.5, _safe(proof.dns_evidence.email_spoofing_verdict))
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5,
        _safe(
            f"SPF ({'Present' if proof.dns_evidence.spf_present else 'MISSING'}): "
            + (" | ".join(proof.dns_evidence.root_txt_records) or "(none)")
        ),
    )
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5,
        _safe(
            f"DMARC ({'Present' if proof.dns_evidence.dmarc_present else 'MISSING'}): "
            + (" | ".join(proof.dns_evidence.dmarc_txt_records) or "(none)")
        ),
    )

    _section(pdf, "2. Live HTTPS & Security Controls Check")
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5,
        _safe(
            f"Endpoint: {proof.http_evidence.url} | HTTP Status: "
            f"{proof.http_evidence.http_status or 'Unreachable'}"
            + (f' | Title: "{proof.http_evidence.page_title}"' if proof.http_evidence.page_title else "")
        ),
    )
    for chk in scan.checks:
        tag = "PASS" if chk.passed else "FAIL"
        pdf.set_x(14)
        pdf.multi_cell(182, 5.5, _safe(f"[{tag}] {chk.label}: {chk.detail}"))
    if proof.http_evidence.missing_security_headers:
        pdf.set_x(14)
        pdf.multi_cell(
            182,
            5,
            _safe(
                "Missing HTTP security headers: "
                + ", ".join(proof.http_evidence.missing_security_headers)
            ),
        )

    _render_db_and_users(pdf, proof.tables_summary, proof.exposed_users)

    _section(pdf, "3. Prioritized Remediation Plan")
    for idx, step in enumerate(proof.remediation_steps, start=1):
        pdf.set_x(14)
        pdf.multi_cell(182, 5.5, _safe(f"{idx}. {step}"))

    if proof.recommended_verifiers:
        _section(pdf, "4. Recommended External Defensive Verification Tools")
        for v in proof.recommended_verifiers:
            tag = "[RECOMMENDED]" if v.recommended_now else "[OPTIONAL]"
            pdf.set_x(14)
            pdf.multi_cell(182, 5, _safe(f"- {tag} {v.name}: {v.purpose} ({v.url})"))

    return bytes(pdf.output())


def build_command_center_proof_pdf(
    *,
    posture: dict[str, Any],
    assets: list[dict[str, Any]],
    maturity: dict[str, Any],
    loopholes: dict[str, Any],
    tables_summary: list[DatabaseTableSnapshot],
    exposed_users: list[ExposedUserRecord],
) -> bytes:
    """Build a downloadable Executive Command Center Security & Database Proof PDF."""
    ts = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    score = posture.get("overall_score", 0)
    grade = posture.get("overall_grade", "F")
    pdf = _new_doc(
        "BE CYBER SMART - Command Center Security & Database Proof Report",
        f"Posture: {score}% (Grade {grade})   |   Bank Readiness: {maturity.get('overall_bank_readiness_percent', 0)}%   |   {ts}",
    )

    _section(pdf, "1. Executive Posture & Bank Maturity Summary")
    pdf.set_x(14)
    pdf.multi_cell(
        182,
        5.5,
        _safe(
            f"Discovered Assets: {posture.get('total_assets', len(assets))} | "
            f"Overall Protection Score: {score}% (Grade {grade}) | "
            f"Current Maturity Level: {maturity.get('current_level', 'L1')} "
            f"({maturity.get('overall_bank_readiness_percent', 0)}% ready) | "
            f"Open Security Loopholes: {loopholes.get('open_loopholes', 0)} / {loopholes.get('total_checks', 7)}."
        ),
    )

    _section(pdf, "2. Open Security Loopholes (Live Evidence)")
    open_findings = [f for f in loopholes.get("findings", []) if f.get("status") == "OPEN"]
    if not open_findings:
        pdf.set_x(14)
        pdf.cell(0, 6, "All 7 paradox security checks are currently mitigated.", new_x="LMARGIN", new_y="NEXT")
    else:
        for f in open_findings:
            pdf.set_x(14)
            pdf.set_font("Helvetica", "B", 9.5)
            pdf.multi_cell(182, 5.5, _safe(f"[{f['code']} | {f['severity']}] {f['title']}"))
            pdf.set_font("Helvetica", "", 8.8)
            pdf.set_x(16)
            pdf.multi_cell(180, 5, _safe(f"Evidence: {f.get('evidence', '')}"))
            if f.get("bank_grade_fix"):
                pdf.set_x(16)
                pdf.multi_cell(180, 5, _safe(f"Fix: {f['bank_grade_fix']}"))

    _section(pdf, "3. Lowest-Protected Internal Assets (Priority Hardening)")
    weak = sorted(assets, key=lambda a: a.get("protection", {}).get("score", 100))[:12]
    for a in weak:
        prot = a.get("protection", {})
        pdf.set_x(14)
        pdf.multi_cell(
            182,
            5,
            _safe(
                f"- {a.get('name')} ({a.get('category')}) | Score: {prot.get('score', 0)}% "
                f"(Grade {prot.get('grade', '?')}) | Tier: {a.get('criticality_tier', '')}"
            ),
        )

    _render_db_and_users(pdf, tables_summary, exposed_users)
    return bytes(pdf.output())
