"""History, delete, compare, PDF report and cost calculator for a user's analyses.

All need login. Only the owner (or an admin) may touch an analysis; anyone else gets 404.
The fee logic lives in src/ (costs.py, red_flags.py, report.py); this file only does HTTP + database.
"""
import logging
import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import text

from backend.auth import User, get_current_user, log_admin_action
from backend.routes_analyze import field_values, owned_analysis
from backend.schemas import CalculateRequest, CompareRequest
from src import storage
from src.costs import calculate, compare_fees
from src.db import engine, read_engine
from src.report import build_report

log = logging.getLogger("backend.analyses")
router = APIRouter(prefix="/api")
REPORTS_BUCKET = "reports"


@router.get("/analyses")
def list_analyses(page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=50),
                  search: str = Query("", max_length=100), user: User = Depends(get_current_user)) -> dict:
    """The user's own analyses, newest first; optional search in file name or bank."""
    pattern = "%" + search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    where = ("from public.analyses a join public.documents d on d.id = a.document_id "
             "where a.user_id = :uid and (d.file_name ilike :pattern or coalesce(d.bank, '') ilike :pattern)")
    params = {"uid": user.id, "pattern": pattern}
    with read_engine.connect() as conn:
        total = conn.execute(text(f"select count(*) {where}"), params).scalar_one()
        items = conn.execute(text(
            "select a.id, d.file_name, d.bank, d.doc_type, a.target_variant, a.status, a.created_at, "
            "(select count(*) from public.extracted_fields f where f.analysis_id = a.id "
            " and coalesce(f.corrected_value, f.value_raw) <> 'NOT_PRESENT') as fees_found, "
            f"coalesce(jsonb_array_length(a.red_flags), 0) as red_flag_count {where} "
            "order by a.created_at desc limit :limit offset :offset"),
            {**params, "limit": page_size, "offset": (page - 1) * page_size}).mappings().all()
    return {"items": [dict(i) for i in items], "page": page, "page_size": page_size, "total": total}


@router.delete("/analyses/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> Response:
    """Delete one analysis (and its saved report). If its document has no other analyses, the document
    row (with its chat chunks) and the PDF in Storage are deleted too."""
    analysis = owned_analysis(analysis_id, user)
    with engine.begin() as conn:
        conn.execute(text("delete from public.analyses where id = :id"), {"id": analysis_id})
        others = conn.execute(text("select count(*) from public.analyses where document_id = :doc"),
                              {"doc": analysis["document_id"]}).scalar_one()
        pdf_path = None
        if others == 0:
            pdf_path = conn.execute(text("delete from public.documents where id = :doc returning storage_path"),
                                    {"doc": analysis["document_id"]}).scalar_one()
        if analysis["user_id"] != user.id:  # an admin deleted someone else's analysis
            log_admin_action(conn, user, "analysis.delete", "analysis", analysis_id, {
                "owner": analysis["user_id"], "file_name": analysis["file_name"], "document_deleted": others == 0})
    # Files after the rows: if Storage fails, only an orphan file is left (logged), never a broken row.
    files = [(REPORTS_BUCKET, f"{analysis['user_id']}/{analysis_id}.pdf")]
    if pdf_path:
        bucket, _, path = pdf_path.partition("/")
        files.append((bucket, path))
    for bucket, path in files:
        try:
            storage.delete(bucket, path)
        except Exception as error:
            log.error("Could not delete %s/%s: %s", bucket, path, error)
    return Response(status_code=204)


@router.post("/compare")
def compare(body: CompareRequest, user: User = Depends(get_current_user)) -> dict:
    """Two of the user's analyses side by side; for each fee, which one is cheaper."""
    first, second = (owned_analysis(analysis_id, user) for analysis_id in body.analysis_ids)
    rows = compare_fees(field_values(first), field_values(second))
    return {
        "analyses": [{"id": a["id"], "file_name": a["file_name"], "target_variant": a["target_variant"]}
                     for a in (first, second)],
        "fields": rows,
        "first_cheaper": sum(r["cheaper"] == "first" for r in rows),
        "second_cheaper": sum(r["cheaper"] == "second" for r in rows),
    }


@router.get("/analyses/{analysis_id}/report")
def report(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> Response:
    """One-page PDF report; a copy is saved in Storage at reports/<owner id>/<analysis id>.pdf."""
    analysis = owned_analysis(analysis_id, user)
    pdf = build_report(analysis)
    try:
        if analysis["user_id"]:  # a demo analysis has no owner folder to save in
            storage.upload(REPORTS_BUCKET, f"{analysis['user_id']}/{analysis_id}.pdf", pdf)
    except Exception as error:  # the user still gets the PDF
        log.error("Could not save report %s: %s", analysis_id, error)
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="fee-report-{analysis_id}.pdf"'})


@router.post("/analyses/{analysis_id}/calculate")
def cost_calculator(analysis_id: uuid.UUID, body: CalculateRequest, user: User = Depends(get_current_user)) -> dict:
    """Estimate extra costs for simple scenarios using only this document's extracted fees."""
    analysis = owned_analysis(analysis_id, user)
    return calculate(field_values(analysis), amount=body.amount, months_late=body.months_late,
                     cash_withdrawal=body.cash_withdrawal, early_closure=body.early_closure)
