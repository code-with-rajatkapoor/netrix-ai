import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.auth import create_access_token, get_current_user, get_password_hash, require_admin, verify_password
from app.core.config import get_settings
from app.core.database import get_db
from app.models.database import User, UserRole

settings = get_settings()
router = APIRouter(prefix="/auth", tags=["authentication"])

SYSTEM_USER_EMAIL = "system@netrix.local"
DEMO_USER_EMAIL = "demo@netrix.local"
NON_REGISTERED_EMAILS = (SYSTEM_USER_EMAIL, DEMO_USER_EMAIL)


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(default="", max_length=120)


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: str

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    email: str = None


def _user_response(user: User) -> UserResponse:
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name or "",
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at.isoformat(),
    )


def _normalized_email(email: str) -> str:
    return email.strip().lower()


def _find_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(func.lower(User.email) == _normalized_email(email)).first()


def ensure_role_bootstrap(db: Session) -> None:
    """Promote the earliest real account to admin when no admin exists.

    Older versions registered every self-signup as a viewer, which left
    deployments without an administrator. This keeps the first real user in
    control without counting the system owner or the shared demo account.
    """
    existing_admin = (
        db.query(User)
        .filter(
            User.role == UserRole.ADMIN,
            func.lower(User.email).notin_(NON_REGISTERED_EMAILS),
            User.is_active.is_(True),
        )
        .first()
    )
    if existing_admin is not None:
        return
    first_real = (
        db.query(User)
        .filter(func.lower(User.email).notin_(NON_REGISTERED_EMAILS))
        .order_by(User.created_at.asc())
        .first()
    )
    if first_real is not None:
        first_real.role = UserRole.ADMIN
        db.commit()
        db.refresh(first_real)


def _issue_token(user: User) -> dict:
    access_token_expires = timedelta(minutes=settings.access_token_expire_minutes)
    access_token = create_access_token(
        data={"sub": str(user.id)},
        expires_delta=access_token_expires,
    )
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, db: Session = Depends(get_db)):
    """Register a user.

    The first real account becomes an admin. Later self-registrations become
    analysts, so they can use every analysis feature and configure AI settings.
    Admins can change a user's role to viewer later.
    """
    email = _normalized_email(user_data.email)
    if _find_by_email(db, email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    ensure_role_bootstrap(db)
    real_user_count = (
        db.query(User)
        .filter(func.lower(User.email).notin_(NON_REGISTERED_EMAILS))
        .count()
    )
    role = UserRole.ADMIN if real_user_count == 0 else UserRole.ANALYST

    user = User(
        email=email,
        hashed_password=get_password_hash(user_data.password),
        full_name=user_data.full_name.strip(),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _user_response(user)


@router.post("/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Login and return access token."""
    user = _find_by_email(db, form_data.username)

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user",
        )

    user.last_login = datetime.now(timezone.utc)
    db.commit()
    return _issue_token(user)


@router.post("/demo", response_model=Token)
async def demo_login(db: Session = Depends(get_db)):
    """Sign in to the shared demo explorer account with one click.

    The demo account has analyst access so visitors can try imports and AI
    settings. It cannot manage users. The network data itself is loaded from
    the real demo network like any other account.
    """
    ensure_role_bootstrap(db)
    user = _find_by_email(db, DEMO_USER_EMAIL)
    if user is None:
        user = User(
            email=DEMO_USER_EMAIL,
            hashed_password=f"!{secrets.token_urlsafe(32)}",
            full_name="Demo Explorer",
            role=UserRole.ANALYST,
            is_active=True,
        )
        db.add(user)
    else:
        user.is_active = True
        user.role = UserRole.ANALYST
        user.full_name = user.full_name or "Demo Explorer"
    user.last_login = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return _issue_token(user)


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user info."""
    return _user_response(current_user)


@router.post("/create-admin", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_admin(user_data: UserCreate, db: Session = Depends(get_db)):
    """Create the first admin user (only works if no admin exists)."""
    admin_count = (
        db.query(User)
        .filter(User.role == UserRole.ADMIN, func.lower(User.email).notin_(NON_REGISTERED_EMAILS))
        .count()
    )
    if admin_count > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin already exists",
        )

    email = _normalized_email(user_data.email)
    if _find_by_email(db, email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = User(
        email=email,
        hashed_password=get_password_hash(user_data.password),
        full_name=user_data.full_name.strip(),
        role=UserRole.ADMIN,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _user_response(user)


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """List all real users (admin only)."""
    users = (
        db.query(User)
        .filter(func.lower(User.email).notin_(NON_REGISTERED_EMAILS))
        .order_by(User.created_at.asc())
        .all()
    )
    return [_user_response(u) for u in users]


def _find_user(db: Session, user_id: str):
    try:
        uid = uuid.UUID(str(user_id))
    except (ValueError, AttributeError, TypeError):
        return None
    return db.query(User).filter(User.id == uid).first()


@router.patch("/users/{user_id}/role")
async def update_user_role(
    user_id: str,
    role: UserRole,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Update user role (admin only)."""
    user = _find_user(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if _normalized_email(user.email) in NON_REGISTERED_EMAILS:
        raise HTTPException(status_code=400, detail="System and demo accounts cannot be changed")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot change your own role")

    user.role = role
    db.commit()
    return {"message": "Role updated", "user_id": user_id, "new_role": role.value}


@router.patch("/users/{user_id}/deactivate")
async def deactivate_user(
    user_id: str,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Deactivate user (admin only)."""
    user = _find_user(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if _normalized_email(user.email) in NON_REGISTERED_EMAILS:
        raise HTTPException(status_code=400, detail="System and demo accounts cannot be deactivated")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")

    user.is_active = False
    db.commit()
    return {"message": "User deactivated", "user_id": user_id}
