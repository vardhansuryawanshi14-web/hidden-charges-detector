"""Analyze endpoints: upload a PDF and get its 12 fees; read one analysis back.

Design (CLAUDE.md section 5): extraction = Method 2 (plain prompting, src/llm_prompting.py) and a quote check:
a value is "verified" only when its quote is found in the document text. Chunks/embeddings for the chat
are NOT made here; the chat will create them the first time it is used.
"""
import json
import logging
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import text

from backend.auth import User, get_current_user
from src import config, llm_client, storage
from src.db import engine
from src.extract_text import extract_pdf
from src.fields import FIELD_BY_KEY, FIELD_KEYS, NOT_PRESENT
from src.llm_prompting import extract, list_variants
from src.normalize import numbers, quote_matches
from src.red_flags import red_flags, summary
from src.verify_ground_truth import norm

log = logging.getLogger("backend.analyze")
router = APIRouter(prefix="/api")

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 40
BUCKET = "user-uploads"
METHOD = "prompting"
PROVIDER = "gemini"
# A web request must not sit for hours waiting for a quota reset (the research default is 48 h).
llm_client.MAX_WAIT_HOURS = 0.05


def read_pdf(upload: UploadFile) -> tuple[bytes, dict]:
    """Check the upload and extract its text; raise a clear 4xx error if it is not usable."""
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 10 MB.")
    if b"%PDF-" not in data[:1024]:
        raise HTTPException(415, "Only PDF files are accepted.")
    try:
        doc = extract_pdf(data=data)
    except Exception:
        raise HTTPException(400, "This PDF could not be opened (it may be damaged).") from None
    if doc["page_count"] > MAX_PAGES:
        raise HTTPException(413, f"The PDF has {doc['page_count']} pages; the limit is {MAX_PAGES}.")
    if len(doc["low_text_pages"]) == doc["page_count"]:
        raise HTTPException(422, "No readable text was found. This may be a scanned PDF (a picture of the pages); "
                                 "please upload a PDF whose text can be selected.")
    return data, doc


def field_rows(preds: dict, full_text: str) -> list[dict]:
    """12 rows for extracted_fields, each with the quote check."""
    rows = []
    for key in FIELD_KEYS:
        value, page, quote = preds.get(key, (NOT_PRESENT, "", ""))
        present = value != NOT_PRESENT
        rows.append({
            "field_key": key, "value_raw": value,
            "value_normalized": " ".join(f"{n:g}" for n in numbers(value)) if present else None,
            "page": int(page) if present and str(page).isdigit() else None,
            "quote": quote if present and quote else None,
            "verified": present and quote_matches(quote, full_text),
        })
    return rows


def load_analysis(analysis_id: uuid.UUID) -> dict | None:
    """One analysis with its document name and 12 fields, or None."""
    with engine.connect() as conn:
        row = conn.execute(text(
            "select a.*, d.file_name, d.page_count from public.analyses a "
            "join public.documents d on d.id = a.document_id where a.id = :id"), {"id": analysis_id}).first()
        if row is None:
            return None
        fields = conn.execute(text(
            "select id, field_key, value_raw, value_normalized, page, quote, verified, corrected_value "
            "from public.extracted_fields where analysis_id = :id"), {"id": analysis_id}).mappings().all()
    order = {key: i for i, key in enumerate(FIELD_KEYS)}
    result = dict(row._mapping)
    result["user_id"] = str(result["user_id"]) if result["user_id"] else None
    result["fields"] = sorted(({**f, "label": FIELD_BY_KEY[f["field_key"]].label} for f in fields),
                              key=lambda f: order.get(f["field_key"], 99))
    return result


@router.post("/analyze")
def analyze(file: UploadFile = File(...), target_variant: str = Form(""),
            user: User = Depends(get_current_user)) -> dict:
    """Upload one PDF (max 10 MB, 40 pages) and extract the 12 fees for one card/loan variant.
    Without target_variant the model first lists the products in the document and the first one is used;
    the full list is returned as `variants` so the user can re-run for another one."""
    data, doc = read_pdf(file)
    pages = {p["page"]: norm(p["text"]) for p in doc["pages"]}  # same text as the research pipeline

    document_id = uuid.uuid4()
    path = f"{user.id}/{document_id}.pdf"
    try:
        storage.upload(BUCKET, path, data)
    except Exception as error:
        log.error("Storage upload failed: %s", error)
        raise HTTPException(502, "Could not store the file, please try again.") from None

    with engine.begin() as conn:
        conn.execute(text(
            "insert into public.documents (id, user_id, file_name, storage_path, page_count, source) "
            "values (:id, :user_id, :file_name, :path, :pages, 'upload')"),
            {"id": document_id, "user_id": user.id, "file_name": file.filename or "upload.pdf",
             "path": f"{BUCKET}/{path}", "pages": doc["page_count"]})
        analysis_id = conn.execute(text(
            "insert into public.analyses (document_id, user_id, method, model, status) "
            "values (:doc, :user_id, :method, :model, 'processing') returning id"),
            {"doc": document_id, "user_id": user.id, "method": METHOD, "model": config.GEMINI_MODEL}).scalar_one()

    variants = None
    try:
        variant = target_variant.strip()
        if not variant:
            variants = list_variants(pages, PROVIDER)
            variant = variants[0] if variants else ""
        preds, _latency = extract(pages, variant, PROVIDER)
        if not preds:
            raise ValueError("the model did not return valid JSON")
        rows = field_rows(preds, " ".join(pages.values()))
        values = {r["field_key"]: r["value_raw"] for r in rows}
        flags = red_flags(values)
        with engine.begin() as conn:
            conn.execute(text(
                "insert into public.extracted_fields (analysis_id, field_key, value_raw, value_normalized, page, "
                "quote, verified) values (:analysis_id, :field_key, :value_raw, :value_normalized, :page, :quote, "
                ":verified)"), [{**r, "analysis_id": analysis_id} for r in rows])
            conn.execute(text(
                "update public.analyses set status = 'done', target_variant = :variant, summary_text = :summary, "
                "red_flags = cast(:flags as jsonb) where id = :id"),
                {"id": analysis_id, "variant": variant or None, "flags": json.dumps(flags, ensure_ascii=False),
                 "summary": summary(values, {r["field_key"]: r["verified"] for r in rows}, flags)})
    except Exception as error:
        log.exception("Analysis %s failed", analysis_id)
        with engine.begin() as conn:
            conn.execute(text("update public.analyses set status = 'failed', error = :error where id = :id"),
                         {"id": analysis_id, "error": f"{type(error).__name__}: {error}"[:500]})
        raise HTTPException(502, f"The analysis failed, please try again (analysis id {analysis_id}).") from None

    return {**load_analysis(analysis_id), "variants": variants}


@router.get("/analyses/{analysis_id}")
def get_analysis(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> dict:
    """One analysis with its 12 fields. Only the owner or an admin; everyone else gets 404."""
    result = load_analysis(analysis_id)
    if result is None or (result["user_id"] != user.id and user.role != "admin"):
        raise HTTPException(404, "Analysis not found")
    return result
