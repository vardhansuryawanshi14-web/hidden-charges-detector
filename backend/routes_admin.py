"""Admin endpoints: statistics, users, all analyses, Review & Correct, demo library, research import, settings, log.

Every endpoint needs role 'admin' (router dependency). Every change writes a row to admin_audit_log in the
same transaction where possible, so a change is never saved without its log entry.
"""
import json
import logging
import uuid
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from sqlalchemy import text

from backend.auth import User, log_admin_action, require_admin
from backend.routes_analyze import DEMO_BUCKET, load_analysis, run_analysis, store_document
from backend.schemas import CorrectionRequest, SettingsRequest, UserUpdateRequest
from backend.settings import AppSettings, load_settings
from src import config, storage
from src.db import engine, read_engine
from src.fields import FIELD_BY_KEY
from src.import_experiments import import_metrics
from src.llm_client import PROVIDERS
from src.red_flags import doc_kind, red_flags, summary

log = logging.getLogger("backend.admin")
router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])

DAYS = 30
IST = "Asia/Kolkata"                  # charts and date filters use Indian days
QUOTA_ZONE = "America/Los_Angeles"    # Gemini's daily quota resets at midnight Pacific time
PageNumber = Query(1, ge=1)
PageSize = Query(20, ge=1, le=100)


def paged(conn, columns: str, source: str, order: str, params: dict, page: int, page_size: int) -> dict:
    """One page of a list plus the total. columns/source/order are fixed strings from this file."""
    total = conn.execute(text(f"select count(*) {source}"), params).scalar_one()
    items = conn.execute(text(f"select {columns} {source} order by {order} limit :limit offset :offset"),
                         {**params, "limit": page_size, "offset": (page - 1) * page_size}).mappings().all()
    return {"items": [dict(i) for i in items], "page": page, "page_size": page_size, "total": total}


# ---------- statistics ----------

def per_day(conn, source: str) -> list[dict]:
    """Rows per Indian day for the last 30 days, days without rows included as 0."""
    rows = conn.execute(text(
        f"select day::date as day, (select count(*) from {source} and (created_at at time zone '{IST}')::date = day) "
        f"as count from generate_series((now() at time zone '{IST}')::date - {DAYS - 1}, "
        f"(now() at time zone '{IST}')::date, interval '1 day') as day order by day")).mappings().all()
    return [dict(r) for r in rows]


def usage_today(conn) -> dict:
    """Estimated API use since the last quota reset, counted from our own tables (no API call).
    LLM: one call per analysis, one more when the product list was made, one per chat answer.
    Embeddings: one per chat question, plus the chunks of documents whose first chat question was today."""
    def today(column: str) -> str:
        return (f"({column} at time zone '{QUOTA_ZONE}')::date = (now() at time zone '{QUOTA_ZONE}')::date")

    active = load_settings().active_llm
    llm_calls = conn.execute(text(
        f"select (select count(*) + count(*) filter (where variants is not null and not exists (select 1 from "
        f"public.analyses older where older.document_id = a.document_id and older.created_at < a.created_at)) "
        f"from public.analyses a where {today('a.created_at')} and a.model = :model) + "
        f"(select count(*) from public.chat_messages where role = 'assistant' and {today('created_at')})"),
        {"model": PROVIDERS[active][1]()}).scalar_one()
    embeddings = conn.execute(text(
        f"select (select count(*) from public.chat_messages where role = 'user' and {today('created_at')}) + "
        f"(select count(*) from public.chunks where document_id in (select a.document_id from public.chat_messages m "
        f"join public.analyses a on a.id = m.analysis_id group by a.document_id having {today('min(m.created_at)')}))"
    )).scalar_one()
    llm_limit = config.GEMINI_LLM_DAILY_LIMIT if active == "gemini" else None
    unknown = " A limit of null means it is not known: look it up in Google AI Studio."
    return {
        "active_llm": active,
        "llm_calls": llm_calls,
        "llm_daily_limit": llm_limit,
        "embeddings": embeddings,
        "embedding_daily_limit": config.GEMINI_EMBED_DAILY_LIMIT,
        "note": "Estimate from saved rows since midnight Pacific time (Gemini's reset). Retries, failed questions, "
                "deleted rows and research runs are not counted; answers reused from the cache are counted."
                + (unknown if llm_limit is None else ""),
    }


