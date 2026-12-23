"""
FastAPI Authentication & Profile Router for RoadSense AI.
Implements JWT access tokens, HttpOnly rotating refresh cookies,
double-submit CSRF validation, and profile management.
"""

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from ..core.config import settings
from ..services.auth_service import auth_service, VALID_ROLES

auth_router = APIRouter()
security = HTTPBearer(auto_error=False)

REFRESH_COOKIE_NAME = "rs_refresh"
CSRF_COOKIE_NAME = "rs_csrf"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=180)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="citizen")
    organization: Optional[str] = Field(default="", max_length=120)
    badge_or_vehicle: Optional[str] = Field(default="", max_length=60)
    phone: Optional[str] = Field(default="", max_length=32)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)


class UserPublic(BaseModel):
    id: str
    full_name: str
    email: str
    role: str
    organization: str
    badge_or_vehicle: str
    phone: str
    preferred_junction: str
    avatar_initials: str
    created_at: str
    last_login_at: Optional[str] = None


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserPublic


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    organization: Optional[str] = Field(default=None, max_length=120)
    badge_or_vehicle: Optional[str] = Field(default=None, max_length=60)
    phone: Optional[str] = Field(default=None, max_length=32)
    preferred_junction: Optional[str] = Field(default=None, max_length=60)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class SessionActivityItem(BaseModel):
    jti: str
    created_at: str
    expires_at: str
    revoked: bool
    user_agent: str


class ProfileActivityResponse(BaseModel):
    active_session_count: int
    last_login_at: Optional[str] = None
    sessions: List[SessionActivityItem]


def _set_auth_cookies(response: Response, refresh_token: str, csrf_token: str):
    max_age = settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=max_age,
        path="/",
    )


def _clear_auth_cookies(response: Response):
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/")
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/")


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = auth_service.verify_access_token(credentials.credentials)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = auth_service.get_user_public(payload["sub"])
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: str):
    """Reusable FastAPI dependency enforcing backend RBAC."""
    def dependency(current_user: dict = Depends(get_current_user)) -> dict:
        if current_user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions for this resource",
            )
        return current_user
    return dependency


@auth_router.post("/auth/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def register(req: RegisterRequest, request: Request, response: Response):
    if "@" not in req.email or "." not in req.email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Please enter a valid email address")
    if req.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail="Invalid role specified")
    if req.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot be self-registered",
        )
    effective_role = "citizen" if settings.ENV not in ("development", "test") else req.role

    try:
        user = auth_service.register_user(
            full_name=req.full_name,
            email=req.email,
            password=req.password,
            role=effective_role,
            organization=req.organization or "",
            badge_or_vehicle=req.badge_or_vehicle or "",
            phone=req.phone or "",
        )
    except ValueError as exc:
        if str(exc) == "EMAIL_EXISTS":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
        raise

    ua = request.headers.get("user-agent", "")
    raw_refresh, csrf_token, _ = auth_service.create_refresh_session(user["id"], user_agent=ua)
    _set_auth_cookies(response, raw_refresh, csrf_token)
    access_token = auth_service.create_access_token(user)
    return AuthTokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserPublic(**user),
    )


@auth_router.post("/auth/login", response_model=AuthTokenResponse)
async def login(req: LoginRequest, request: Request, response: Response):
    user = auth_service.authenticate_user(req.email, req.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    ua = request.headers.get("user-agent", "")
    raw_refresh, csrf_token, _ = auth_service.create_refresh_session(user["id"], user_agent=ua)
    _set_auth_cookies(response, raw_refresh, csrf_token)
    access_token = auth_service.create_access_token(user)
    return AuthTokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserPublic(**user),
    )


@auth_router.post("/auth/refresh", response_model=AuthTokenResponse)
async def refresh_session(request: Request, response: Response):
    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
    csrf_header = request.headers.get("x-csrf-token")
    if not auth_service.verify_csrf(csrf_cookie, csrf_header):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid or missing CSRF token")

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh session missing")

    ua = request.headers.get("user-agent", "")
    outcome, user, new_refresh, new_csrf = auth_service.rotate_refresh_session(raw_refresh, user_agent=ua)
    if outcome != "OK" or not user or not new_refresh or not new_csrf:
        _clear_auth_cookies(response)
        detail = "Session invalidated due to token reuse" if outcome == "REPLAY" else "Invalid or expired refresh session"
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)

    _set_auth_cookies(response, new_refresh, new_csrf)
    access_token = auth_service.create_access_token(user)
    return AuthTokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserPublic(**user),
    )


