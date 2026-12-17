"""Persistent application settings (AI provider configuration)."""
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.database import AppSetting

settings = get_settings()

AI_SETTINGS_KEY = "ai"
ALLOWED_AI_PROVIDERS = {"mock", "gemini", "ollama"}


def _get_row(db: Session) -> Optional[AppSetting]:
    return db.query(AppSetting).filter(AppSetting.key == AI_SETTINGS_KEY).first()


def get_ai_config(db: Session) -> Dict[str, Any]:
    """Return the effective AI provider config (database overrides env)."""
    row = _get_row(db)
    stored = row.value if row is not None and isinstance(row.value, dict) else {}

    provider = stored.get("provider") or settings.ai_provider or "mock"
    if not isinstance(provider, str):
        provider = "mock"
    provider = provider.lower()
    if provider not in ALLOWED_AI_PROVIDERS:
        provider = "mock"

    return {
        "provider": provider,
        "gemini_api_key": stored.get("gemini_api_key") or settings.gemini_api_key,
        "gemini_model": stored.get("gemini_model") or settings.gemini_model,
        "ollama_base_url": stored.get("ollama_base_url") or settings.ollama_base_url,
        "ollama_model": stored.get("ollama_model") or settings.ollama_model,
    }


def get_public_ai_settings(db: Session) -> Dict[str, Any]:
    """Return AI settings without exposing the raw API key."""
    config = get_ai_config(db)
    return {
        "provider": config["provider"],
        "gemini_api_key_set": bool(config["gemini_api_key"]),
        "gemini_model": config["gemini_model"],
        "ollama_base_url": config["ollama_base_url"],
        "ollama_model": config["ollama_model"],
    }


def update_ai_settings(
    db: Session,
    provider: str,
    gemini_api_key: Optional[str] = None,
    gemini_model: Optional[str] = None,
    ollama_base_url: Optional[str] = None,
    ollama_model: Optional[str] = None,
    clear_gemini_api_key: bool = False,
) -> Dict[str, Any]:
    """Persist AI provider settings. An empty API key keeps the stored key."""
    row = _get_row(db)
    stored = dict(row.value) if row is not None and isinstance(row.value, dict) else {}

    normalized_provider = provider.lower()
    if normalized_provider not in ALLOWED_AI_PROVIDERS:
        raise ValueError(f"Unsupported AI provider: {provider}")
    stored["provider"] = normalized_provider

    if clear_gemini_api_key:
        stored.pop("gemini_api_key", None)
    elif gemini_api_key:
        stored["gemini_api_key"] = gemini_api_key
    if gemini_model:
        stored["gemini_model"] = gemini_model
    if ollama_base_url:
        stored["ollama_base_url"] = ollama_base_url
    if ollama_model:
        stored["ollama_model"] = ollama_model

    if row is None:
        row = AppSetting(key=AI_SETTINGS_KEY, value=stored)
        db.add(row)
    else:
        row.value = stored
    db.commit()
    return get_public_ai_settings(db)
