"""Analyze endpoints: upload a PDF and get its 12 fees, re-run for another product, read one analysis back.

Design (CLAUDE.md section 5): extraction = Method 2 (plain prompting, src/llm_prompting.py) and a quote check:
a value is "verified" only when its quote is found in the document text. Chunks/embeddings for the chat
are NOT made here; the chat will create them the first time it is used.

Website-only additions (2026-12-22; the research pipeline and its results are unchanged):
- Second quote check for two-column pages. The page text (`sort=True`) reads left to right across both columns,
  so a sentence in one column is cut by lines of the other. If the quote is not in that text, it is looked for in
  the cited page read block by block (PyMuPDF blocks), once in the PDF's own block order and once left column then
  right column. Same exact matcher (quote_matches); only the cited page; nothing fuzzier.
- Excluded cards: a quote such as "2.5% (Excluding Infinia, Infinia Metal Edition)" does not apply when the
  selected card is one of the excluded ones. The value is then shown as NOT_APPLICABLE, with its quote, and
  is left out of red flags, the summary's key charges and the calculator. Decided when the analysis is loaded
  (no database change); an admin's correction still wins.
"""
import json
import logging
import re
import uuid

import pymupdf

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import text

from backend.auth import User, get_current_user, log_admin_action
from backend.schemas import RerunRequest
from backend.settings import load_settings, require_open_site
from src import llm_client, storage
from src.db import engine, read_engine
from src.extract_text import extract_pdf
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT
from src.llm_prompting import extract, list_variants
from src.normalize import numbers, quote_matches
from src.red_flags import DOC_NAMES, NOT_APPLICABLE, doc_kind, red_flags, summary
from src.verify_ground_truth import norm

log = logging.getLogger("backend.analyze")
router = APIRouter(prefix="/api")

BUCKET = "user-uploads"
DEMO_BUCKET = "demo-documents"
METHOD = "prompting"
# A web request must not sit for hours waiting for a quota reset (the research default is 48 h).
llm_client.MAX_WAIT_HOURS = 0.05


def read_pdf(data: bytes, max_pages: int | None = None) -> dict:
    """Check the PDF and extract its text; raise a clear 4xx error if it is not usable.
    max_pages is checked for new uploads only: a stored PDF stays usable when an admin lowers the limit."""
    if b"%PDF-" not in data[:1024]:
        raise HTTPException(415, "Only PDF files are accepted.")
    try:
        doc = extract_pdf(data=data)
    except Exception:
        raise HTTPException(400, "This PDF could not be opened (it may be damaged).") from None
    if max_pages and doc["page_count"] > max_pages:
        raise HTTPException(413, f"The PDF has {doc['page_count']} pages; the limit is {max_pages}.")
    if len(doc["low_text_pages"]) == doc["page_count"]:
        raise HTTPException(422, "No readable text was found. This may be a scanned PDF (a picture of the pages); "
                                 "please upload a PDF whose text can be selected.")
    doc["columns"] = column_readings(data)
    return doc


def column_readings(data: bytes) -> dict[int, tuple[str, str]]:
    """Page -> two block-by-block readings of the page: (the PDF's own block order, left column then right column).
    In both, each text block stays in one piece, so a sentence inside one column is not cut by the other column."""
    readings = {}
    with pymupdf.open(stream=data, filetype="pdf") as pdf:
        for number, page in enumerate(pdf, start=1):
            blocks = [b for b in page.get_text("blocks") if b[6] == 0]   # b = (x0, y0, x1, y1, text, no, type)
            middle = page.rect.width / 2
            by_column = sorted(blocks, key=lambda b: (b[0] >= middle, b[1], b[0]))
            readings[number] = tuple(norm(" ".join(b[4] for b in order)) for order in (blocks, by_column))
    return readings


class Pages(dict):
    """Page number -> page text (exactly what the LLM sees), plus `columns` for the second quote check."""
    columns: dict[int, tuple[str, str]] = {}


