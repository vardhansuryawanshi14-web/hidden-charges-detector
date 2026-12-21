"""Public endpoints (no login): demo documents with their stored result, and the research results.

Guests can only look: nothing here calls an LLM, uploads a file or writes to the database.
"""
import uuid

from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from backend.routes_analyze import DEMO_BUCKET, load_analysis
from src import config
from src.db import read_engine

router = APIRouter(prefix="/api")


@router.get("/demo-documents")
def demo_documents() -> list[dict]:
    """The public demo documents that have a finished analysis, newest first."""
    with read_engine.connect() as conn:
        rows = conn.execute(text(
            "select id, file_name, bank, doc_type, page_count, created_at from public.documents d "
            "where source = 'demo' and is_public and exists (select 1 from public.analyses a "
            "where a.document_id = d.id and a.status = 'done') order by created_at desc")).mappings().all()
    return [{**r, "pdf_url": f"{config.SUPABASE_URL}/storage/v1/object/public/{DEMO_BUCKET}/{r['id']}.pdf"}
            for r in rows]


@router.get("/demo/{document_id}")
def demo_result(document_id: uuid.UUID) -> dict:
    """The newest stored analysis of one public demo document."""
    with read_engine.connect() as conn:
        analysis_id = conn.execute(text(
            "select a.id from public.analyses a join public.documents d on d.id = a.document_id "
            "where d.id = :id and d.source = 'demo' and d.is_public and a.status = 'done' "
            "order by a.created_at desc limit 1"), {"id": document_id}).scalar()
    analysis = load_analysis(analysis_id) if analysis_id else None
    if analysis is None:
        raise HTTPException(404, "Demo document not found")
    return analysis


@router.get("/experiments")
def experiments() -> list[dict]:
    """Every row of experiment_results, for the Research page."""
    with read_engine.connect() as conn:
        rows = conn.execute(text("select * from public.experiment_results "
                                 "order by experiment, dataset, method, chunk_size")).mappings().all()
    return [dict(r) for r in rows]
