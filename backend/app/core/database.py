from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool
from app.core.config import get_settings
import os

settings = get_settings()

# Database URL from environment or default to SQLite for dev
DATABASE_URL = os.getenv("DATABASE_URL") or settings.database_url or "sqlite:///./netrix_ai.db"

# Engine configuration
if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=NullPool,
        echo=settings.debug,
    )
else:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=20,
        echo=settings.debug,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Dependency for FastAPI to get DB session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database tables."""
    from app.models.database import Base as ModelsBase
    ModelsBase.metadata.create_all(bind=engine)


def drop_db():
    """Drop all tables (use with caution)."""
    from app.models.database import Base as ModelsBase
    ModelsBase.metadata.drop_all(bind=engine)