def page_texts(doc: dict) -> Pages:
    """Page number -> text, normalised exactly like the research pipeline (so cached answers are reused)."""
    pages = Pages({p["page"]: norm(p["text"]) for p in doc["pages"]})
    pages.columns = doc.get("columns", {})
    return pages


def quote_found(quote: str, page: int | None, full_text: str, columns: dict[int, tuple[str, str]]) -> bool:
    """The quote check: word for word in the document text, or else word for word in the cited page read
    column by column (two-column layouts). Same matcher both times."""
    if quote_matches(quote, full_text):
        return True
    return page in columns and any(quote_matches(quote, reading) for reading in columns[page])


_EXCLUDING = re.compile(r"\(\s*(?:excluding|except(?:\s+for)?|not\s+applicable\s+(?:for|to|on))\s+([^)]*)\)", re.I)
_NAME_WORDS = re.compile(r"\b(?:hdfc|bank|credit|cards?)\b")


def _card_name(text: str) -> str:
    """'Infinia (Metal Edition)' and 'Infinia Metal Edition' -> 'infinia metal edition'."""
    words = re.sub(r"[^a-z0-9]+", " ", text.lower())
    return " ".join(_NAME_WORDS.sub(" ", words).split())


def excluded_for(quote: str | None, variant: str | None) -> bool:
    """True when the quote says the charge does not apply to the selected card, e.g. "(Excluding Infinia,
    Infinia Metal Edition)" for "Infinia (Metal Edition)". The whole card name must match one listed name."""
    target = _card_name(variant or "")
    if not quote or not target:
        return False
    return any(_card_name(name) == target
               for listed in _EXCLUDING.findall(quote)
               for name in re.split(r",|&|/|\band\b", listed, flags=re.I))


def field_rows(preds: dict, full_text: str, columns: dict[int, tuple[str, str]] | None = None) -> list[dict]:
    """12 rows for extracted_fields, each with the quote check."""
    rows = []
    for key in FIELD_KEYS:
        value, page, quote = preds.get(key, (NOT_PRESENT, "", ""))
        present = value != NOT_PRESENT
        page = int(page) if present and str(page).isdigit() else None
        rows.append({
            "field_key": key, "value_raw": value,
            "value_normalized": " ".join(f"{n:g}" for n in numbers(value)) if present else None,
            "page": page,
            "quote": quote if present and quote else None,
            "verified": present and quote_found(quote, page, full_text, columns or {}),
        })
    return rows


def shown_values(rows: list[dict], variant: str | None) -> dict[str, str]:
    """Field -> value used for red flags, summary, report and calculator: NOT_APPLICABLE when the quote
    excludes the selected card."""
    return {r["field_key"]: NOT_APPLICABLE if r["value_raw"] != NOT_PRESENT and excluded_for(r["quote"], variant)
            else r["value_raw"] for r in rows}


def load_analysis(analysis_id: uuid.UUID) -> dict | None:
    """One analysis with its document name and 12 fields, or None."""
    with read_engine.connect() as conn:
        row = conn.execute(text(
            "select a.*, d.file_name, d.page_count, d.doc_type from public.analyses a "
            "join public.documents d on d.id = a.document_id where a.id = :id"), {"id": analysis_id}).first()
        if row is None:
            return None
        fields = conn.execute(text(
            "select id, field_key, value_raw, value_normalized, page, quote, verified, corrected_value, "
            "corrected_at "
            "from public.extracted_fields where analysis_id = :id"), {"id": analysis_id}).mappings().all()
    order = {key: i for i, key in enumerate(FIELD_KEYS)}
    result = dict(row._mapping)
    result["user_id"] = str(result["user_id"]) if result["user_id"] else None
    # value = what the website shows: the admin's correction if there is one, else NOT_APPLICABLE when the quote
    # excludes the selected card, else the AI's value (value_raw)
    variant = result.get("target_variant")

    def shown(f) -> dict:
        not_applicable = (f["corrected_value"] is None and f["value_raw"] != NOT_PRESENT
                          and excluded_for(f["quote"], variant))
        return {**f, "label": FIELD_BY_KEY[f["field_key"]].label,
                "value": f["corrected_value"] or (NOT_APPLICABLE if not_applicable else f["value_raw"]),
                "not_applicable": not_applicable, "corrected_by_admin": f["corrected_value"] is not None}
    result["fields"] = sorted((shown(f) for f in fields), key=lambda f: order.get(f["field_key"], 99))
    return result


