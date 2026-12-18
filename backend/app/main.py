import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth_routes import ensure_role_bootstrap
from app.api.auth_routes import router as auth_router
from app.api.routes import public_router as api_public_router
from app.api.routes import router as api_router
from app.api.settings_routes import router as settings_router
from app.core.config import get_settings
from app.core.database import SessionLocal, init_db

settings = get_settings()

# Configure logging
logging.basicConfig(
    level=logging.INFO if not settings.debug else logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.app_name} v{settings.app_version}")
    logger.info(f"Environment: {settings.environment}")
    logger.info(f"AI Provider: {settings.ai_provider}")
    # Initialize database
    init_db()
    db = SessionLocal()
    try:
        ensure_role_bootstrap(db)
    finally:
        db.close()
    logger.info("Database initialized")
    yield
    logger.info("Shutting down Netrix AI Backend")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Netrix AI — AI-Powered Mathematical Cybersecurity & Attack Path Intelligence Platform",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_public_router, prefix="/api")
app.include_router(api_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
app.include_router(settings_router, prefix="/api")


@app.get("/")
async def root():
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "description": "Netrix AI — Connecting Networks. Predicting Risks.",
        "docs": "/docs",
        "health": "/api/health",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug,
    )