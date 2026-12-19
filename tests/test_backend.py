"""Backend checks (needs .env and a running Supabase project).

Run:  python -m tests.test_backend
Tests that need accounts create temporary Supabase users and always delete them (and their files) again.
The analyze test uses a real document whose Method 2 answer is already in cache/, so it makes no LLM call;
test_list_variants makes one LLM call the first time and is cached after that. The chat test asks three real
questions the first time (cached after that); its rate-limit and "busy" checks are simulated without API calls.
"""
import csv
import json
import time
import uuid
from contextlib import contextmanager
from unittest.mock import patch

import httpx
import jwt
import pymupdf
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from google.genai import errors as gemini_errors
from sqlalchemy import text

from backend import auth, routes_chat
from backend.main import app
from src import chat, config, llm_client, storage
from src.db import engine
from src.fields import FIELD_KEYS
from src.llm_prompting import list_variants
from src.normalize import quote_matches
from src.verify_ground_truth import load_pages

client = TestClient(app)
APP_TABLES = {"documents", "chunks", "analyses", "extracted_fields", "profiles",
              "chat_messages", "experiment_results", "app_settings", "admin_audit_log"}
BUCKETS = {"user-uploads": False, "demo-documents": True, "reports": False}   # bucket -> public?
ADMIN_API = f"{config.SUPABASE_URL}/auth/v1/admin/users"
SERVICE_HEADERS = {"apikey": config.SUPABASE_SERVICE_ROLE_KEY,
                   "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}"}
TEST_DOC = "R06"   # HDFC Swiggy KFS: 5 pages, 136 KB
TOO_LONG_DOC = "R01"   # SBI MITC: 60 pages

# Tokens in tests are signed with this throw-away key; the JWKS lookup is pointed at it below.
_test_key = ec.generate_private_key(ec.SECP256R1())
auth._jwks.get_signing_key_from_jwt = lambda _token: type("Key", (), {"key": _test_key.public_key()})


def bearer(user_id: str, expires_in: int = 60) -> dict:
    claims = {"sub": user_id, "aud": "authenticated", "exp": int(time.time()) + expires_in}
    return {"Authorization": f"Bearer {jwt.encode(claims, _test_key, algorithm='ES256')}"}


def sql(query: str, **params):
    with engine.begin() as conn:
        result = conn.execute(text(query), params)
        return result.first() if result.returns_rows else None


def as_role(role: str, user_id: str, query: str):
    """Run one query the way Supabase runs a request from the website (RLS applies)."""
    with engine.begin() as conn:
        conn.execute(text("select set_config('request.jwt.claims', :claims, true)"),
                     {"claims": json.dumps({"sub": user_id, "role": role})})
        conn.execute(text(f"set local role {role}"))
        return conn.execute(text(query)).scalar()


@contextmanager
def temp_user(full_name: str = "Test User"):
    """A real Supabase user for one test; deleted afterwards together with its uploaded files."""
    response = httpx.post(ADMIN_API, headers=SERVICE_HEADERS, timeout=30, json={
        "email": f"hcd-test-{uuid.uuid4().hex[:8]}@example.com", "password": uuid.uuid4().hex,
        "email_confirm": True, "user_metadata": {"full_name": full_name}})
    assert response.status_code == 200, response.text
    user_id = response.json()["id"]
    try:
        yield user_id
    finally:
        with engine.connect() as conn:  # every file in this user's folder, in any bucket
            files = conn.execute(text("select bucket_id, name from storage.objects where name like :prefix"),
                                 {"prefix": f"{user_id}/%"}).all()
        for bucket, name in files:
            storage.delete(bucket, name)
        deleted = httpx.delete(f"{ADMIN_API}/{user_id}", headers=SERVICE_HEADERS, timeout=30)
        assert deleted.status_code == 200, deleted.text


def ground_truth_row(doc_id: str) -> dict:
    rows = csv.DictReader(open(config.GROUND_TRUTH_DIR / "real_ground_truth.csv", encoding="utf-8"))
    return next(r for r in rows if r["doc_id"] == doc_id)