def owned_analysis(analysis_id: uuid.UUID, user: User) -> dict:
    """The analysis if the user owns it or is an admin; otherwise 404 (we do not reveal that it exists)."""
    result = load_analysis(analysis_id)
    if result is None or (result["user_id"] != user.id and user.role != "admin"):
        raise HTTPException(404, "Analysis not found")
    return result


def field_values(analysis: dict) -> dict[str, str]:
    """Field -> value to use (an admin's correction wins over the AI value)."""
    return {f["field_key"]: f["value"] for f in analysis["fields"]}


def run_analysis(document_id: uuid.UUID, owner_id: str | None, pages: dict[int, str], kind: str,
                 variant: str = "", variants: list[str] | None = None) -> uuid.UUID:
    """Create an analysis row and fill it: variant choice, Method 2 extraction, quote check, red flags,
    summary. Uses the LLM chosen in the settings. On any error the analysis is saved as 'failed' and a 502
    is raised."""
    provider = load_settings().active_llm
    model = llm_client.PROVIDERS[provider][1]()
    with engine.begin() as conn:
        analysis_id = conn.execute(text(
            "insert into public.analyses (document_id, user_id, method, model, status) "
            "values (:doc, :user_id, :method, :model, 'processing') returning id"),
            {"doc": document_id, "user_id": owner_id, "method": METHOD, "model": model}).scalar_one()
    try:
        if not variant:
            variants = list_variants(pages, provider)
            variant = variants[0] if variants else ""
        preds, _latency = extract(pages, variant, provider)
        if not preds:
            raise ValueError("the model did not return valid JSON")
        rows = field_rows(preds, " ".join(pages.values()), getattr(pages, "columns", {}))
        values = shown_values(rows, variant)
        flags = red_flags(values, kind)
        with engine.begin() as conn:
            conn.execute(text(
                "insert into public.extracted_fields (analysis_id, field_key, value_raw, value_normalized, page, "
                "quote, verified) values (:analysis_id, :field_key, :value_raw, :value_normalized, :page, :quote, "
                ":verified)"), [{**r, "analysis_id": analysis_id} for r in rows])
            conn.execute(text(
                "update public.analyses set status = 'done', target_variant = :variant, summary_text = :summary, "
                "red_flags = cast(:flags as jsonb), variants = cast(:variants as jsonb) where id = :id"),
                {"id": analysis_id, "variant": variant or None, "flags": json.dumps(flags, ensure_ascii=False),
                 "variants": json.dumps(variants, ensure_ascii=False) if variants else None,
                 "summary": summary(values, {r["field_key"]: r["verified"] for r in rows}, flags, kind)})
    except Exception as error:
        log.exception("Analysis %s failed", analysis_id)
        with engine.begin() as conn:
            conn.execute(text("update public.analyses set status = 'failed', error = :error where id = :id"),
                         {"id": analysis_id, "error": f"{type(error).__name__}: {error}"[:500]})
        raise HTTPException(502, f"The analysis failed, please try again (analysis id {analysis_id}).") from None
    return analysis_id


