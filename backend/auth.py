"""Checks Supabase login tokens sent as `Authorization: Bearer <token>`.

Supabase signs each token with a private key; we check the signature with the matching public key
from the project's JWKS address, so no secret is needed here.
Profile / role / blocked checks are added when the profiles table exists.
"""
import logging

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from src import config

log = logging.getLogger("backend.auth")

# Downloads the public keys once and caches them.
_jwks = jwt.PyJWKClient(f"{config.SUPABASE_URL}/auth/v1/.well-known/jwks.json", cache_keys=True)
_bearer = HTTPBearer(auto_error=False)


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


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str:
    """For pages that need login: user id, or 401 when no / bad token."""
    if creds is None:
        raise HTTPException(401, "Login required")
    return verify_token(creds.credentials)


def get_optional_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str | None:
    """For guest-friendly endpoints: user id, or None when no token is sent.
    A token that IS sent but is bad still gets 401 (so a broken login is never silently treated as a guest)."""
    return None if creds is None else verify_token(creds.credentials)