@router.get("/stats")
def stats() -> dict:
    """Numbers for the admin dashboard."""
    with read_engine.connect() as conn:
        totals = conn.execute(text(
            "select (select count(*) from public.profiles) as total_users, count(*) as total_analyses, "
            "count(*) filter (where status = 'failed') as failed_analyses from public.analyses")).mappings().one()
        flags = conn.execute(text(
            "select flag ->> 'field' as field, count(*) as count from public.analyses, "
            "jsonb_array_elements(red_flags) as flag group by 1 order by 2 desc, 1")).all()
        return {
            **totals,
            "analyses_per_day": per_day(conn, "public.analyses where true"),
            "chat_questions_per_day": per_day(conn, "public.chat_messages where role = 'user'"),
            "top_red_flags": [{"field": key, "label": FIELD_BY_KEY[key].label, "count": n} for key, n in flags],
            "usage_today": usage_today(conn),
        }


# ---------- users ----------

@router.get("/users")
def list_users(search: str = Query("", max_length=100), page: int = PageNumber, page_size: int = PageSize) -> dict:
    """All users, newest first; optional search in email or name."""
    with read_engine.connect() as conn:
        return paged(conn,
                     "p.id, u.email, p.full_name, p.role, p.is_blocked, p.created_at, "
                     "(select count(*) from public.analyses a where a.user_id = p.id) as analyses",
                     "from public.profiles p join auth.users u on u.id = p.id "
                     "where strpos(lower(u.email), lower(:search)) > 0 "
                     "or strpos(lower(coalesce(p.full_name, '')), lower(:search)) > 0",
                     "p.created_at desc, p.id", {"search": search.strip()}, page, page_size)


@router.patch("/users/{user_id}")
def update_user(user_id: uuid.UUID, body: UserUpdateRequest, admin: User = Depends(require_admin)) -> dict:
    """Change a user's role and/or block them. An admin cannot demote or block themselves, and at least one
    unblocked admin must always remain."""
    with engine.begin() as conn:
        # Locking all admin rows makes two admins who demote each other at the same moment take turns.
        admins = conn.execute(text("select id, is_blocked from public.profiles where role = 'admin' "
                                   "order by id for update")).all()
        old = conn.execute(text("select role, is_blocked from public.profiles where id = :id for update"),
                           {"id": user_id}).mappings().first()
        if old is None:
            raise HTTPException(404, "User not found")
        new = {"role": body.role or old["role"],
               "is_blocked": old["is_blocked"] if body.is_blocked is None else body.is_blocked}
        stays_admin = new["role"] == "admin" and not new["is_blocked"]
        if str(user_id) == admin.id and not stays_admin:
            raise HTTPException(400, "You cannot demote or block yourself")
        if not stays_admin and not any(a.id != user_id and not a.is_blocked for a in admins):
            raise HTTPException(409, "At least one active admin must remain")
        conn.execute(text("update public.profiles set role = :role, is_blocked = :is_blocked where id = :id"),
                     {"id": user_id, **new})
        log_admin_action(conn, admin, "user.update", "user", user_id, {"old": dict(old), "new": new})
    return {"id": user_id, **new}


# ---------- analyses, Review & Correct ----------

