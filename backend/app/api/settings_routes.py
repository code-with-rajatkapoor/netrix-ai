from typing import Dict, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_active_user, require_analyst
from app.core.database import get_db
from app.models.database import User
from app.models.network import AIExplainRequest
from app.services.ai_engine import AIProviderError, get_ai_provider
from app.services.settings_store import (
    DEFAULT_RISK_WEIGHTS,
    get_ai_config,
    get_dark_mode,
    get_public_ai_settings,
    get_risk_weights,
    update_ai_settings,
    update_dark_mode,
    update_risk_weights,
)

router = APIRouter(prefix="/settings", tags=["settings"])


class AISettingsResponse(BaseModel):
    provider: str
    gemini_api_key_set: bool
    gemini_model: str
    ollama_base_url: str
    ollama_model: str


class AISettingsUpdate(BaseModel):
    provider: Literal["mock", "gemini", "ollama"]
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    ollama_base_url: Optional[str] = None
    ollama_model: Optional[str] = None
    clear_gemini_api_key: bool = False


class AITestResponse(BaseModel):
    ok: bool
    provider: str
    model: Optional[str] = None
    message: str


class RiskWeights(BaseModel):
    vulnerability: float = Field(default=0.30, ge=0, le=1)
    criticality: float = Field(default=0.25, ge=0, le=1)
    accessibility: float = Field(default=0.20, ge=0, le=1)
    privilege: float = Field(default=0.15, ge=0, le=1)
    impact: float = Field(default=0.10, ge=0, le=1)


@router.get("/ai", response_model=AISettingsResponse)
async def get_ai_settings(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get AI provider settings. The API key is never returned."""
    return get_public_ai_settings(db)


@router.put("/ai", response_model=AISettingsResponse)
async def put_ai_settings(
    payload: AISettingsUpdate,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Update AI provider settings (admin or analyst)."""
    try:
        return update_ai_settings(
            db,
            provider=payload.provider,
            gemini_api_key=payload.gemini_api_key,
            gemini_model=payload.gemini_model,
            ollama_base_url=payload.ollama_base_url,
            ollama_model=payload.ollama_model,
            clear_gemini_api_key=payload.clear_gemini_api_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/ai/test", response_model=AITestResponse)
async def test_ai_settings(
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Send one small request with the saved provider to verify it works."""
    config = get_ai_config(db)
    provider = get_ai_provider(config)
    try:
        result = await provider.explain(
            AIExplainRequest(query="Reply with the single word OK.", context={})
        )
        if result.provider == "mock":
            message = "Built-in provider is active. No external AI call is made."
        else:
            message = f"Connection successful with {result.provider} ({result.model or 'default model'})."
        return AITestResponse(ok=True, provider=result.provider, model=result.model, message=message)
    except AIProviderError as exc:
        return AITestResponse(
            ok=False,
            provider=config.get("provider", "mock"),
            model=config.get("gemini_model") if config.get("provider") == "gemini" else config.get("ollama_model"),
            message=str(exc),
        )


@router.get("/risk-weights", response_model=RiskWeights)
async def get_risk_weight_settings(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Return the effective risk scoring weights."""
    return get_risk_weights(db)


@router.put("/risk-weights", response_model=RiskWeights)
async def put_risk_weight_settings(
    payload: RiskWeights,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Update risk scoring weights (admin or analyst). Weights must add up to 1.0."""
    try:
        return update_risk_weights(db, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/risk-weights/reset", response_model=RiskWeights)
async def reset_risk_weight_settings(
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Restore the default risk scoring weights."""
    return update_risk_weights(db, DEFAULT_RISK_WEIGHTS)


def weights_to_dict(weights: Dict[str, float]) -> Dict[str, float]:
    return {key: float(weights[key]) for key in DEFAULT_RISK_WEIGHTS}


# ---- Dark Mode Feature Flag ----

class DarkModeResponse(BaseModel):
    enabled: bool


class DarkModeUpdate(BaseModel):
    enabled: bool


@router.get("/dark-mode", response_model=DarkModeResponse)
async def get_dark_mode_setting(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Return the dark mode feature flag status."""
    return DarkModeResponse(enabled=get_dark_mode(db))


@router.put("/dark-mode", response_model=DarkModeResponse)
async def put_dark_mode_setting(
    payload: DarkModeUpdate,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Update the dark mode feature flag (admin or analyst)."""
    enabled = update_dark_mode(db, payload.enabled)
    return DarkModeResponse(enabled=enabled)
