"""Backend checks (needs .env and a running Supabase project).

Run:  python -m tests.test_backend
"""
import time

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import text

from backend import auth
from backend.main import app
from src.db import engine

client = TestClient(app)
APP_TABLES = {"documents", "chunks", "analyses", "extracted_fields"}


def test_app_tables_exist() -> None:
    with engine.connect() as conn:
        found = set(conn.execute(text("select tablename from pg_tables where schemaname = 'public'")).scalars())
    assert APP_TABLES <= found, f"missing tables: {APP_TABLES - found}"


def test_health_ok() -> None:
    body = client.get("/health").json()
    assert body["status"] == "ok", body


def test_me_needs_token() -> None:
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer not-a-token"}).status_code == 401


def test_me_accepts_valid_token() -> None:
    """Sign a token with our own test key and let the JWKS lookup return its public key."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    claims = {"sub": "test-user-id", "aud": "authenticated", "exp": int(time.time()) + 60}
    token = jwt.encode(claims, private_key, algorithm="ES256", headers={"kid": "test"})
    real_lookup = auth._jwks.get_signing_key_from_jwt
    auth._jwks.get_signing_key_from_jwt = lambda _t: type("K", (), {"key": private_key.public_key()})
    try:
        response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})
        assert response.json() == {"user_id": "test-user-id"}, response.text
        expired = jwt.encode({**claims, "exp": int(time.time()) - 10}, private_key, algorithm="ES256")
        assert client.get("/api/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    finally:
        auth._jwks.get_signing_key_from_jwt = real_lookup


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
            print("PASS", name)
