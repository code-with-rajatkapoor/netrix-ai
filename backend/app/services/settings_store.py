"""Persistent application settings (AI provider and risk scoring weights)."""
import math
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.database import AppSetting

settings = get_settings()

AI_SETTINGS_KEY = "ai"
RISK_SETTINGS_KEY = "risk_weights"
DARK_MODE_SETTINGS_KEY = "dark_mode"
ALLOWED_AI_PROVIDERS = {"mock", "gemini", "ollama"}

DEFAULT_RISK_WEIGHTS: Dict[str, float] = {
    "vulnerability": 0.30,
    "criticality": 0.25,
    "accessibility": 0.20,
    "privilege": 0.15,
    "impact": 0.10,
}
RISK_WEIGHT_KEYS = tuple(DEFAULT_RISK_WEIGHTS.keys())

# Models that are no longer offered by the Gemini API. Stored values are
# upgraded to the configured default so existing deployments keep working.
LEGACY_GEMINI_MODELS = {
    "gemini-1.5-flash",
    "gemini-1.5-flash-latest",
    "gemini-1.5-pro",
    "gemini-2.5-flash",   # deprecated for new users; upgraded to gemini-3.5-flash-lite
    "gemini-pro",
}


def _get_row(db: Session, key: str) -> Optional[AppSetting]:
    return db.query(AppSetting).filter(AppSetting.key == key).first()


def get_ai_config(db: Session) -> Dict[str, Any]:
    """Return the effective AI provider config (database overrides env)."""
    row = _get_row(db, AI_SETTINGS_KEY)
    stored = row.value if row is not None and isinstance(row.value, dict) else {}

    provider = stored.get("provider") or settings.ai_provider or "mock"
    if not isinstance(provider, str):
        provider = "mock"
    provider = provider.lower()
    if provider not in ALLOWED_AI_PROVIDERS:
        provider = "mock"
    # Ollama needs a local server and cannot work on the hosted deployment.
    if provider == "ollama" and settings.environment.lower() == "production":
        provider = "mock"

    gemini_model = stored.get("gemini_model") or settings.gemini_model
    if isinstance(gemini_model, str) and gemini_model.strip().lower() in LEGACY_GEMINI_MODELS:
        gemini_model = settings.gemini_model

    return {
        "provider": provider,
        "gemini_api_key": stored.get("gemini_api_key") or settings.gemini_api_key,
        "gemini_model": gemini_model,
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
    row = _get_row(db, AI_SETTINGS_KEY)
    stored = dict(row.value) if row is not None and isinstance(row.value, dict) else {}

    normalized_provider = provider.lower()
    if normalized_provider not in ALLOWED_AI_PROVIDERS:
        raise ValueError(f"Unsupported AI provider: {provider}")
    if normalized_provider == "ollama" and settings.environment.lower() == "production":
        raise ValueError(
            "Ollama is available only in local development. Use Gemini or the built-in provider on the hosted site."
        )
    stored["provider"] = normalized_provider

    if clear_gemini_api_key:
        stored.pop("gemini_api_key", None)
    elif gemini_api_key is not None and gemini_api_key.strip():
        stored["gemini_api_key"] = gemini_api_key.strip()
    if gemini_model is not None and gemini_model.strip():
        stored["gemini_model"] = gemini_model.strip()
    if ollama_base_url is not None and ollama_base_url.strip():
        stored["ollama_base_url"] = ollama_base_url.strip()
    if ollama_model is not None and ollama_model.strip():
        stored["ollama_model"] = ollama_model.strip()

    if row is None:
        row = AppSetting(key=AI_SETTINGS_KEY, value=stored)
        db.add(row)
    else:
        row.value = stored
    db.commit()
    return get_public_ai_settings(db)


def _validate_risk_weights(weights: Dict[str, Any]) -> Dict[str, float]:
    if not isinstance(weights, dict):
        raise ValueError("Risk weights must be an object with vulnerability, criticality, accessibility, privilege and impact.")
    provided = {str(k).strip().lower() for k in weights.keys()}
    expected = set(RISK_WEIGHT_KEYS)
    if provided != expected:
        missing = sorted(expected - provided)
        extra = sorted(provided - expected)
        parts = []
        if missing:
            parts.append(f"missing: {', '.join(missing)}")
        if extra:
            parts.append(f"unknown: {', '.join(extra)}")
        raise ValueError(f"Risk weights must include exactly these keys ({'; '.join(parts)}).")

    cleaned: Dict[str, float] = {}
    for key in RISK_WEIGHT_KEYS:
        raw = weights.get(key)
        if isinstance(raw, bool):
            raise ValueError(f"Weight '{key}' must be a number between 0 and 1.")
        try:
            value = float(raw)
        except (TypeError, ValueError):
            raise ValueError(f"Weight '{key}' must be a number between 0 and 1.")
        if not math.isfinite(value) or value < 0 or value > 1:
            raise ValueError(f"Weight '{key}' must be between 0 and 1.")
        cleaned[key] = round(value, 4)

    total = sum(cleaned.values())
    if abs(total - 1.0) > 0.011:
        raise ValueError(f"Risk weights must add up to 1.0 (100%). They currently add up to {total:.3f}.")
    return cleaned


def get_risk_weights(db: Session) -> Dict[str, float]:
    """Return the effective risk scoring weights (stored values override defaults)."""
    row = _get_row(db, RISK_SETTINGS_KEY)
    stored = row.value if row is not None and isinstance(row.value, dict) else {}
    merged = dict(DEFAULT_RISK_WEIGHTS)
    for key in RISK_WEIGHT_KEYS:
        if key in stored:
            try:
                merged[key] = float(stored[key])
            except (TypeError, ValueError):
                continue
    try:
        return _validate_risk_weights(merged)
    except ValueError:
        return dict(DEFAULT_RISK_WEIGHTS)


def update_risk_weights(db: Session, weights: Dict[str, Any]) -> Dict[str, float]:
    cleaned = _validate_risk_weights(weights)
    row = _get_row(db, RISK_SETTINGS_KEY)
    if row is None:
        db.add(AppSetting(key=RISK_SETTINGS_KEY, value=cleaned))
    else:
        row.value = cleaned
    db.commit()
    return cleaned


def get_dark_mode(db: Session) -> bool:
    """Return the effective dark mode feature flag (stored overrides env)."""
    row = _get_row(db, DARK_MODE_SETTINGS_KEY)
    if row is not None and isinstance(row.value, dict) and "enabled" in row.value:
        return bool(row.value["enabled"])
    return settings.dark_mode_enabled


def update_dark_mode(db: Session, enabled: bool) -> bool:
    """Persist the dark mode feature flag."""
    row = _get_row(db, DARK_MODE_SETTINGS_KEY)
    if row is None:
        row = AppSetting(key=DARK_MODE_SETTINGS_KEY, value={"enabled": enabled})
        db.add(row)
    else:
        row.value = {"enabled": enabled}
    db.commit()
    return enabled
