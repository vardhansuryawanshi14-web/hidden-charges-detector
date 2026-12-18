"""Backend checks (needs .env and a running Supabase project).

Run:  python -m tests.test_backend
test_signup_profile_and_roles creates a temporary Supabase user and always deletes it again.
"""
import time
import uuid

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import text

from backend import auth
from backend.main import app
from src import config
from src.db import engine

client = TestClient(app)
APP_TABLES = {"documents", "chunks", "analyses", "extracted_fields", "profiles",
              "chat_messages", "experiment_results", "app_settings", "admin_audit_log"}
BUCKETS = {"user-uploads": False, "demo-documents": True, "reports": False}   # bucket -> public?
ADMIN_API = f"{config.SUPABASE_URL}/auth/v1/admin/users"
SERVICE_HEADERS = {"apikey": config.SUPABASE_SERVICE_ROLE_KEY,
                   "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}"}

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


def test_health_ok() -> None:
    body = client.get("/health").json()
    assert body["status"] == "ok", body


def test_no_or_bad_token_is_401() -> None:
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/admin/ping").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get("/api/me", headers=bearer(str(uuid.uuid4()), expires_in=-10)).status_code == 401


def test_signup_profile_and_roles() -> None:
    """Signup trigger makes a 'user' profile; admin guard; blocked users get 403."""
    email = f"hcd-test-{uuid.uuid4().hex[:8]}@example.com"
    response = httpx.post(ADMIN_API, headers=SERVICE_HEADERS, timeout=30, json={
        "email": email, "password": uuid.uuid4().hex, "email_confirm": True,
        "user_metadata": {"full_name": "Test User"}})
    assert response.status_code == 200, response.text
    user_id = response.json()["id"]
    try:
        profile = sql("select role, is_blocked, full_name from public.profiles where id = :id", id=user_id)
        assert profile is not None, "trigger did not create a profiles row"
        assert (profile.role, profile.is_blocked, profile.full_name) == ("user", False, "Test User"), profile

        assert client.get("/api/me", headers=bearer(user_id)).json() == {"user_id": user_id, "role": "user"}
        assert client.get("/api/admin/ping", headers=bearer(user_id)).status_code == 403

        sql("update public.profiles set role = 'admin' where id = :id", id=user_id)
        assert client.get("/api/admin/ping", headers=bearer(user_id)).status_code == 200

        sql("update public.profiles set is_blocked = true where id = :id", id=user_id)
        assert client.get("/api/me", headers=bearer(user_id)).status_code == 403
    finally:
        deleted = httpx.delete(f"{ADMIN_API}/{user_id}", headers=SERVICE_HEADERS, timeout=30)
        assert deleted.status_code == 200, deleted.text
    assert sql("select 1 from public.profiles where id = :id", id=user_id) is None, "profile not deleted"


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
            print("PASS", name)
