"""Website only: a one-page PDF summary of one analysis (ReportLab), branded FeeLens AI.

Layout: logo + title with a thin lime rule, a document box, three summary bullets, the 12 charges with their
source quote and page, red flags in a red box, and a footer on every page. The numbers are not computed here:
values, red flags and checks come from the analysis exactly as the website shows them.
DejaVu Sans (src/fonts/, free licence in LICENSE_DEJAVU) is embedded because the built-in PDF fonts have no ₹ sign.
"""
import datetime as dt
import io
import re
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

NOTE = "Unverified values were not found word for word in the document; check them in the original."
FOOTER = "FeeLens AI · AI-extracted, check the original document"
# Same wording as the quote box on the Results page.
QUOTE_LABELS = {True: "Exact quote from the PDF", False: "Text returned by the AI (not found word for word)"}
MAX_VALUE_CHARS = 90
MAX_QUOTE_CHARS = 120
KEY_CHARGES = ("interest_rate", "annual_fee", "late_payment_fee")

BLACK, WHITE = colors.HexColor("#0B0B0C"), colors.white
LIME, AMBER = colors.HexColor("#C6F432"), colors.HexColor("#F59E0B")
RED, RED_BG = colors.HexColor("#DC2626"), colors.HexColor("#FEF2F2")
GREY, LINE, BOX_BG = colors.HexColor("#71717A"), colors.HexColor("#E5E5E5"), colors.HexColor("#FAFAFA")

FONT_DIR = Path(__file__).parent / "fonts"
FONT, BOLD, ITALIC = "DejaVuSans", "DejaVuSans-Bold", "DejaVuSans-Oblique"
for _name in (FONT, BOLD, ITALIC):
    if _name not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(_name, str(FONT_DIR / f"{_name}.ttf")))
pdfmetrics.registerFontFamily(FONT, normal=FONT, bold=BOLD, italic=ITALIC, boldItalic=BOLD)

# Rs. / Rs / INR / ` (a font stand-in for ₹ in some bank PDFs) before an amount -> ₹
_RUPEE = re.compile(r"(?:\bRs\.?|\bINR\b|`)\s*(?=\d)", re.I)


def rupees(text) -> str:
    """Show every rupee amount with the ₹ sign: 'Rs. 1,300' -> '₹1,300'."""
    return _RUPEE.sub("₹", str(text if text is not None else "").replace("₹ ", "₹"))


def _clean(text) -> str:
    """Safe text for a ReportLab paragraph, money shown with ₹."""
    return escape(rupees(text))


def _short(text: str, limit: int) -> str:
    """Cut at a word boundary and add '…' when longer than limit."""
    text = " ".join(str(text).split())
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def _style(name: str, size: float = 8, font: str = FONT, color=BLACK, **kw) -> ParagraphStyle:
    kw.setdefault("leading", size * 1.3)
    return ParagraphStyle(name, fontName=font, fontSize=size, textColor=color, **kw)


def _logo_and_footer(canvas, doc) -> None:
    """Small logo mark next to the title, and the footer line on every page."""
    width, height = A4
    canvas.saveState()
    x, s = doc.leftMargin, 0.62 * cm
    y = height - doc.topMargin - s
    canvas.setFillColor(LIME)
    canvas.roundRect(x, y, s, s, 0.14 * cm, stroke=0, fill=1)
    canvas.setStrokeColor(BLACK)
    canvas.setLineWidth(1.3)   # the website's "document" mark: two text lines
    canvas.line(x + 0.16 * cm, y + 0.38 * cm, x + 0.46 * cm, y + 0.38 * cm)
    canvas.line(x + 0.16 * cm, y + 0.24 * cm, x + 0.36 * cm, y + 0.24 * cm)

    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.5)
    canvas.line(doc.leftMargin, 1.25 * cm, width - doc.rightMargin, 1.25 * cm)
    canvas.setFont(FONT, 7)
    canvas.setFillColor(GREY)
    canvas.drawString(doc.leftMargin, 0.85 * cm, FOOTER)
    canvas.drawRightString(width - doc.rightMargin, 0.85 * cm,
                           f"Page {doc.page} · Generated {dt.date.today().isoformat()}")
    canvas.restoreState()