def upload(user_id: str, data: bytes, name: str = "doc.pdf", variant: str = ""):
    return client.post("/api/analyze", headers=bearer(user_id), data={"target_variant": variant},
                       files={"file": (name, data, "application/pdf")})


# ---------- schema, security ----------

def test_app_tables_exist() -> None:
    with engine.connect() as conn:
        found = set(conn.execute(text("select tablename from pg_tables where schemaname = 'public'")).scalars())
    assert APP_TABLES <= found, f"missing tables: {APP_TABLES - found}"


def test_buckets_exist() -> None:
    with engine.connect() as conn:
        found = dict(conn.execute(text("select id, public from storage.buckets")).all())
    for bucket, public in BUCKETS.items():
        assert found.get(bucket) is public, f"bucket {bucket}: {found.get(bucket)}"


def test_users_cannot_change_role_or_block() -> None:
    for column, allowed in {"role": False, "is_blocked": False, "full_name": True, "avatar_url": True}.items():
        can = sql("select has_column_privilege('authenticated', 'public.profiles', :c, 'UPDATE')", c=column)[0]
        assert can is allowed, f"authenticated UPDATE on profiles.{column} = {can}"


def test_function_execute_grants() -> None:
    expected = {("anon", "handle_new_user"): False, ("authenticated", "handle_new_user"): False,
                ("anon", "is_admin"): False, ("authenticated", "is_admin"): True}
    for (role, function), allowed in expected.items():
        can = sql(f"select has_function_privilege('{role}', 'public.{function}()', 'EXECUTE')")[0]
        assert can is allowed, f"{role} EXECUTE {function} = {can}"


def test_health_ok() -> None:
    body = client.get("/health").json()
    assert body["status"] == "ok", body


def test_no_or_bad_token_is_401() -> None:
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/admin/ping").status_code == 401
    assert client.post("/api/analyze", files={"file": ("a.pdf", b"%PDF-", "application/pdf")}).status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get("/api/me", headers=bearer(str(uuid.uuid4()), expires_in=-10)).status_code == 401


def test_signup_profile_and_roles() -> None:
    """Signup trigger makes a 'user' profile; admin guard and admin RLS; blocked users get 403."""
    with temp_user() as user_id:
        profile = sql("select role, is_blocked, full_name from public.profiles where id = :id", id=user_id)
        assert profile is not None, "trigger did not create a profiles row"
        assert (profile.role, profile.is_blocked, profile.full_name) == ("user", False, "Test User"), profile

        assert client.get("/api/me", headers=bearer(user_id)).json() == {"user_id": user_id, "role": "user"}
        assert client.get("/api/admin/ping", headers=bearer(user_id)).status_code == 403
        assert as_role("authenticated", user_id, "select public.is_admin()") is False

        sql("update public.profiles set role = 'admin' where id = :id", id=user_id)
        assert client.get("/api/admin/ping", headers=bearer(user_id)).status_code == 200
        assert as_role("authenticated", user_id, "select public.is_admin()") is True
        # admin read policy: the admin sees every profile, not only their own
        total = sql("select count(*) from public.profiles")[0]
        assert as_role("authenticated", user_id, "select count(*) from public.profiles") == total

        sql("update public.profiles set is_blocked = true where id = :id", id=user_id)
        assert client.get("/api/me", headers=bearer(user_id)).status_code == 403
    assert sql("select 1 from public.profiles where id = :id", id=user_id) is None, "profile not deleted"


# ---------- analyze ----------

def test_upload_rejections() -> None:
    blank = pymupdf.open()
    blank.new_page()
    too_long = (config.RAW_REAL_DIR / ground_truth_row(TOO_LONG_DOC)["file_name"]).read_bytes()
    with temp_user() as user_id:
        assert upload(user_id, b"hello, not a pdf", "notes.txt").status_code == 415
        assert upload(user_id, b"%PDF-1.4" + b"0" * (10 * 1024 * 1024)).status_code == 413
        response = upload(user_id, too_long)
        assert response.status_code == 413 and "40" in response.json()["detail"], response.text
        response = upload(user_id, blank.tobytes())
        assert response.status_code == 422 and "scanned" in response.json()["detail"], response.text
        assert sql("select count(*) from public.documents where user_id = :id", id=user_id)[0] == 0


