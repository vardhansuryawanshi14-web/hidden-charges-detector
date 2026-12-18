"""SQLAlchemy engine for the Supabase Postgres database (DATABASE_URL in .env)."""
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

from src import config

# prepare_threshold=None: Supabase's pooler does not support psycopg prepared statements.
# connect_timeout: give up after 10 s instead of hanging when the project is paused.
engine = create_engine(config.DATABASE_URL, pool_pre_ping=True,
                       connect_args={"prepare_threshold": None, "connect_timeout": 10})


def check_connection() -> None:
    """Fail with a clear message if the database cannot be reached (e.g. Supabase project paused)."""
    try:
        with engine.connect() as conn:
            conn.execute(text("select 1"))
    except OperationalError as error:
        raise SystemExit("Database unreachable. Open the Supabase dashboard and resume the project if it is "
                         f"paused, then check DATABASE_URL. ({type(error.orig).__name__})") from None