def _document_box(analysis: dict, full_width: float) -> Table:
    label, value = _style("box-label", 6.5, BOLD, GREY), _style("box-value", 8)
    kind = (analysis.get("doc_type") or "-").capitalize()
    items = [("DOCUMENT", analysis["file_name"]),
             ("PRODUCT", analysis.get("target_variant") or "Main product"),
             ("TYPE", kind),
             ("PAGES", analysis.get("page_count") or "-"),
             ("ANALYSED", str(analysis["created_at"])[:10])]
    widths = [0.38, 0.25, 0.13, 0.09, 0.15]
    box = Table([[Paragraph(name, label) for name, _ in items],
                 [Paragraph(_clean(v), value) for _, v in items]],
                colWidths=[w * full_width for w in widths])
    box.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), BOX_BG),
        ("BOX", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, 0), 6), ("BOTTOMPADDING", (0, 0), (-1, 0), 0),
        ("TOPPADDING", (0, 1), (-1, 1), 2), ("BOTTOMPADDING", (0, 1), (-1, 1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
    ]))
    return box


def _value(field: dict) -> str:
    """The value the website shows (an admin's correction, "Not applicable to this card", or the AI value)."""
    return field.get("value") or field.get("corrected_value") or field["value_raw"]


def _summary_bullets(analysis: dict) -> list[str]:
    """Three short lines from the same fields the summary text uses: found/confirmed, key charges, not stated."""
    fields = analysis["fields"]
    found = [f for f in fields if _value(f) != "NOT_PRESENT"]
    confirmed = sum(1 for f in found if f["verified"])
    key = [f"{f['label']}: {_value(f)}" for f in found
           if f["field_key"] in KEY_CHARGES and not f.get("not_applicable")]
    missing = [f["label"] for f in fields if f not in found]
    return [f"Found {len(found)} of 12 common charges; {confirmed} confirmed by an exact quote from the document.",
            ("Key charges: " + "; ".join(_short(k, 70) for k in key) + ".") if key
            else "None of interest rate, annual fee or late payment fee is stated.",
            ("Not stated: " + ", ".join(missing) + ".") if missing else "All 12 charges are stated."]


def _charges_table(analysis: dict, full_width: float) -> Table:
    head, cell = _style("head", 7, BOLD, WHITE), _style("cell", 7)
    quote, muted = _style("quote", 6.6, ITALIC, GREY), _style("muted", 7, color=GREY)
    strong, badge = _style("value", 7, BOLD), _style("badge", 6.2, BOLD, alignment=TA_CENTER)
    rows = [[Paragraph(h, head) for h in ("Charge", "Value", "Page", "Source text", "Check")]]
    badges = []
    for i, field in enumerate(analysis["fields"], start=1):
        value = _value(field)
        if value == "NOT_PRESENT":
            rows.append([Paragraph(_clean(field["label"]), muted), Paragraph("Not stated", muted),
                         Paragraph("-", muted), Paragraph("", muted), Paragraph("-", muted)])
            continue
        if field.get("corrected_by_admin"):
            check, fill = "CORRECTED", LINE
        elif field.get("not_applicable"):
            check, fill = "NOT FOR THIS CARD", LINE
        elif field["verified"]:
            check, fill = "VERIFIED", LIME
        else:
            check, fill = "UNVERIFIED", AMBER
        said = _clean(_short(field["quote"], MAX_QUOTE_CHARS)) if field.get("quote") else ""
        rows.append([Paragraph(_clean(field["label"]), cell),
                     Paragraph(_clean(_short(value, MAX_VALUE_CHARS)), strong),
                     Paragraph(str(field["page"] or "-"), cell),
                     Paragraph(f'<font name="{FONT}" size="5.8">{QUOTE_LABELS[bool(field["verified"])]}</font><br/>“{said}”'
                               if said else "", quote),
                     Paragraph(check, badge)])
        badges.append(("BACKGROUND", (4, i), (4, i), fill))
    widths = [0.19, 0.24, 0.06, 0.39, 0.12]
    table = Table(rows, colWidths=[w * full_width for w in widths], repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), BLACK),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("VALIGN", (4, 1), (4, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        *badges,
    ]))
    return table


