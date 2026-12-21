"""Ask the Document: chat about one analysis (the RAG logic is in src/chat.py; here only HTTP + database).

Only the owner may ask questions or clear the chat; an admin may read it; anyone else gets 404.
"""
import json
import logging
import threading
import time
import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text

from backend.auth import User, get_current_user
from backend.routes_analyze import owned_analysis, stored_pages
from backend.schemas import ChatRequest
from backend.settings import load_settings, require_open_site
from src import config
from src.chat import answer_question, index_document
from src.db import engine, read_engine

log = logging.getLogger("backend.chat")
router = APIRouter(prefix="/api")

BUSY = "The chat is busy right now, please try later"
# ponytail: kept in this process's memory; with several servers, move it to a database table.
_asked: dict[str, list[float]] = {}   # user id -> times of their questions in the last hour
_asked_lock = threading.Lock()


def own_chat(analysis_id: uuid.UUID, user: User) -> dict:
    """The analysis if the user owns it. Others get 404; an admin, who may only read, gets 403."""
    analysis = owned_analysis(analysis_id, user)
    if analysis["user_id"] != user.id:
        raise HTTPException(403, "Admins can read this chat but not change it")
    return analysis


def check_rate_limit(user_id: str) -> None:
    """Count this question; 429 when the user already asked the maximum in the last hour.
    The saved messages survive a server restart; the in-memory list survives "clear chat". The higher one counts."""
    with read_engine.connect() as conn:
        saved = conn.execute(text(
            "select count(*) from public.chat_messages where user_id = :uid and role = 'user' "
            "and created_at > now() - interval '1 hour'"), {"uid": user_id}).scalar_one()
    now = time.time()
    with _asked_lock:
        recent = [t for t in _asked.get(user_id, []) if t > now - 3600]
        if max(saved, len(recent)) >= config.CHAT_QUESTIONS_PER_HOUR:
            raise HTTPException(429, f"You have asked {config.CHAT_QUESTIONS_PER_HOUR} questions in the last hour, "
                                     "which is the limit. Please take a short break and try again later.")
        _asked[user_id] = recent + [now]


def is_busy(error: Exception) -> bool:
    """True for an LLM quota (429), LLM server (5xx) or network error: trying later can help."""
    code = getattr(error, "status_code", None) or getattr(error, "code", None)   # Groq / Gemini errors
    return isinstance(error, httpx.TransportError) or (isinstance(code, int) and (code == 429 or code >= 500))


@router.post("/analyses/{analysis_id}/chat")
def ask(analysis_id: uuid.UUID, body: ChatRequest, user: User = Depends(require_open_site)) -> dict:
    """Ask one question about the document. The first question also prepares the document (chunks + embeddings)."""
    analysis = own_chat(analysis_id, user)
    check_rate_limit(user.id)
    document_id = analysis["document_id"]
    with read_engine.connect() as conn:
        latest = conn.execute(text(
            "select role, content from public.chat_messages where analysis_id = :id order by id desc limit :n"),
            {"id": analysis_id, "n": config.CHAT_HISTORY_MESSAGES}).mappings().all()
    earlier = [dict(m) for m in reversed(latest)]
    try:
        index_document(document_id, lambda: stored_pages(document_id)[0])
        result = answer_question(document_id, body.question, earlier, analysis["target_variant"],
                                 load_settings().active_llm)
    except HTTPException:
        raise
    except Exception as error:
        if is_busy(error):
            log.warning("Chat busy: %s: %s", type(error).__name__, str(error)[:200])
            raise HTTPException(503, BUSY) from None
        log.exception("Chat failed for analysis %s", analysis_id)
        raise HTTPException(502, "The question could not be answered, please try again.") from None
    with engine.begin() as conn:  # question and answer are saved together or not at all
        for role, content, citations in (("user", body.question, None),
                                         ("assistant", result["answer"], result["citations"])):
            conn.execute(text(
                "insert into public.chat_messages (analysis_id, user_id, role, content, citations) "
                "values (:id, :uid, :role, :content, cast(:citations as jsonb))"),
                {"id": analysis_id, "uid": user.id, "role": role, "content": content,
                 "citations": None if citations is None else json.dumps(citations, ensure_ascii=False)})
    return result


@router.get("/analyses/{analysis_id}/chat")
def chat_history(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> list[dict]:
    """The saved messages, oldest first (owner or admin)."""
    owned_analysis(analysis_id, user)
    with read_engine.connect() as conn:
        rows = conn.execute(text("select id, role, content, citations, created_at from public.chat_messages "
                                 "where analysis_id = :id order by id"), {"id": analysis_id}).mappings().all()
    return [dict(r) for r in rows]


@router.delete("/analyses/{analysis_id}/chat", status_code=204)
def clear_chat(analysis_id: uuid.UUID, user: User = Depends(get_current_user)) -> Response:
    """Delete all messages of this chat (owner only). The document's chunks stay for later questions."""
    own_chat(analysis_id, user)
    with engine.begin() as conn:
        conn.execute(text("delete from public.chat_messages where analysis_id = :id"), {"id": analysis_id})
    return Response(status_code=204)