def store_document(file: UploadFile, owner_id: str | None, source: str,
                   bank: str | None = None) -> tuple[uuid.UUID, dict[int, str], str]:
    """Check an uploaded PDF against the limits in the settings, save it in Storage and as a documents row.
    Returns (document id, page texts, kind). source: 'upload' (private) or 'demo' (public, no owner)."""
    limits = load_settings()
    max_bytes = limits.max_upload_mb * 1024 * 1024
    data = file.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(413, f"The file is larger than {limits.max_upload_mb} MB.")
    doc = read_pdf(data, limits.max_pages)
    pages = page_texts(doc)
    kind = doc_kind(" ".join(pages.values()))

    document_id = uuid.uuid4()
    demo = source == "demo"
    bucket, path = (DEMO_BUCKET, f"{document_id}.pdf") if demo else (BUCKET, f"{owner_id}/{document_id}.pdf")
    try:
        storage.upload(bucket, path, data)
    except Exception as error:
        log.error("Storage upload failed: %s", error)
        raise HTTPException(502, "Could not store the file, please try again.") from None
    with engine.begin() as conn:
        conn.execute(text(
            "insert into public.documents (id, user_id, file_name, storage_path, doc_type, bank, page_count, source, "
            "is_public) values (:id, :user_id, :file_name, :path, :doc_type, :bank, :pages, :source, :is_public)"),
            {"id": document_id, "user_id": owner_id, "file_name": file.filename or "upload.pdf",
             "path": f"{bucket}/{path}", "doc_type": DOC_NAMES[kind], "bank": bank, "pages": doc["page_count"],
             "source": source, "is_public": demo})
    return document_id, pages, kind


@router.post("/analyze")
def analyze(file: UploadFile = File(...), target_variant: str = Form(""),
            user: User = Depends(require_open_site)) -> dict:
    """Upload one PDF (limits: see the settings; default 10 MB, 40 pages) and extract the 12 fees for one card/loan variant.
    Without target_variant the model first lists the products in the document and the first one is used;
    the full list is returned as `variants` so the user can re-run for another one."""
    document_id, pages, kind = store_document(file, user.id, "upload")
    analysis_id = run_analysis(document_id, user.id, pages, kind, target_variant.strip())
    return load_analysis(analysis_id)


def stored_pages(document_id: uuid.UUID) -> tuple[dict[int, str], str | None]:
    """Download a document's PDF from Storage: (page texts, doc_type). Used by re-run and by the chat."""
    with read_engine.connect() as conn:
        document = conn.execute(text("select storage_path, doc_type from public.documents where id = :id"),
                                {"id": document_id}).first()
    if document is None:  # deleted a moment ago
        raise HTTPException(404, "Document not found")
    bucket, _, path = document.storage_path.partition("/")
    try:
        data = storage.download(bucket, path)
    except Exception as error:
        log.error("Storage download failed: %s", error)
        raise HTTPException(502, "Could not read the stored file, please try again.") from None
    return page_texts(read_pdf(data)), document.doc_type


@router.post("/analyses/{analysis_id}/rerun")
def rerun(analysis_id: uuid.UUID, body: RerunRequest, user: User = Depends(require_open_site)) -> dict:
    """Extract again from the SAME stored PDF for another product (no new upload). Creates a new analysis."""
    old = owned_analysis(analysis_id, user)
    variant = body.target_variant.strip()
    if old["variants"] and variant not in old["variants"]:
        raise HTTPException(400, "Choose one of the products found in this document: " + ", ".join(old["variants"]))
    pages, doc_type = stored_pages(old["document_id"])
    kind = doc_kind(doc_type or " ".join(pages.values()))
    new_id = run_analysis(old["document_id"], old["user_id"], pages, kind, variant, old["variants"])
    if old["user_id"] != user.id:  # an admin re-ran someone else's analysis
        with engine.begin() as conn:
            log_admin_action(conn, user, "analysis.rerun", "analysis", analysis_id,
                             {"owner": old["user_id"], "new_analysis_id": new_id, "target_variant": variant})
    return load_analysis(new_id)


@router.get("/analyses/{analysis_id}")
def get_analysis(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> dict:
    """One analysis with its 12 fields and the product list. Only the owner or an admin; others get 404."""
    return owned_analysis(analysis_id, user)
