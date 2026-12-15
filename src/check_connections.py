"""Quick check that the database, Gemini and Groq all answer.

Prints only OK / FAILED plus a short reason. Secret values are never printed:
any error text is scrubbed of every key and the database URL before showing it.

Run:  python -m src.check_connections
"""
from src import config

SECRETS = [s for s in (config.DATABASE_URL, config.GEMINI_API_KEY, config.GROQ_API_KEY,
                       config.SUPABASE_SERVICE_ROLE_KEY) if s]


def safe(error: Exception) -> str:
    """Error message with any secret value replaced by ***."""
    text = f"{type(error).__name__}: {error}"
    for secret in SECRETS:
        text = text.replace(secret, "***")
    return text[:300]


def check_database() -> str:
    from sqlalchemy import create_engine, text
    engine = create_engine(config.DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
        version = conn.execute(text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")).scalar()
    return f"connected, pgvector {version}"


def check_gemini() -> str:
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=config.GEMINI_API_KEY)
    reply = client.models.generate_content(model=config.GEMINI_MODEL, contents="Reply with the word OK.")
    emb = client.models.embed_content(model=config.GEMINI_EMBED_MODEL, contents="late payment fee",
                                      config=types.EmbedContentConfig(output_dimensionality=config.GEMINI_EMBED_DIM))
    return (f"{config.GEMINI_MODEL} replied {(reply.text or '').strip()[:20]!r}; "
            f"{config.GEMINI_EMBED_MODEL} gave {len(emb.embeddings[0].values)} dims")


def check_groq() -> str:
    from groq import Groq
    client = Groq(api_key=config.GROQ_API_KEY)
    reply = client.chat.completions.create(model=config.GROQ_MODEL, temperature=0,
                                           messages=[{"role": "user", "content": "Reply with the word OK."}])
    return f"{config.GROQ_MODEL} replied {(reply.choices[0].message.content or '').strip()[:20]!r}"


def main() -> None:
    for name, check in (("Database", check_database), ("Gemini", check_gemini), ("Groq", check_groq)):
        try:
            print(f"{name:<9} OK      {check()}")
        except Exception as error:  # report every failure, keep checking the rest
            print(f"{name:<9} FAILED  {safe(error)}")


if __name__ == "__main__":
    main()