def test_analyze_and_read_back() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    cache_files = len(list(config.CACHE_DIR.glob("*.json")))
    with temp_user() as owner, temp_user("Other User") as other:
        response = upload(owner, data, row["file_name"], row["target_variant"])
        assert response.status_code == 200, response.text
        body = response.json()
        assert len(list(config.CACHE_DIR.glob("*.json"))) == cache_files, "expected a cache hit, made an LLM call"

        assert body["status"] == "done" and body["target_variant"] == row["target_variant"], body
        assert [f["field_key"] for f in body["fields"]] == list(FIELD_KEYS)
        assert sql("select count(*) from public.extracted_fields where analysis_id = :id", id=body["id"])[0] == 12
        for field in body["fields"]:
            if field["value_raw"] == "NOT_PRESENT":
                assert field["quote"] is None and field["verified"] is False, field
        assert any(f["verified"] for f in body["fields"]), "no value passed the quote check"
        assert body["summary_text"] and isinstance(body["red_flags"], list)
        assert storage.exists("user-uploads", f"{owner}/{body['document_id']}.pdf")

        assert client.get(f"/api/analyses/{body['id']}", headers=bearer(owner)).json()["id"] == body["id"]
        assert client.get(f"/api/analyses/{body['id']}", headers=bearer(other)).status_code == 404
        assert client.get(f"/api/analyses/{uuid.uuid4()}", headers=bearer(owner)).status_code == 404
        # RLS, as the website would read directly with supabase-js
        count = "select count(*) from public.extracted_fields"
        assert as_role("authenticated", owner, count) == 12
        assert as_role("authenticated", other, count) == 0
        assert as_role("anon", str(uuid.uuid4()), "select count(*) from public.experiment_results") >= 0
        sql("update public.profiles set role = 'admin' where id = :id", id=other)
        assert client.get(f"/api/analyses/{body['id']}", headers=bearer(other)).status_code == 200
    assert not storage.exists("user-uploads", f"{owner}/{body['document_id']}.pdf"), "test file not cleaned up"
    assert sql("select 1 from public.analyses where id = :id", id=body["id"]) is None, "test rows not cleaned up"


