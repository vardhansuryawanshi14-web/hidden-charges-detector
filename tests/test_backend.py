"""Backend checks (needs .env and a running Supabase project).

Run:  python -m tests.test_backend
Tests that need accounts create temporary Supabase users and always delete them (and their files) again.
The analyze test uses a real document whose Method 2 answer is already in cache/, so it makes no LLM call;
test_list_variants makes one LLM call the first time and is cached after that. The chat test asks three real
questions the first time (cached after that); its rate-limit and "busy" checks are simulated without API calls.
"""
import csv
import json
import shutil
import tempfile
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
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
from src import chat, config, import_experiments, llm_client, storage
from src.db import engine
from src.fields import FIELD_KEYS
from src.llm_prompting import list_variants
from src.normalize import quote_matches
from src.verify_ground_truth import load_pages

client = TestClient(app)
APP_TABLES = {"documents", "chunks", "analyses", "extracted_fields", "profiles",
              "chat_messages", "experiment_results", "app_settings", "admin_audit_log"}
BUCKETS = {"user-uploads": False, "demo-documents": True, "reports": False, "avatars": True}   # bucket -> public?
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
        sql("delete from public.admin_audit_log where admin_id = :id", id=user_id)
        with engine.connect() as conn:  # every file in this user's folder, in any bucket
            files = conn.execute(text("select bucket_id, name from storage.objects where name like :prefix"),
                                 {"prefix": f"{user_id}/%"}).all()
        for bucket, name in files:
            storage.delete(bucket, name)
        deleted = httpx.delete(f"{ADMIN_API}/{user_id}", headers=SERVICE_HEADERS, timeout=30)
        assert deleted.status_code in (200, 404), deleted.text   # 404: the test deleted the account itself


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
    tasks, searched = [], []   # one entry per embedding request (chunks or a question); the texts searched for
    real_embed = chat.embed

    def spy_embed(texts, task="RETRIEVAL_DOCUMENT", **kwargs):
        tasks.append(task)
        if task == "RETRIEVAL_QUERY":
            searched.extend(texts)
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
        # follow-ups: the search uses the previous question + the new one
        assert searched == ["What is the late payment fee?", "What is the late payment fee?\n"
                            "How much does it cost to withdraw cash with this card?"], searched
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


