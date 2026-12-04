"""Generate a shareable PDF evidence summary for a submitted ScamReport."""

from fpdf import FPDF

from app.core.crypto import FieldCipher
from app.db.models.report import ScamReport
from app.services.report_crypto import decrypt_report_fields


def _ascii_safe(text: str) -> str:
    return (
        text.replace("—", "-")
        .replace("–", "-")
        .replace("’", "'")
        .replace("“", '"')
        .replace("”", '"')
        .encode("latin-1", errors="replace")
        .decode("latin-1")
    )


def build_report_pdf(report: ScamReport, cipher: FieldCipher) -> bytes:
    fields = decrypt_report_fields(report, cipher)
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header band
    pdf.set_fill_color(0, 65, 129)
    pdf.rect(0, 0, 210, 28, style="F")
    pdf.set_xy(14, 7)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 8, "BE CYBER SMART - Incident Evidence Report", new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 6, f"Reference: {report.reference_code}   |   Status: {report.status.upper()}")

    pdf.set_y(36)
    pdf.set_text_color(20, 30, 50)

    def section(title: str) -> None:
        pdf.ln(3)
        pdf.set_x(10)
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(0, 65, 129)
        pdf.cell(190, 7, _ascii_safe(title), new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(200, 212, 226)
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(2)
        pdf.set_text_color(20, 30, 50)

    def row(label: str, value: str) -> None:
        pdf.set_x(10)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(48, 6, _ascii_safe(f"{label}:"))
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(142, 6, _ascii_safe(value), new_x="LMARGIN", new_y="NEXT")

    section("Incident Details")
    row("Reference Code", report.reference_code)
    row("Submitted At", report.created_at.strftime("%Y-%m-%d %H:%M UTC"))
    row("Category", report.category.replace("_", " ").title())
    row("Channel", report.channel.upper())
    row("Suspect Handle / URL", fields["suspect_identifier"] or "Not provided")
    row(
        "Amount Lost (RWF)",
        f"{report.amount_lost_rwf:,} RWF" if report.amount_lost_rwf is not None else "Not specified",
    )

    section("Reporter Information")
    if report.is_anonymous:
        row("Identity", "Anonymous report (no personal identity stored)")
    else:
        row("Name", fields["reporter_name"] or "Not provided")
        row("Contact", fields["reporter_contact"] or "Not provided")

    section("Incident Summary (Secrets Redacted)")
    pdf.set_x(10)
    pdf.set_font("Helvetica", "", 10)
    pdf.multi_cell(190, 6, _ascii_safe(fields["summary"] or ""), new_x="LMARGIN", new_y="NEXT")

    section("Official Rwanda Reporting Contacts")
    pdf.set_x(10)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.multi_cell(
        190,
        5.5,
        _ascii_safe(
            "- Rwanda Investigation Bureau (RIB) Cybercrime Hotline: 166 (https://www.rib.gov.rw)\n"
            "- National Cyber Security Authority (NCSA / Rw-CERT): 9009 (https://cert.gov.rw)\n"
            "- Rwanda National Police Emergency: 112\n"
            "- MTN / Airtel Mobile Money Support: 100"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    return bytes(pdf.output())