def test_history_rerun_compare_report_calculator_delete() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    with temp_user() as owner, temp_user("Other User") as other:
        # upload without a product name: the product list is cached, the first product is the GT one
        first = upload(owner, data, row["file_name"]).json()
        assert first["variants"] and first["target_variant"] == first["variants"][0] == row["target_variant"], first
        assert client.get(f"/api/analyses/{first['id']}", headers=bearer(owner)).json()["variants"] == first["variants"]

        # re-run for the second product (the only new LLM call in this file; cached after the first run)
        url = f"/api/analyses/{first['id']}/rerun"
        assert client.post(url, headers=bearer(owner), json={"target_variant": "Not a product"}).status_code == 400
        assert client.post(url, headers=bearer(other), json={"target_variant": first["variants"][1]}).status_code == 404
        second = client.post(url, headers=bearer(owner), json={"target_variant": first["variants"][1]}).json()
        assert second["status"] == "done" and second["target_variant"] == first["variants"][1], second
        assert second["document_id"] == first["document_id"] and len(second["fields"]) == 12

        # history: newest first, pagination, search
        listing = client.get("/api/analyses", headers=bearer(owner)).json()
        assert listing["total"] == 2 and [i["id"] for i in listing["items"]] == [second["id"], first["id"]]
        assert listing["items"][0]["fees_found"] == sum(f["value_raw"] != "NOT_PRESENT" for f in second["fields"])
        page2 = client.get("/api/analyses?page=2&page_size=1", headers=bearer(owner)).json()
        assert [i["id"] for i in page2["items"]] == [first["id"]]
        assert client.get("/api/analyses?search=SWIGGY", headers=bearer(owner)).json()["total"] == 2
        assert client.get("/api/analyses?search=nomatch", headers=bearer(owner)).json()["total"] == 0
        assert client.get("/api/analyses", headers=bearer(other)).json()["total"] == 0

        # compare
        ids = {"analysis_ids": [first["id"], second["id"]]}
        result = client.post("/api/compare", headers=bearer(owner), json=ids).json()
        assert len(result["fields"]) == 12
        assert {r["cheaper"] for r in result["fields"]} <= {"first", "second", "same", "not comparable"}
        cheaper = {r["field"]: r["cheaper"] for r in result["fields"]}
        assert cheaper["interest_free_period"] == "not comparable"
        assert client.post("/api/compare", headers=bearer(other), json=ids).status_code == 404
        assert client.post("/api/compare", headers=bearer(owner),
                           json={"analysis_ids": [first["id"], str(uuid.uuid4())]}).status_code == 404

        # report
        response = client.get(f"/api/analyses/{first['id']}/report", headers=bearer(owner))
        assert response.status_code == 200 and response.headers["content-type"] == "application/pdf"
        assert pymupdf.open(stream=response.content, filetype="pdf").page_count == 1
        assert storage.exists("reports", f"{owner}/{first['id']}.pdf")
        assert client.get(f"/api/analyses/{first['id']}/report", headers=bearer(other)).status_code == 404

        # calculator (R06 ORNGE: late fee Rs. 1,300, 45% a year, cash 2.5% or Rs. 500; no penal, no foreclosure)
        scenario = {"amount": 10000, "months_late": 2, "cash_withdrawal": 10000, "early_closure": True}
        calc = client.post(f"/api/analyses/{first['id']}/calculate", headers=bearer(owner), json=scenario).json()
        lines = {line["item"]: line for line in calc["lines"]}
        assert lines["Late payment fee"]["cost"] == 2600 and "× 2 month" in lines["Late payment fee"]["formula"]
        assert lines["Interest on the unpaid amount"]["cost"] == 750
        assert lines["Cash withdrawal fee"]["cost"] == 500
        for item in ("Penal charges on the overdue amount", "Early closure (foreclosure) charge"):
            assert lines[item]["status"] == "cannot calculate" and lines[item]["cost"] is None, lines[item]
        assert all(line["formula"] for line in calc["lines"] if line["status"] == "ok")
        assert client.post(f"/api/analyses/{first['id']}/calculate", headers=bearer(other),
                           json=scenario).status_code == 404

        # delete: the second analysis first (document stays), then the first (document + files go)
        pdf = f"{owner}/{first['document_id']}.pdf"
        assert client.delete(f"/api/analyses/{first['id']}", headers=bearer(other)).status_code == 404
        assert client.delete(f"/api/analyses/{second['id']}", headers=bearer(owner)).status_code == 204
        assert storage.exists("user-uploads", pdf)
        assert client.get(f"/api/analyses/{second['id']}", headers=bearer(owner)).status_code == 404
        assert client.delete(f"/api/analyses/{first['id']}", headers=bearer(owner)).status_code == 204
        assert not storage.exists("user-uploads", pdf) and not storage.exists("reports", f"{owner}/{first['id']}.pdf")
        assert sql("select 1 from public.documents where id = :id", id=first["document_id"]) is None


# ---------- Ask the Document ----------

