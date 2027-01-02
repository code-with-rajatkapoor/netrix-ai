import logging
import time
from collections import defaultdict
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth_routes import ensure_role_bootstrap
from app.api.auth_routes import router as auth_router
from app.api.routes import public_router as api_public_router
from app.api.routes import router as api_router
from app.api.settings_routes import router as settings_router
from app.api.theme_routes import router as theme_router
from app.core.config import get_settings
from app.core.database import SessionLocal, init_db

settings = get_settings()

# Configure logging
logging.basicConfig(
    level=logging.INFO if not settings.debug else logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

# ---- In-memory sliding-window rate limiter ----
# Structure: {client_ip: {endpoint_key: [timestamps]}}
_rate_limit_store: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))

# Endpoint-specific limits: (max_requests, window_seconds)
RATE_LIMITS = {
    "/api/auth/login": (5, 60),       # 5 login attempts per minute per IP
    "/api/ai/explain": (30, 60),      # 30 AI explain requests per minute per IP
    "/api/reports/generate": (10, 60), # 10 report generation requests per minute per IP
}


def _client_ip(request: Request) -> str:
    """Best-effort client IP extraction."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _is_rate_limited(path: str, ip: str) -> tuple[bool, int | None]:
    """Check if a request exceeds the rate limit for its endpoint.

    Returns (limited, retry_after_seconds) where retry_after is only set when limited.
    """
    if path not in RATE_LIMITS:
        return False, None

    max_requests, window = RATE_LIMITS[path]
    now = time.time()
    window_start = now - window

    # Prune old timestamps and keep only those within the sliding window
    timestamps = [t for t in _rate_limit_store[ip][path] if t > window_start]
    _rate_limit_store[ip][path] = timestamps

    if len(timestamps) >= max_requests:
        # Earliest timestamp in window tells us when the slot frees up
        retry_after = int(window - (now - timestamps[0])) + 1
        return True, max(retry_after, 1)

    # Record this request
    _rate_limit_store[ip][path].append(now)
    return False, None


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
app.include_router(theme_router, prefix="/api")


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    # Only rate limit POST requests to protected endpoints
    if request.method == "POST":
        path = request.url.path
        if path in RATE_LIMITS:
            ip = _client_ip(request)
            limited, retry_after = _is_rate_limited(path, ip)
            if limited:
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": "Rate limit exceeded. Please try again later.",
                        "retry_after_seconds": retry_after,
                    },
                    headers={"Retry-After": str(retry_after)},
                )

    response = await call_next(request)
    return response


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