def _red_flags_box(flags: list[dict], full_width: float) -> Table:
    title, body = _style("flag-title", 8, BOLD, RED), _style("flag", 7.5)
    lines = [Paragraph(f"Red flags ({len(flags)})" if flags else "Red flags", title)]
    lines += [Paragraph("• " + _clean(f["text"]), body) for f in flags] or [
        Paragraph("None: no charge is higher than most documents of this kind in our study.", body)]
    box = Table([[line] for line in lines], colWidths=[full_width])
    box.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), RED_BG if flags else BOX_BG),
        ("BOX", (0, 0), (-1, -1), 0.8, RED if flags else LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("TOPPADDING", (0, 0), (-1, 0), 6), ("BOTTOMPADDING", (0, -1), (-1, -1), 6),
    ]))
    return box


def build_report(analysis: dict) -> bytes:
    """analysis: the dict returned by GET /api/analyses/{id} (file_name, doc_type, page_count, target_variant,
    created_at, red_flags, fields)."""
    margin = 1.5 * cm
    full_width = A4[0] - 2 * margin
    title = _style("title", 15, BOLD, leftIndent=0.85 * cm, leading=18)
    section, bullet = _style("section", 9, BOLD), _style("bullet", 7.8, leftIndent=9, bulletIndent=0)

    rule = Table([[""]], colWidths=[full_width], rowHeights=[2])
    rule.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), LIME)]))
    story = [Paragraph("FeeLens AI — Fee Report", title), Spacer(1, 4), rule, Spacer(1, 8),
             _document_box(analysis, full_width), Spacer(1, 8),
             Paragraph("Summary", section), Spacer(1, 2)]
    story += [Paragraph(_clean(line), bullet, bulletText="•") for line in _summary_bullets(analysis)]
    story += [Spacer(1, 8), _charges_table(analysis, full_width), Spacer(1, 8),
              _red_flags_box(analysis.get("red_flags") or [], full_width), Spacer(1, 6),
              Paragraph(_clean(NOTE), _style("note", 6.8, ITALIC, GREY))]

    buffer = io.BytesIO()
    SimpleDocTemplate(buffer, pagesize=A4, leftMargin=margin, rightMargin=margin,
                      topMargin=1.2 * cm, bottomMargin=1.7 * cm,
                      title="FeeLens AI — Fee Report", author="FeeLens AI").build(
        story, onFirstPage=_logo_and_footer, onLaterPages=_logo_and_footer)
    return buffer.getvalue()


if __name__ == "__main__":  # quick self-check
    assert rupees("Rs. 1,300") == "₹1,300" and rupees("Rs.500") == "₹500" and rupees("INR 750") == "₹750"
    assert rupees("`300 & Maximum ₹ 1250") == "₹300 & Maximum ₹1250" and rupees("3.75% p.m.") == "3.75% p.m."
    assert _short("a " * 100, 20).endswith("…") and len(_short("a " * 100, 20)) <= 21
    row = {"value_raw": "Rs. 500", "page": 1, "quote": "word " * 40}   # the longest case must stay on one page
    sample = {"file_name": "sample.pdf", "created_at": "2026-01-01", "red_flags": [{"text": "word " * 25}] * 3,
              "fields": [{**row, "field_key": str(n), "label": "Charge", "verified": n % 2 == 0} for n in range(12)]}
    import pymupdf
    pages = pymupdf.open(stream=build_report(sample), filetype="pdf")
    shown = " ".join(pages[0].get_text().split())
    assert len(pages) == 1 and all(shown.count(label) == 6 for label in QUOTE_LABELS.values()), (len(pages), shown)
    print("report.py self-check ok")