@auth_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
    csrf_header = request.headers.get("x-csrf-token")
    if not auth_service.verify_csrf(csrf_cookie, csrf_header):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid or missing CSRF token")

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    auth_service.revoke_refresh_token(raw_refresh)
    _clear_auth_cookies(response)
    return {"status": "logged_out"}


@auth_router.get("/auth/me", response_model=UserPublic)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserPublic(**current_user)


@auth_router.patch("/profile/me", response_model=UserPublic)
async def update_profile_me(
    req: ProfileUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    allowed_junctions = {"hyd-cyber-towers", "hyd-jubilee-checkpost"}
    if req.preferred_junction is not None and req.preferred_junction not in allowed_junctions:
        raise HTTPException(status_code=422, detail="Unsupported preferred_junction value")

    updated = auth_service.update_user_profile(
        current_user["id"],
        req.model_dump(exclude_none=True),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return UserPublic(**updated)


@auth_router.get("/profile/activity", response_model=ProfileActivityResponse)
async def get_profile_activity(current_user: dict = Depends(get_current_user)):
    activity = auth_service.get_user_activity(current_user["id"])
    return ProfileActivityResponse(**activity)


@auth_router.post("/profile/change-password")
async def change_password(
    req: ChangePasswordRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    current_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    outcome = auth_service.change_password(
        user_id=current_user["id"],
        current_password=req.current_password,
        new_password=req.new_password,
        current_raw_refresh=current_refresh,
    )
    if outcome == "INVALID_CURRENT":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect")
    if outcome == "WEAK_PASSWORD":
        raise HTTPException(status_code=422, detail="New password must be at least 8 characters")
    if outcome != "OK":
        raise HTTPException(status_code=404, detail="User not found")
    return {"status": "password_updated", "message": "Password changed and other sessions revoked"}


# ----------------- ROLE-PROTECTED PORTAL ENDPOINTS -----------------

class RoleUpdateRequest(BaseModel):
    role: str


@auth_router.get("/citizen/summary")
async def get_citizen_summary(current_user: dict = Depends(require_roles("citizen", "admin"))):
    return {
        "role": current_user["role"],
        "preferred_junction": current_user["preferred_junction"],
        "vehicle_plate": current_user.get("badge_or_vehicle") or "Not configured",
        "advisory_status": "Green-Wave Active",
        "pending_challans": 0,
    }


@auth_router.get("/operator/overview")
async def get_operator_overview(current_user: dict = Depends(require_roles("operator", "admin"))):
    return {
        "role": current_user["role"],
        "active_junction": current_user["preferred_junction"],
        "signal_mode": "AI_ADAPTIVE",
        "monitored_arms": ["NORTH", "SOUTH", "EAST", "WEST"],
        "evp_ready": True,
    }


@auth_router.get("/inspector/violations")
async def get_inspector_violations(current_user: dict = Depends(require_roles("officer", "admin"))):
    return {
        "role": current_user["role"],
        "jurisdiction": current_user.get("organization") or "Cyberabad Traffic Police",
        "badge": current_user.get("badge_or_vehicle") or "TPS-VERIFIED",
        "enforcement_queue_count": 9,
        "anpr_cameras_online": 12,
    }


@auth_router.get("/admin/users", response_model=List[UserPublic])
async def admin_list_users(current_user: dict = Depends(require_roles("admin"))):
    rows = auth_service.db.list_all_users()
    return [UserPublic(**r) for r in rows]


@auth_router.patch("/admin/users/{user_id}/role", response_model=UserPublic)
async def admin_update_user_role(
    user_id: str,
    req: RoleUpdateRequest,
    current_user: dict = Depends(require_roles("admin")),
):
    if req.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail="Invalid role")
    updated = auth_service.db.update_user_role(user_id, req.role)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return UserPublic(**updated)


@auth_router.get("/admin/audit")
async def admin_system_audit(current_user: dict = Depends(require_roles("admin"))):
    users = auth_service.db.list_all_users()
    active_sessions = auth_service.db.count_active_sessions_all()
    return {
        "total_users": len(users),
        "active_sessions": active_sessions,
        "environment": settings.ENV,
        "jwt_issuer": settings.JWT_ISSUER,
    }
