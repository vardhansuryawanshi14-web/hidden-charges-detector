"""Website only: a one-page PDF summary of one analysis (ReportLab)."""
import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

NOTE = "AI-extracted; check the original document. Unverified values were not found word for word in the document."
MAX_VALUE_CHARS = 90


def _clean(text) -> str:
    """Safe text for a ReportLab paragraph; the built-in font has no ₹ sign (documents also use ` for ₹)."""
    return escape(str(text if text is not None else "").replace("₹", "Rs. ").replace("`", "Rs. "))


def build_report(analysis: dict) -> bytes:
    """analysis: the dict returned by GET /api/analyses/{id} (file_name, target_variant, created_at,
    summary_text, red_flags, fields)."""
    styles = getSampleStyleSheet()
    small = styles["BodyText"].clone("small", fontSize=8, leading=10)
    cell = small.clone("cell", fontSize=7.5, leading=9)
    story = [
        Paragraph("Hidden Charges Detector - fee report", styles["Title"]),
        Paragraph(f"<b>Document:</b> {_clean(analysis['file_name'])} &nbsp; "
                  f"<b>Product:</b> {_clean(analysis.get('target_variant') or 'main product')} &nbsp; "
                  f"<b>Date:</b> {_clean(str(analysis['created_at'])[:10])}", small),
        Spacer(1, 6),
        Paragraph(_clean(analysis.get("summary_text") or ""), small),
        Spacer(1, 8),
    ]
    rows = [["Charge", "Value", "Page", "Check"]]
    for field in analysis["fields"]:
        value = field.get("corrected_value") or field["value_raw"]
        present = value != "NOT_PRESENT"
        shown = value if len(value) <= MAX_VALUE_CHARS else value[:MAX_VALUE_CHARS] + "..."
        rows.append([Paragraph(_clean(field["label"]), cell),
                     Paragraph(_clean(shown if present else "Not stated"), cell),
                     str(field["page"] or "-"),
                     "corrected by admin" if field.get("corrected_by_admin")
                     else ("verified" if field["verified"] else "unverified") if present else "-"])
    table = Table(rows, colWidths=[4.6 * cm, 9.6 * cm, 1.2 * cm, 2.2 * cm], repeatRows=1)
    table.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 7.5),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story += [table, Spacer(1, 8), Paragraph("<b>Red flags</b>", small)]
    flags = analysis.get("red_flags") or []
    story += [Paragraph("- " + _clean(f["text"]), small) for f in flags] or [Paragraph("None found.", small)]
    story += [Spacer(1, 8), Paragraph(f"<i>{_clean(NOTE)}</i>", small)]

    buffer = io.BytesIO()
    SimpleDocTemplate(buffer, pagesize=A4, leftMargin=1.5 * cm, rightMargin=1.5 * cm,
                      topMargin=1.2 * cm, bottomMargin=1.2 * cm,
                      title="Fee report", author="Hidden Charges Detector").build(story)
    return buffer.getvalue()