def test_general_chat() -> None:
    """POST /api/chat/general: login needed, prompt keeps the rules and the history, busy -> 503, and it shares the
    hourly limit with the document chat. The LLM is replaced by a stub, so no API calls and no cache files."""
    url = "/api/chat/general"
    assert client.post(url, json={"question": "What is APR?"}).status_code == 401
    with temp_user() as user:
        assert client.post(url, headers=bearer(user), json={"question": "   "}).status_code == 422
        prompts = []

        def stub(prompt, **_kwargs):
            prompts.append(prompt)
            return "  APR is the yearly cost of the loan.  "
        history = [{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello"}]
        with patch.object(routes_chat, "generate", stub):
            ok = client.post(url, headers=bearer(user), json={"question": "What is APR?", "history": history})
        assert ok.status_code == 200, ok.text
        assert ok.json() == {"answer": "APR is the yearly cost of the loan.", "citations": []}
        assert "What is APR?" in prompts[0] and '"Hello"' in prompts[0]
        assert "Never state the fee, rate or amount of any real bank" in prompts[0]
        assert "No financial advice" in prompts[0]

        def no_quota(*_args, **_kwargs):
            raise gemini_errors.ClientError(429, {"error": {"status": "RESOURCE_EXHAUSTED", "message": "quota"}})
        with patch.object(routes_chat, "generate", no_quota):
            busy = client.post(url, headers=bearer(user), json={"question": "What is a penal charge?"})
        assert busy.status_code == 503 and busy.json()["detail"] == routes_chat.BUSY, busy.text
        with patch.object(routes_chat, "generate", lambda *_a, **_k: "   "):
            assert client.post(url, headers=bearer(user), json={"question": "Hi"}).status_code == 502

        # one shared limit: earlier questions (document or general) count, then the next one is refused
        routes_chat._asked[user] = [time.time()] * (config.CHAT_QUESTIONS_PER_HOUR - 1)
        with patch.object(routes_chat, "generate", stub):
            assert client.post(url, headers=bearer(user), json={"question": "What is APR?"}).status_code == 200
            limited = client.post(url, headers=bearer(user), json={"question": "What is APR?"})
        assert limited.status_code == 429 and "limit" in limited.json()["detail"], limited.text
        routes_chat._asked.pop(user, None)


# ---------- admin, demo library, research results ----------

def make_admin(user_id: str) -> None:
    sql("update public.profiles set role = 'admin' where id = :id", id=user_id)


def last_log(admin_id: str):
    return sql("select action, target_id, details from public.admin_audit_log where admin_id = :id "
               "order by id desc limit 1", id=admin_id)


@contextmanager
def settings_restored():
    """Put app_settings back exactly as it was, whatever the test changes."""
    with engine.connect() as conn:
        before = conn.execute(text("select key, value, updated_by, updated_at from public.app_settings")).all()
    try:
        yield
    finally:
        with engine.begin() as conn:
            conn.execute(text("delete from public.app_settings"))
            for key, value, by, at in before:
                conn.execute(text("insert into public.app_settings values (:k, cast(:v as jsonb), :by, :at)"),
                             {"k": key, "v": json.dumps(value), "by": by, "at": at})


def test_admin_endpoints_refuse_others() -> None:
    some_id = uuid.uuid4()
    calls = [("GET", "stats"), ("GET", "users"), ("PATCH", f"users/{some_id}"), ("GET", "analyses"),
             ("PATCH", "fields/1"), ("GET", "demo-documents"), ("POST", "demo-documents"),
             ("DELETE", f"demo-documents/{some_id}"), ("POST", "experiments/import"), ("GET", "settings"),
             ("PATCH", "settings"), ("GET", "audit-log")]
    with temp_user() as user_id:
        for method, path in calls:
            assert client.request(method, f"/api/admin/{path}").status_code == 401, path
            assert client.request(method, f"/api/admin/{path}", headers=bearer(user_id)).status_code == 403, path


def test_admin_users() -> None:
    with temp_user("Asha Admin") as admin, temp_user("Uma User") as user_id:
        make_admin(admin)

        def change(target: str, **body):
            return client.patch(f"/api/admin/users/{target}", headers=bearer(admin), json=body)

        found = client.get("/api/admin/users?search=uma%20user", headers=bearer(admin)).json()
        mine = next(i for i in found["items"] if i["id"] == user_id)
        assert mine["role"] == "user" and mine["analyses"] == 0 and "@" in mine["email"] and not mine["is_blocked"]
        assert client.get("/api/admin/users?search=%25nomatch", headers=bearer(admin)).json()["total"] == 0

        assert change(user_id, is_blocked=True).json() == {"id": user_id, "role": "user", "is_blocked": True}
        assert client.get("/api/me", headers=bearer(user_id)).status_code == 403
        entry = last_log(admin)
        assert (entry.action, entry.target_id) == ("user.update", user_id)
        assert entry.details["old"]["is_blocked"] is False and entry.details["new"]["is_blocked"] is True
        assert change(user_id, is_blocked=False, role="admin").status_code == 200
        assert change(user_id, role="user").status_code == 200   # two admins: one may be demoted

        assert change(admin, role="user").status_code == 400 and change(admin, is_blocked=True).status_code == 400
        assert change(user_id).status_code == 422 and change(user_id, role="boss").status_code == 422
        assert change(str(uuid.uuid4()), role="user").status_code == 404
        assert sql("select count(*) from public.admin_audit_log where admin_id = :id", id=admin)[0] == 3

        # the last active admin, seen from another (pretend) admin; skipped if the project has real admins
        if sql("select count(*) from public.profiles where role = 'admin' and not is_blocked")[0] == 1:
            pretend = auth.User(id=str(uuid.uuid4()), role="admin", full_name=None)
            app.dependency_overrides[auth.require_admin] = lambda: pretend
            try:
                assert change(admin, role="user").status_code == 409
                assert change(admin, is_blocked=True).status_code == 409
            finally:
                app.dependency_overrides.clear()
        assert client.get("/api/me", headers=bearer(admin)).json()["role"] == "admin"


def test_admin_analyses_correction_stats() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    with temp_user() as admin, temp_user() as owner:
        make_admin(admin)
        analysis = upload(owner, data, row["file_name"], row["target_variant"]).json()

        def listed(query: str = "") -> dict:
            return client.get(f"/api/admin/analyses?user_id={owner}{query}", headers=bearer(admin)).json()

        # every value of this document passes the quote check now, so mark one unverified for the filters
        sql("update public.extracted_fields set verified = false where analysis_id = :id and field_key = 'annual_fee'",
            id=analysis["id"])
        assert listed()["total"] == 1 and listed()["items"][0]["unverified_fields"] == 1
        assert listed("&has_unverified=true")["total"] == 1 and listed("&has_unverified=false")["total"] == 0
        assert listed("&status=failed")["total"] == 0 and listed("&status=done")["total"] == 1
        assert listed("&date_from=2000-01-01&date_to=2000-01-02")["total"] == 0
        assert listed("&date_from=2000-01-01")["total"] == 1

        # Review & Correct: original kept, shown value + flags + summary updated, logged
        late = next(f for f in analysis["fields"] if f["field_key"] == "late_payment_fee")
        assert late["value"] == late["value_raw"] and late["corrected_by_admin"] is False
        url = f"/api/admin/fields/{late['id']}"
        assert client.patch(url, headers=bearer(admin), json={"corrected_value": "  "}).status_code == 422
        assert client.patch(url, headers=bearer(admin), json={"corrected_value": "Rs. 5,000"}).status_code == 200
        seen = client.get(f"/api/analyses/{analysis['id']}", headers=bearer(owner)).json()
        field = next(f for f in seen["fields"] if f["field_key"] == "late_payment_fee")
        assert (field["value"], field["value_raw"]) == ("Rs. 5,000", late["value_raw"]), field
        assert field["corrected_by_admin"] is True and field["corrected_at"]
        assert "late_payment_fee" in [f["field"] for f in seen["red_flags"]] and "Rs. 5,000" in seen["summary_text"]
        stored = sql("select value_raw, corrected_by from public.extracted_fields where id = :id", id=late["id"])
        assert (stored.value_raw, str(stored.corrected_by)) == (late["value_raw"], admin)
        entry = last_log(admin)
        assert entry.action == "field.correct" and entry.details["value_raw"] == late["value_raw"]
        assert entry.details["new_correction"] == "Rs. 5,000"
        assert client.get(f"/api/analyses/{analysis['id']}/report", headers=bearer(owner)).status_code == 200

        stats = client.get("/api/admin/stats", headers=bearer(admin)).json()
        assert stats["total_users"] >= 2 and stats["total_analyses"] >= 1 and stats["failed_analyses"] >= 0
        assert len(stats["analyses_per_day"]) == len(stats["chat_questions_per_day"]) == 30
        assert stats["analyses_per_day"][-1]["count"] >= 1
        assert "late_payment_fee" in [f["field"] for f in stats["top_red_flags"]]
        assert stats["usage_today"]["llm_calls"] >= 1 and stats["usage_today"]["embedding_daily_limit"] == 1000
        for limit in (None, 500):  # the "limit is not known" hint shows only while the limit is unknown
            with patch.object(config, "GEMINI_LLM_DAILY_LIMIT", limit):
                usage = client.get("/api/admin/stats", headers=bearer(admin)).json()["usage_today"]
            assert usage["llm_daily_limit"] == limit and ("limit of null" in usage["note"]) == (limit is None)

        # an admin deleting someone else's analysis is logged too
        assert client.delete(f"/api/analyses/{analysis['id']}", headers=bearer(admin)).status_code == 204
        assert last_log(admin).action == "analysis.delete"
        log = client.get("/api/admin/audit-log?page_size=2", headers=bearer(admin)).json()
        assert [i["action"] for i in log["items"]] == ["analysis.delete", "field.correct"] and log["total"] >= 2


def test_demo_library() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    file = {"file": (row["file_name"], data, "application/pdf")}
    with temp_user() as admin, temp_user() as owner:
        make_admin(admin)
        form = {"bank": "HDFC Bank", "target_variant": row["target_variant"]}
        demo = client.post("/api/admin/demo-documents", headers=bearer(admin), data=form, files=file)
        assert demo.status_code == 200, demo.text
        doc = demo.json()["document_id"]
        try:
            assert last_log(admin).action == "demo.add"
            stored = sql("select source, is_public, user_id, bank from public.documents where id = :id", id=doc)
            assert tuple(stored) == ("demo", True, None, "HDFC Bank"), stored
            # guests: list, result and PDF without login; nothing else
            shown = next(d for d in client.get("/api/demo-documents").json() if d["id"] == doc)
            assert httpx.get(shown["pdf_url"], timeout=30).content[:5] == b"%PDF-"
            with patch.object(llm_client, "generate", side_effect=AssertionError("LLM called")):
                result = client.get(f"/api/demo/{doc}").json()
            assert len(result["fields"]) == 12 and result["id"] == demo.json()["id"]
            assert client.post(f"/api/analyses/{result['id']}/chat", json={"question": "Hi"}).status_code == 401
            # a private document is not readable through the demo address, nor deletable as a demo
            private = upload(owner, data, row["file_name"], row["target_variant"]).json()["document_id"]
            assert client.get(f"/api/demo/{private}").status_code == 404
            assert client.delete(f"/api/admin/demo-documents/{private}", headers=bearer(admin)).status_code == 404
            assert doc in [d["id"] for d in client.get("/api/admin/demo-documents", headers=bearer(admin)).json()]
            # a demo whose analysis fails leaves nothing behind
            count = "select (select count(*) from public.documents), (select count(*) from storage.objects)"
            before = tuple(sql(count))
            with patch("backend.routes_analyze.extract", side_effect=RuntimeError("simulated")):
                failed = client.post("/api/admin/demo-documents", headers=bearer(admin), data=form, files=file)
            assert failed.status_code == 502 and tuple(sql(count)) == before
        finally:
            removed = client.delete(f"/api/admin/demo-documents/{doc}", headers=bearer(admin))
        assert removed.status_code == 204 and last_log(admin).action == "demo.delete"
        assert client.get(f"/api/demo/{doc}").status_code == 404
        assert not storage.exists("demo-documents", f"{doc}.pdf")


def test_experiments_import() -> None:
    """Imports a copy of one real metrics file under a test name, so the real rows are never touched."""
    run_id = "hcd_test_run"
    info = {"experiment": "test", "method": "regex", "dataset": "real", "model": None,
            "embedding_model": None, "chunk_size": None}
    source = config.RESULTS_DIR / "metrics" / "regex_real.csv"
    total = next(r for r in csv.DictReader(open(source, encoding="utf-8")) if r["scope"] == "ALL")
    with temp_user() as admin, tempfile.TemporaryDirectory() as folder:
        make_admin(admin)
        for name in (run_id, "unknown_file"):
            shutil.copy(source, Path(folder) / f"{name}.csv")
        try:
            with patch.object(import_experiments, "METRICS_DIR", Path(folder)), \
                    patch.object(import_experiments, "describe", lambda r: info if r == run_id else None):
                for _ in range(2):   # the second import replaces the first
                    result = client.post("/api/admin/experiments/import", headers=bearer(admin)).json()
                    assert result == {"imported": [run_id], "skipped": ["unknown_file"]}, result
            rows = [r for r in client.get("/api/experiments").json() if r["run_id"] == run_id]
            assert len(rows) == 1
            for metric in ("accuracy", "precision", "recall", "f1", "hallucination_rate", "avg_latency_s"):
                assert rows[0][metric] == float(total[metric]), metric
            assert set(rows[0]["config"]["by_field"]) == set(FIELD_KEYS)
            assert last_log(admin).action == "experiments.import"
        finally:
            sql("delete from public.experiment_results where run_id = :id", id=run_id)
    described = [import_experiments.describe(p.stem) for p in import_experiments.METRICS_DIR.glob("*.csv")]
    assert described and all(described), "a real metrics file has an unknown name"


def test_settings_and_maintenance() -> None:
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    with temp_user() as admin, temp_user() as user_id, settings_restored():
        make_admin(admin)

        def change(**body):
            return client.patch("/api/admin/settings", headers=bearer(admin), json=body)

        for bad in ({"max_upload_mb": 11}, {"max_pages": 0}, {"active_llm": "other"}, {"maintenance": True}):
            assert change(**bad).status_code == 422, bad
        assert change().status_code == 400

        analysis = upload(user_id, data, row["file_name"], row["target_variant"]).json()
        assert change(max_pages=2).json()["max_pages"] == 2   # R06 has 5 pages
        refused = upload(user_id, data)
        assert refused.status_code == 413 and "limit is 2" in refused.json()["detail"], refused.text
        entry = last_log(admin)
        assert entry.action == "settings.update" and entry.details["new"] == {"max_pages": 2}
        assert change(max_pages=40, maintenance_mode=True).json()["maintenance_mode"] is True

        chat_url = f"/api/analyses/{analysis['id']}/chat"
        for response in (upload(user_id, data), client.post(chat_url, headers=bearer(user_id), json={"question": "Hi"})):
            assert response.status_code == 503 and "maintenance" in response.json()["detail"], response.text
        assert client.get(f"/api/analyses/{analysis['id']}", headers=bearer(user_id)).status_code == 200
        assert upload(admin, data, row["file_name"], row["target_variant"]).status_code == 200
        assert change(maintenance_mode=False).status_code == 200


def test_delete_account() -> None:
    """DELETE /api/me removes files (upload, report, avatar), analyses, chats, chunks and the login, writes an
    audit row, and refuses the last admin."""
    row = ground_truth_row(TEST_DOC)
    data = (config.RAW_REAL_DIR / row["file_name"]).read_bytes()
    assert client.delete("/api/me").status_code == 401
    with temp_user("Dee Delete") as user_id, temp_user("Ada Admin") as admin:
        analysis = upload(user_id, data, row["file_name"], row["target_variant"]).json()
        document = sql("select document_id from public.analyses where id = :id", id=analysis["id"])[0]
        assert client.get(f"/api/analyses/{analysis['id']}/report", headers=bearer(user_id)).status_code == 200
        storage.upload("avatars", f"{user_id}/avatar-test.png", b"\x89PNG\r\n\x1a\n", "image/png")
        sql("insert into public.chat_messages (analysis_id, user_id, role, content) "
            "values (:a, :u, 'user', 'test')", a=analysis["id"], u=user_id)
        sql("insert into public.chunks (document_id, chunk_index, page, text, embedding) "
            "values (:d, 0, 1, 'test', cast(:e as vector))", d=document, e=str([0.0] * 768))

        def files(owner: str) -> set:
            with engine.connect() as conn:
                return set(conn.execute(text("select bucket_id from storage.objects where name like :p"),
                                        {"p": f"{owner}/%"}).scalars())

        assert files(user_id) == {"user-uploads", "reports", "avatars"}

        make_admin(admin)   # the last admin is refused (other admins pretended away) and nothing is deleted
        with patch("backend.routes_account.other_active_admins", return_value=0):
            refused = client.delete("/api/me", headers=bearer(admin))
        assert refused.status_code == 409 and "last admin" in refused.json()["detail"], refused.text
        assert sql("select count(*) from public.profiles where id = :id", id=admin)[0] == 1

        assert client.delete("/api/me", headers=bearer(user_id)).status_code == 204
        assert files(user_id) == set()
        for table, column, value in (("documents", "user_id", user_id), ("analyses", "user_id", user_id),
                                     ("chat_messages", "user_id", user_id), ("chunks", "document_id", document),
                                     ("profiles", "id", user_id)):
            assert sql(f"select count(*) from public.{table} where {column} = :v", v=value)[0] == 0, table
        assert httpx.get(f"{ADMIN_API}/{user_id}", headers=SERVICE_HEADERS, timeout=30).status_code == 404
        entry = sql("select admin_id, details from public.admin_audit_log "
                    "where action = 'account.delete' and target_id = :id", id=user_id)
        assert entry.admin_id is None and entry.details["files"] == 3 and entry.details["analyses"] == 1, entry
        assert client.delete("/api/me", headers=bearer(user_id)).status_code == 403   # profile gone
        sql("delete from public.admin_audit_log where action = 'account.delete' and target_id = :id", id=user_id)


def two_column_pdf() -> bytes:
    """A 1-page PDF with two text columns whose lines sit at the same heights (like a bank MITC)."""
    left = ("A transaction fee of 2.5% or Rs. 500 whichever is higher would be levied on the amount "
            "withdrawn and would be billed to the cardmember in the next statement.")
    right = ("Payment Return Charges: 2% of Payment amount subject to a minimum of Rs. 450 for every "
             "cheque or auto debit that is returned unpaid by the bank.")
    with pymupdf.open() as pdf:
        page = pdf.new_page(width=595, height=842)
        page.insert_textbox(pymupdf.Rect(40, 60, 285, 400), left, fontsize=10)
        page.insert_textbox(pymupdf.Rect(310, 60, 555, 400), right, fontsize=10)
        return pdf.tobytes()


def test_two_column_quote_check() -> None:
    from backend.routes_analyze import page_texts, quote_found, read_pdf
    pages = page_texts(read_pdf(two_column_pdf()))
    full = " ".join(pages.values())
    left = "would be levied on the amount withdrawn and would be billed to the cardmember in the next statement"
    right = "subject to a minimum of Rs. 450 for every cheque or auto debit that is returned unpaid"
    assert not quote_matches(left, full) and not quote_matches(right, full), "columns were not interleaved"
    assert quote_found(left, 1, full, pages.columns) and quote_found(right, 1, full, pages.columns)
    assert not quote_found(left, 2, full, pages.columns), "only the cited page may be read by columns"
    assert not quote_found(left, None, full, pages.columns)
    assert not quote_found("levied on the amount for every cheque", 1, full, pages.columns)  # mixed columns
    assert not quote_found(left.replace("withdrawn", "withdrawal"), 1, full, pages.columns)       # still exact


def test_excluded_card() -> None:
    from backend.routes_analyze import excluded_for
    from src.costs import calculate
    from src.red_flags import NOT_APPLICABLE, red_flags, summary
    quote = "A transaction fee of 2.5% (Excluding Infinia, Infinia Metal Edition) or ₹500 whichever is higher"
    for card in ("Infinia (Metal Edition)", "Infinia Metal Edition", "INFINIA", "HDFC Bank Infinia Credit Card"):
        assert excluded_for(quote, card), card
    for card in ("Regalia", "Diners Black Metal Edition", "Infinia Plus", "", None):
        assert not excluded_for(quote, card), card
    assert not excluded_for("2.5% (minimum Rs. 500)", "Infinia") and not excluded_for(None, "Infinia")
    assert excluded_for("Rs. 500 (except for Millennia and Regalia)", "Regalia")
    fields = {"cash_advance_fee": NOT_APPLICABLE, "annual_fee": "Rs. 500"}
    assert all(f["field"] != "cash_advance_fee" for f in red_flags(fields, "card"))
    assert "Not applicable to this card: Cash advance fee." in summary(fields, {}, [], "card")
    line = calculate(fields, cash_withdrawal=10000)["lines"][0]
    assert line["cost"] is None and line["reason"] == "cash advance fee does not apply to this card", line

    # End to end with the real HDFC MITC (Method 2 answer already in cache/: no LLM call)
    file_name, variant = "cc_hdfc_kfs_mitc.pdf", "Infinia (Metal Edition)"
    data = (config.RAW_REAL_DIR / file_name).read_bytes()
    cache_files = len(list(config.CACHE_DIR.glob("*.json")))
    with temp_user() as owner:
        response = upload(owner, data, file_name, variant)
        assert response.status_code == 200, response.text
        assert len(list(config.CACHE_DIR.glob("*.json"))) == cache_files, "expected a cache hit, made an LLM call"
        body = response.json()
        fields = {f["field_key"]: f for f in body["fields"]}
        cash = fields["cash_advance_fee"]
        assert cash["not_applicable"] and cash["value"] == NOT_APPLICABLE and "Excluding Infinia" in cash["quote"]
        assert cash["value_raw"] != NOT_APPLICABLE, "the AI value stays stored as it was"
        assert sum(f["not_applicable"] for f in body["fields"]) == 1
        assert sum(f["verified"] for f in body["fields"]) == 4, [f["field_key"] for f in body["fields"] if f["verified"]]
        assert all(f["field"] != "cash_advance_fee" for f in body["red_flags"])
        assert "Not applicable to this card: Cash advance fee." in body["summary_text"]
        headers = bearer(owner)
        calc = client.post(f"/api/analyses/{body['id']}/calculate", headers=headers,
                           json={"cash_withdrawal": 10000}).json()
        assert calc["lines"][0]["reason"] == "cash advance fee does not apply to this card", calc
        report = client.get(f"/api/analyses/{body['id']}/report", headers=headers)
        assert report.status_code == 200
        report_text = " ".join(" ".join(page.get_text().split()) for page in pymupdf.open(stream=report.content,
                                                                                         filetype="pdf"))
        assert "NOT FOR THIS CARD" in report_text and NOT_APPLICABLE in report_text, "report"


def test_list_variants() -> None:
    variants = list_variants(load_pages(ground_truth_row(TEST_DOC)["file_name"]))
    assert variants and all(isinstance(v, str) for v in variants), variants


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
            print("PASS", name)
