"""Checks Supabase login tokens sent as `Authorization: Bearer <token>`, then loads the user's profile.

Supabase signs each token with a private key; we check the signature with the matching public key
from the project's JWKS address, so no secret is needed here. The profiles row gives role and blocked status.
"""
import json
import logging
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from src import config
from src.db import read_engine

log = logging.getLogger("backend.auth")

# Downloads the public keys once and caches them.
_jwks = jwt.PyJWKClient(f"{config.SUPABASE_URL}/auth/v1/.well-known/jwks.json", cache_keys=True)
_bearer = HTTPBearer(auto_error=False)


@dataclass
class User:
    id: str
    role: str        # 'user' or 'admin'
    full_name: str | None


def verify_token(token: str) -> str:
    """Return the user id inside a valid Supabase token, else raise 401."""
    try:
        key = _jwks.get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["ES256", "RS256"], audience="authenticated")
    except jwt.PyJWKClientConnectionError:
        log.error("Could not download Supabase JWKS")
        raise HTTPException(503, "Login service unreachable, try again shortly") from None
    except jwt.PyJWTError as error:
        log.info("Rejected token: %s", type(error).__name__)
        raise HTTPException(401, "Invalid or expired login token") from None
    return claims["sub"]


def load_user(user_id: str) -> User:
    """Load the profiles row; 403 if it is missing or the user is blocked."""
    try:
        with read_engine.connect() as conn:
            row = conn.execute(text("select role, is_blocked, full_name from public.profiles where id = :id"),
                               {"id": user_id}).first()
    except OperationalError:
        log.error("Database unreachable while loading profile")
        raise HTTPException(503, "Database unreachable, try again shortly") from None
    if row is None:
        raise HTTPException(403, "No profile for this account")
    if row.is_blocked:
        raise HTTPException(403, "This account is blocked")
    return User(id=user_id, role=row.role, full_name=row.full_name)


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> User:
    """For pages that need login: the user, or 401 (no / bad token) / 403 (blocked)."""
    if creds is None:
        raise HTTPException(401, "Login required")
    return load_user(verify_token(creds.credentials))


def get_optional_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> User | None:
    """For guest-friendly endpoints: the user, or None when no token is sent.
    A token that IS sent but is bad still gets 401 (so a broken login is never silently treated as a guest)."""
    return None if creds is None else load_user(verify_token(creds.credentials))


def require_admin(user: User = Depends(get_current_user)) -> User:
    """For admin pages: the user if their role is 'admin', else 403."""
    if user.role != "admin":
        raise HTTPException(403, "Admin only")
    return user


def log_admin_action(conn, admin: User, action: str, target_type: str, target_id, details: dict) -> None:
    """Write one admin_audit_log row (who, what, target, details) inside the caller's transaction."""
    conn.execute(text(
        "insert into public.admin_audit_log (admin_id, action, target_type, target_id, details) "
        "values (:admin, :action, :type, :target, cast(:details as jsonb))"),
        {"admin": admin.id, "action": action, "type": target_type,
         "target": None if target_id is None else str(target_id),
         "details": json.dumps(details, ensure_ascii=False, default=str)})