@router.get("/analyses")
def list_all_analyses(status: str | None = Query(None, pattern="^(processing|done|failed)$"),
                      has_unverified: bool | None = None, user_id: uuid.UUID | None = None,
                      date_from: date | None = None, date_to: date | None = None,
                      page: int = PageNumber, page_size: int = PageSize) -> dict:
    """Everyone's analyses (demo ones too), newest first. Dates are Indian days, both included.
    has_unverified: a value without a matching quote that no admin has corrected yet."""
    unverified = ("(select count(*) from public.extracted_fields f where f.analysis_id = a.id and not f.verified "
                  "and f.value_raw <> 'NOT_PRESENT' and f.corrected_value is null)")
    day = f"(a.created_at at time zone '{IST}')::date"
    wanted = {"a.status = :status": status, "a.user_id = :user_id": user_id,
              f"{day} >= :date_from": date_from, f"{day} <= :date_to": date_to}
    where = ["true"] + [condition for condition, value in wanted.items() if value is not None]
    if has_unverified is not None:
        where.append(f"{unverified} {'>' if has_unverified else '='} 0")
    params = {"status": status, "user_id": user_id, "date_from": date_from, "date_to": date_to}
    with read_engine.connect() as conn:
        return paged(conn,
                     "a.id, a.user_id, u.email, d.file_name, d.bank, d.doc_type, d.source, a.target_variant, a.model, "
                     f"a.status, a.error, a.created_at, {unverified} as unverified_fields",
                     "from public.analyses a join public.documents d on d.id = a.document_id "
                     f"left join auth.users u on u.id = a.user_id where {' and '.join(where)}",
                     "a.created_at desc, a.id",
                     {k: v for k, v in params.items() if v is not None}, page, page_size)


@router.patch("/fields/{field_id}")
def correct_field(field_id: int, body: CorrectionRequest, admin: User = Depends(require_admin)) -> dict:
    """Review & Correct: save the right value next to the AI's value (value_raw is never changed), and rebuild
    the red flags and summary so they match. Use NOT_PRESENT when the document does not state the fee."""
    with engine.begin() as conn:
        field = conn.execute(text(
            "select f.analysis_id, f.field_key, f.value_raw, f.corrected_value, d.doc_type "
            "from public.extracted_fields f join public.analyses a on a.id = f.analysis_id "
            "join public.documents d on d.id = a.document_id where f.id = :id for update of a"),
            {"id": field_id}).first()
        if field is None:
            raise HTTPException(404, "Field not found")
        conn.execute(text("update public.extracted_fields set corrected_value = :value, corrected_by = :admin, "
                          "corrected_at = now() where id = :id"),
                     {"id": field_id, "value": body.corrected_value, "admin": admin.id})
        rows = conn.execute(text("select field_key, coalesce(corrected_value, value_raw) as value, verified "
                                 "from public.extracted_fields where analysis_id = :id"),
                            {"id": field.analysis_id}).all()
        values, kind = {r.field_key: r.value for r in rows}, doc_kind(field.doc_type or "")
        flags = red_flags(values, kind)
        conn.execute(text("update public.analyses set red_flags = cast(:flags as jsonb), summary_text = :summary "
                          "where id = :id"),
                     {"id": field.analysis_id, "flags": json.dumps(flags, ensure_ascii=False),
                      "summary": summary(values, {r.field_key: r.verified for r in rows}, flags, kind)})
        log_admin_action(conn, admin, "field.correct", "extracted_field", field_id, {
            "analysis_id": field.analysis_id, "field_key": field.field_key, "value_raw": field.value_raw,
            "old_correction": field.corrected_value, "new_correction": body.corrected_value})
    return load_analysis(field.analysis_id)


# ---------- demo library ----------

@router.get("/demo-documents")
def list_demo_documents() -> list[dict]:
    """Every demo document with its number of finished analyses."""
    with read_engine.connect() as conn:
        rows = conn.execute(text(
            "select d.id, d.file_name, d.bank, d.doc_type, d.page_count, d.is_public, d.created_at, "
            "(select count(*) from public.analyses a where a.document_id = d.id and a.status = 'done') as analyses "
            "from public.documents d where d.source = 'demo' order by d.created_at desc")).mappings().all()
    return [dict(r) for r in rows]


