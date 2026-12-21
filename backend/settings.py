"""Website settings an admin can change while the site runs (table app_settings, one row per key).

A key with no row uses the default below.
"""
from typing import Annotated, Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from backend.auth import User, get_current_user
from src.db import read_engine

Provider = Literal["gemini", "groq"]
UploadMb = Annotated[int, Field(ge=1, le=10)]   # the Storage buckets refuse files above 10 MB
Pages = Annotated[int, Field(ge=1, le=100)]


class AppSettings(BaseModel):
    active_llm: Provider = "gemini"
    max_upload_mb: UploadMb = 10
    max_pages: Pages = 40
    maintenance_mode: bool = False


def load_settings() -> AppSettings:
    with read_engine.connect() as conn:
        rows = conn.execute(text("select key, value from public.app_settings where key = any(:keys)"),
                            {"keys": list(AppSettings.model_fields)}).all()
    return AppSettings(**{key: value for key, value in rows})


def require_open_site(user: User = Depends(get_current_user)) -> User:
    """The logged-in user; 503 for non-admins while maintenance mode is on."""
    if user.role != "admin" and load_settings().maintenance_mode:
        raise HTTPException(503, "We are doing some maintenance right now. Please come back a little later.")
    return user
