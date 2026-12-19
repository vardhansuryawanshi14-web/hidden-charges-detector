"""Project settings in one place.

Secrets and model names come from the .env file (never hard-coded).
Experiment settings (seed, chunk sizes, top-k) are plain constants so every
run can be reproduced from the same values.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def env(name: str, default: str = "") -> str:
    """Read one environment variable, stripped of spaces; '' if missing."""
    return os.getenv(name, default).strip()


# --- Secrets / services (from .env) ---
DATABASE_URL = env("DATABASE_URL")
SUPABASE_URL = env("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = env("SUPABASE_SERVICE_ROLE_KEY")
GEMINI_API_KEY = env("GEMINI_API_KEY")
GEMINI_MODEL = env("GEMINI_MODEL")
GEMINI_EMBED_MODEL = env("GEMINI_EMBED_MODEL")
GROQ_API_KEY = env("GROQ_API_KEY")
GROQ_MODEL = env("GROQ_MODEL")
OLLAMA_MODEL = env("OLLAMA_MODEL")
LLM_DELAY_SECONDS = float(env("LLM_DELAY_SECONDS", "4") or 4)
APP_ENV = env("APP_ENV", "local")
FRONTEND_URL = env("FRONTEND_URL")

# --- Folders ---
DATA_DIR = ROOT / "data"
RAW_REAL_DIR = DATA_DIR / "raw_real"
RAW_REAL_TEXT_DIR = DATA_DIR / "raw_real_text"
SYNTHETIC_DIR = DATA_DIR / "synthetic"
GROUND_TRUTH_DIR = DATA_DIR / "ground_truth"
RESULTS_DIR = ROOT / "results"
CACHE_DIR = ROOT / "cache"

# --- Experiment settings ---
SEED = 42
LLM_TEMPERATURE = 0.0
LLM_MAX_JSON_RETRIES = 3
CHUNK_SIZES = (300, 600, 1000)   # E3, in tokens
DEFAULT_CHUNK_SIZE = 600
CHUNK_OVERLAP = 100              # tokens shared by neighbouring chunks
TOP_K = 4                        # chunks retrieved per field in RAG
LOCAL_EMBED_MODELS = ("sentence-transformers/all-MiniLM-L6-v2", "BAAI/bge-small-en-v1.5")  # E4
GEMINI_EMBED_DIM = 768

# --- Website chat ("Ask the Document"): same RAG settings as E1 ---
# Changing the chunk size affects newly indexed documents only; saved chunks are reused as they are.
CHAT_CHUNK_SIZE = DEFAULT_CHUNK_SIZE
CHAT_TOP_K = TOP_K
CHAT_HISTORY_MESSAGES = 4        # earlier messages shown to the LLM for context
CHAT_QUESTIONS_PER_HOUR = 20     # per user
CHAT_MAX_WAIT_S = 20             # longest wait for a busy Gemini before the chat gives up

# --- Gemini free-tier limits, only shown on the admin dashboard ---
GEMINI_EMBED_DAILY_LIMIT = 1000  # from the quota error seen during E3 (2026-12-15)
# Not in Google's docs; copy "requests per day" from AI Studio -> Rate limits into .env. None = unknown.
GEMINI_LLM_DAILY_LIMIT = int(env("GEMINI_LLM_DAILY_LIMIT") or 0) or None

# A page with fewer characters than this is probably a scanned image.
LOW_TEXT_CHARS = 100
