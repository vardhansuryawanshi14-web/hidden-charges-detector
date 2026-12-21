"""FastAPI app for the Hidden Charges Detector website.

Start locally:  uvicorn backend.main:app --reload --port 8000
API page:       http://localhost:8000/docs
"""
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.auth import User, get_current_user, require_admin
from backend.routes_account import router as account_router
from backend.routes_admin import router as admin_router
from backend.routes_analyses import router as analyses_router
from backend.routes_analyze import router as analyze_router
from backend.routes_chat import router as chat_router
from backend.routes_public import router as public_router
from src import config
from src.db import read_engine

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("backend")

app = FastAPI(title="Hidden Charges Detector API")
app.include_router(analyze_router)
app.include_router(analyses_router)
app.include_router(chat_router)
app.include_router(admin_router)
app.include_router(public_router)
app.include_router(account_router)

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
        with read_engine.connect() as conn:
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
def me(user: User = Depends(get_current_user)) -> dict:
    """Test endpoint: the logged-in user's id and role (401 without a valid token, 403 if blocked)."""
    return {"user_id": user.id, "role": user.role}


@app.get("/api/admin/ping")
def admin_ping(user: User = Depends(require_admin)) -> dict:
    """Test endpoint for the admin guard (403 for normal users)."""
    return {"admin": True, "user_id": user.id}