def remove_demo(conn, document_id: uuid.UUID) -> str | None:
    """Delete a demo document row (its analyses go with it); return its file name, or None if there is none."""
    return conn.execute(text("delete from public.documents where id = :id and source = 'demo' returning file_name"),
                        {"id": document_id}).scalar()


def delete_demo_file(document_id: uuid.UUID) -> None:
    try:
        storage.delete(DEMO_BUCKET, f"{document_id}.pdf")
    except Exception as error:  # only an orphan file is left
        log.error("Could not delete demo file %s: %s", document_id, error)


@router.post("/demo-documents")
def add_demo_document(file: UploadFile = File(...), bank: str = Form("", max_length=100),
                      target_variant: str = Form("", max_length=200), admin: User = Depends(require_admin)) -> dict:
    """Upload a demo PDF and analyse it once, so guests later see the stored result."""
    document_id, pages, kind = store_document(file, owner_id=None, source="demo", bank=bank.strip() or None)
    try:
        analysis_id = run_analysis(document_id, None, pages, kind, target_variant.strip())
    except HTTPException:  # a demo without a result is useless: remove it again
        with engine.begin() as conn:
            remove_demo(conn, document_id)
        delete_demo_file(document_id)
        raise
    with engine.begin() as conn:
        log_admin_action(conn, admin, "demo.add", "document", document_id,
                         {"file_name": file.filename, "bank": bank.strip() or None, "analysis_id": analysis_id})
    return load_analysis(analysis_id)


@router.delete("/demo-documents/{document_id}", status_code=204)
def delete_demo_document(document_id: uuid.UUID, admin: User = Depends(require_admin)) -> Response:
    """Remove a demo document, its analyses and its PDF. Users' own documents cannot be deleted here."""
    with engine.begin() as conn:
        file_name = remove_demo(conn, document_id)
        if file_name is None:
            raise HTTPException(404, "Demo document not found")
        log_admin_action(conn, admin, "demo.delete", "document", document_id, {"file_name": file_name})
    delete_demo_file(document_id)
    return Response(status_code=204)


# ---------- research results, settings, audit log ----------

@router.post("/experiments/import")
def import_experiments(admin: User = Depends(require_admin)) -> dict:
    """Load results/metrics/*.csv into experiment_results (same run_id = replaced; numbers are never edited)."""
    with engine.begin() as conn:
        result = import_metrics(conn)
        log_admin_action(conn, admin, "experiments.import", "experiment_results", None, result)
    return result


@router.get("/settings")
def get_settings() -> AppSettings:
    return load_settings()


@router.patch("/settings")
def update_settings(body: SettingsRequest, admin: User = Depends(require_admin)) -> AppSettings:
    """Change one or more settings; they apply from the next request."""
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(400, "Nothing to change")
    if changes.get("active_llm") == "groq" and not (config.GROQ_API_KEY and config.GROQ_MODEL):
        raise HTTPException(400, "Groq is not configured on the server")
    old = load_settings().model_dump()
    with engine.begin() as conn:
        for key, value in changes.items():
            conn.execute(text(
                "insert into public.app_settings (key, value, updated_by) values (:key, cast(:value as jsonb), :admin) "
                "on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, "
                "updated_at = now()"), {"key": key, "value": json.dumps(value), "admin": admin.id})
        log_admin_action(conn, admin, "settings.update", "app_settings", None,
                         {"old": {key: old[key] for key in changes}, "new": changes})
    return load_settings()


@router.get("/audit-log")
def audit_log(page: int = PageNumber, page_size: int = PageSize) -> dict:
    """What admins changed, newest first."""
    with read_engine.connect() as conn:
        return paged(conn, "l.id, l.admin_id, u.email as admin_email, l.action, l.target_type, l.target_id, "
                           "l.details, l.created_at",
                     "from public.admin_audit_log l left join auth.users u on u.id = l.admin_id",
                     "l.id desc", {}, page, page_size)
