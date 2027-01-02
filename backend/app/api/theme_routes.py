"""Theme preference API endpoints (GET/PUT /api/settings/theme)."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_active_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models.database import User

router = APIRouter(prefix="/settings", tags=["settings"])

ThemePreference = Literal["light", "dark", "system"]

settings = get_settings()


class ThemePreferenceResponse(BaseModel):
    theme_preference: ThemePreference


class ThemePreferenceUpdate(BaseModel):
    theme_preference: ThemePreference = Field(..., description="light | dark | system")


@router.get("/theme", response_model=ThemePreferenceResponse)
async def get_theme_preference(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Get the current user's theme preference."""
    if not settings.dark_mode_enabled:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dark mode is not enabled in this environment.",
        )
    return ThemePreferenceResponse(theme_preference=current_user.theme_preference)


@router.put("/theme", response_model=ThemePreferenceResponse)
async def put_theme_preference(
    payload: ThemePreferenceUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Update the current user's theme preference."""
    if not settings.dark_mode_enabled:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dark mode is not enabled in this environment.",
        )
    current_user.theme_preference = payload.theme_preference
    db.commit()
    db.refresh(current_user)
    return ThemePreferenceResponse(theme_preference=current_user.theme_preference)
