from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.auth import require_admin
from app.core.database import get_db
from app.models.database import User
from app.services.settings_store import get_public_ai_settings, update_ai_settings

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


@router.get("/ai", response_model=AISettingsResponse)
async def get_ai_settings(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Get AI provider settings (admin only). The API key is never returned."""
    return get_public_ai_settings(db)


@router.put("/ai", response_model=AISettingsResponse)
async def put_ai_settings(
    payload: AISettingsUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Update AI provider settings (admin only)."""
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
