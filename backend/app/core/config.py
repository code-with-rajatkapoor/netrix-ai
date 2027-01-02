import logging
import secrets
from functools import lru_cache
from typing import List, Optional

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

WEAK_SECRET_KEYS = {
    "",
    "change-me-in-production-use-strong-random-key",
    "change-me-in-production",
    "secret",
    "secret-key",
    "changeme",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Netrix AI"
    app_version: str = "1.0.0"
    debug: bool = True
    environment: str = "development"

    # Server
    host: str = "0.0.0.0"
    port: int = 8000

    # CORS
    cors_origins: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    cors_origin_regex: Optional[str] = None

    # AI Provider
    ai_provider: str = "mock"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2:3b"

    # Database
    database_url: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""

    # Analysis Limits
    max_nodes: int = 500
    max_edges: int = 2000
    max_paths_returned: int = 10
    ai_request_timeout: int = 30

    # Feature Flags
    dark_mode_enabled: bool = False

    # Auth
    secret_key: Optional[str] = None
    access_token_expire_minutes: int = 30

    @model_validator(mode="after")
    def validate_secret_key(self) -> "Settings":
        key = (self.secret_key or "").strip()

        if self.environment.lower() == "production":
            if not key:
                raise ValueError(
                    "SECRET_KEY environment variable is required in production. "
                    "Set a strong random value of at least 32 characters."
                )
            if len(key) < 32 or key in WEAK_SECRET_KEYS:
                raise ValueError(
                    "SECRET_KEY must be set to a strong value of at least 32 characters in production."
                )
        elif not key:
            # Development: auto-generate a random key with a clear warning.
            # This key is NOT persisted across restarts — never use in production.
            generated = secrets.token_urlsafe(32)
            object.__setattr__(self, "secret_key", generated)
            logger.warning(
                "SECRET_KEY not set. Auto-generating a random key for development only. "
                "This key changes on every restart — set SECRET_KEY for production."
            )

        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