def test_chat() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    pages = load_pages(row["file_name"])
    tasks = []   # one entry per embedding request: chunks or a question
    real_embed = chat.embed

    def spy_embed(texts, task="RETRIEVAL_DOCUMENT", **kwargs):
        tasks.append(task)
        return real_embed(texts, task=task, **kwargs)

    with temp_user() as owner, temp_user("Other User") as other, patch.object(chat, "embed", spy_embed):
        analysis = upload(owner, data, row["file_name"], row["target_variant"]).json()
        url, doc = f"/api/analyses/{analysis['id']}/chat", analysis["document_id"]

        def ask(question: str, user_id: str = owner):
            return client.post(url, headers=bearer(user_id), json={"question": question})

        def chunk_ids() -> list:
            return sql("select array_agg(id order by id) from public.chunks where document_id = :doc", doc=doc)[0]

        # refused before any work is done
        assert client.post(url, json={"question": "Hi"}).status_code == 401
        assert ask("What is the late fee?", other).status_code == 404
        assert ask("   ").status_code == 422 and ask("x" * 501).status_code == 422
        assert chunk_ids() is None and tasks == []

        # the first question creates the chunks, the second one reuses them
        first = ask("What is the late payment fee?")
        assert first.status_code == 200, first.text
        ids = chunk_ids()
        assert ids and tasks == ["RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"], tasks
        second = ask("How much does it cost to withdraw cash with this card?")
        assert second.status_code == 200, second.text
        assert chunk_ids() == ids and tasks[2:] == ["RETRIEVAL_QUERY"], tasks
        assert "1,300" in first.json()["answer"] and "2.5" in second.json()["answer"], (first.text, second.text)
        for body in (first.json(), second.json()):
            assert body["citations"], body
            for citation in body["citations"]:
                assert quote_matches(citation["quote"], pages[citation["page"]]), citation

        # not in the document, although every LLM knows the answer
        third = ask("What is the capital city of France?").json()
        assert third == {"answer": chat.NOT_IN_DOCUMENT, "citations": []}, third

        # history: oldest first; an admin may read but not write
        messages = client.get(url, headers=bearer(owner)).json()
        assert [m["role"] for m in messages] == ["user", "assistant"] * 3
        assert messages[0]["content"] == "What is the late payment fee?"
        assert messages[1]["citations"] == first.json()["citations"]
        assert client.get(url, headers=bearer(other)).status_code == 404
        assert client.delete(url, headers=bearer(other)).status_code == 404
        sql("update public.profiles set role = 'admin' where id = :id", id=other)
        assert len(client.get(url, headers=bearer(other)).json()) == 6
        assert ask("What is the late fee?", other).status_code == 403
        assert client.delete(url, headers=bearer(other)).status_code == 403

        # Gemini daily quota used up (simulated): a quick 503, nothing saved
        def no_quota(*_args):
            raise gemini_errors.ClientError(429, {"error": {"status": "RESOURCE_EXHAUSTED", "message": "quota",
                                                            "details": [{"retryDelay": "40000s"}]}})
        vector = [[0.1] * config.GEMINI_EMBED_DIM]
        started = time.time()
        with patch.dict(llm_client.PROVIDERS, {"gemini": (no_quota, lambda: "simulated")}), \
                patch.object(chat, "embed", lambda *_a, **_k: vector):
            busy = ask("Is there a joining fee?")
        assert busy.status_code == 503 and busy.json()["detail"] == routes_chat.BUSY, busy.text
        assert time.time() - started < 15
        assert len(client.get(url, headers=bearer(owner)).json()) == 6

        # rate limit, no API calls: clearing the chat does not reset it, and neither does a server restart
        calls = len(tasks)
        routes_chat._asked[owner] = [time.time()] * config.CHAT_QUESTIONS_PER_HOUR
        assert client.delete(url, headers=bearer(owner)).status_code == 204
        assert client.get(url, headers=bearer(owner)).json() == []
        assert chunk_ids() == ids, "clearing the chat must keep the chunks"
        limited = ask("What is the late fee?")
        assert limited.status_code == 429 and "limit" in limited.json()["detail"], limited.text
        routes_chat._asked.clear()
        sql("insert into public.chat_messages (analysis_id, user_id, role, content) "
            "select cast(:id as uuid), cast(:uid as uuid), 'user', 'simulated' from generate_series(1, :n)",
            id=analysis["id"], uid=owner, n=config.CHAT_QUESTIONS_PER_HOUR)
        assert ask("What is the late fee?").status_code == 429
        assert len(tasks) == calls

        # deleting the analysis removes the chunks and the messages
        assert client.delete(f"/api/analyses/{analysis['id']}", headers=bearer(owner)).status_code == 204
        assert chunk_ids() is None
        assert sql("select count(*) from public.chat_messages where analysis_id = :id", id=analysis["id"])[0] == 0


def test_list_variants() -> None:
    variants = list_variants(load_pages(ground_truth_row(TEST_DOC)["file_name"]))
    assert variants and all(isinstance(v, str) for v in variants), variants


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
            print("PASS", name)
