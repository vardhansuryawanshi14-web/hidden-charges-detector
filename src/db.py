"""SQLAlchemy engine for the Supabase Postgres database (DATABASE_URL in .env)."""
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from src import config

# prepare_threshold=None: Supabase's pooler does not support psycopg prepared statements.
# connect_timeout: give up after 10 s instead of hanging when the project is paused.
engine = create_engine(config.DATABASE_URL, pool_pre_ping=True,
                       connect_args={"prepare_threshold": None, "connect_timeout": 10})

# Same pool, but no BEGIN / ROLLBACK around each read: two network round trips fewer per query (measured on
# 2026-12-22 from India to the old Frankfurt database: 565 ms -> 285 ms). Use it ONLY in `with read_engine.connect()`
# blocks that just read; anything that writes keeps `with engine.begin()` so it stays one transaction.
read_engine = engine.execution_options(isolation_level="AUTOCOMMIT")


def check_connection() -> None:
    """Fail with a clear message if the database cannot be reached (e.g. Supabase project paused)."""
    try:
        with engine.connect() as conn:
            conn.execute(text("select 1"))
    except OperationalError as error:
        raise SystemExit("Database unreachable. Open the Supabase dashboard and resume the project if it is "
                         f"paused, then check DATABASE_URL. ({type(error.orig).__name__})") from None
