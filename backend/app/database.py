import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def _resolve_database_url() -> str:
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        db_path = Path(__file__).resolve().parent.parent / "roster.db"
        return f"sqlite:///{db_path.as_posix()}"
    if raw.startswith("postgres://"):
        raw = raw.replace("postgres://", "postgresql+psycopg://", 1)
    elif raw.startswith("postgresql://") and "+psycopg" not in raw:
        raw = raw.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw


DATABASE_URL = _resolve_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    engine_options = {"connect_args": {"check_same_thread": False}}
else:
    # Serverless: many short-lived instances share one database, so don't hold
    # connections open. prepare_threshold=None keeps psycopg compatible with
    # transaction-mode poolers such as Supabase's port 6543.
    engine_options = {"poolclass": NullPool, "connect_args": {"prepare_threshold": None}}

engine = create_engine(DATABASE_URL, **engine_options)
if IS_SQLITE:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
