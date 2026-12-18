"""FastAPI app for the Hidden Charges Detector website.

Start locally:  uvicorn backend.main:app --reload --port 8000
API page:       http://localhost:8000/docs
"""
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.auth import get_current_user
from src import config
from src.db import engine

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("backend")

app = FastAPI(title="Hidden Charges Detector API")

# Only our own frontend may call the API from a browser.
allowed_origins = ["http://localhost:5173"] + ([config.FRONTEND_URL] if config.FRONTEND_URL else [])
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def database_reachable() -> bool:
    """True if a simple query works (False e.g. when the Supabase project is paused)."""
    try:
        with engine.connect() as conn:
            conn.execute(text("select 1"))
        return True
    except Exception as error:  # any failure means "not reachable"; the reason goes to the log only
        log.warning("Database unreachable: %s", type(error).__name__)
        return False


@app.get("/health")
def health() -> dict:
    """Health check. Also wakes the Render server. Never returns secret values."""
    return {
        "status": "ok",
        "database": database_reachable(),
        "gemini_key_set": bool(config.GEMINI_API_KEY),
    }


@app.get("/api/me")
def me(user_id: str = Depends(get_current_user)) -> dict:
    """Test endpoint: returns the logged-in user's id (401 without a valid token)."""
    return {"user_id": user_id}
