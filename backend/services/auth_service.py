"""
Production-Grade Authentication & Profile Service for RoadSense AI.
Implements:
- Argon2id password hashing via pwdlib.PasswordHash.recommended()
- Short-lived JWT access tokens (HS256 with iss/aud/exp validation)
- Opaque random refresh tokens hashed at rest (SHA-256)
- Transactional refresh-token rotation & replay detection
- Development-only local demo persona seeding
"""

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, Tuple, List

import jwt
from pwdlib import PasswordHash

from ..core.config import settings
from ..database.auth_db import AuthDatabase

password_hasher = PasswordHash.recommended()

VALID_ROLES = ("operator", "officer", "citizen", "admin")

DEMO_PERSONA_CREDENTIALS = [
    {
        "id": "op-001",
        "full_name": "Dr. P. Venkatesh",
        "email": "operator@roadsense-ai.local",
        "password": "Operator@2026!",
        "role": "operator",
        "organization": "Hyderabad ATCS Operations Center",
        "badge_or_vehicle": "TOC-DIR-04",
        "phone": "+91 98480 22001",
        "preferred_junction": "hyd-cyber-towers",
    },
    {
        "id": "off-001",
        "full_name": "Insp. K. Sridhar, TPS",
        "email": "officer@roadsense-ai.local",
        "password": "Officer@2026!",
        "role": "officer",
        "organization": "Cyberabad Traffic Police (Div II)",
        "badge_or_vehicle": "TS-HYD-7701",
        "phone": "+91 98480 99991",
        "preferred_junction": "hyd-cyber-towers",
    },
    {
        "id": "cit-001",
        "full_name": "Devanboina Tharun",
        "email": "citizen@roadsense-ai.local",
        "password": "Citizen@2026!",
        "role": "citizen",
        "organization": "Registered Motorist",
        "badge_or_vehicle": "TG09EA4412",
        "phone": "+91 98480 12345",
        "preferred_junction": "hyd-cyber-towers",
    },
    {
        "id": "adm-001",
        "full_name": "System Administrator",
        "email": "admin@roadsense-ai.local",
        "password": "Admin@2026!",
        "role": "admin",
        "organization": "Telangana Road Intelligence Grid",
        "badge_or_vehicle": "SYS-ADM-01",
        "phone": "+91 98480 00000",
        "preferred_junction": "hyd-jubilee-checkpost",
    },
]


def compute_initials(full_name: str) -> str:
    parts = [p.strip() for p in full_name.split() if p.strip()]
    if not parts:
        return "RS"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def to_public_user(row: Dict[str, Any]) -> Dict[str, Any]:
    """Strips password_hash and returns safe public user fields."""
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "organization": row.get("organization", "") or "",
        "badge_or_vehicle": row.get("badge_or_vehicle", "") or "",
        "phone": row.get("phone", "") or "",
        "preferred_junction": row.get("preferred_junction", "hyd-cyber-towers") or "hyd-cyber-towers",
        "avatar_initials": row.get("avatar_initials", compute_initials(row["full_name"])),
        "created_at": row["created_at"],
        "last_login_at": row.get("last_login_at"),
    }


class AuthService:
    def __init__(self, db_path: Optional[str] = None):
        self.db = AuthDatabase(db_path or settings.AUTH_DB_PATH)
        if settings.ENV in ("development", "test"):
            self.seed_dev_personas()

    def seed_dev_personas(self):
        """Seed local development demo accounts if not already present."""
        if settings.ENV not in ("development", "test"):
            return
        now = datetime.now(timezone.utc).isoformat()
        for p in DEMO_PERSONA_CREDENTIALS:
            existing = self.db.get_user_by_email(p["email"])
            if not existing:
                self.db.create_user(
                    {
                        "id": p["id"],
                        "full_name": p["full_name"],
                        "email": p["email"],
                        "password_hash": self.hash_password(p["password"]),
                        "role": p["role"],
                        "organization": p["organization"],
                        "badge_or_vehicle": p["badge_or_vehicle"],
                        "phone": p["phone"],
                        "preferred_junction": p["preferred_junction"],
                        "avatar_initials": compute_initials(p["full_name"]),
                        "created_at": now,
                        "last_login_at": None,
                    }
                )

    @staticmethod
    def hash_password(plain_password: str) -> str:
        return password_hasher.hash(plain_password)

    @staticmethod
    def verify_password(plain_password: str, password_hash: str) -> bool:
        try:
            return password_hasher.verify(plain_password, password_hash)
        except Exception:
            return False

    @staticmethod
    def verify_csrf(cookie_val: Optional[str], header_val: Optional[str]) -> bool:
        if not cookie_val or not header_val:
            return False
        return hmac.compare_digest(cookie_val, header_val)

    def register_user(
        self,
        full_name: str,
        email: str,
        password: str,
        role: str = "citizen",
        organization: str = "",
        badge_or_vehicle: str = "",
        phone: str = "",
    ) -> Dict[str, Any]:
        norm_email = email.strip().lower()
        if self.db.get_user_by_email(norm_email):
            raise ValueError("EMAIL_EXISTS")

        safe_role = role if role in VALID_ROLES else "citizen"
        # In production, only citizen self-registration is permitted
        if settings.ENV not in ("development", "test") and safe_role != "citizen":
            safe_role = "citizen"

        now = datetime.now(timezone.utc).isoformat()
        user_row = self.db.create_user(
            {
                "id": f"usr-{uuid.uuid4().hex[:12]}",
                "full_name": full_name.strip(),
                "email": norm_email,
                "password_hash": self.hash_password(password),
                "role": safe_role,
                "organization": organization.strip(),
                "badge_or_vehicle": badge_or_vehicle.strip(),
                "phone": phone.strip(),
                "preferred_junction": "hyd-cyber-towers",
                "avatar_initials": compute_initials(full_name),
                "created_at": now,
                "last_login_at": now,
            }
        )
        return to_public_user(user_row)

    def authenticate_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        user = self.db.get_user_by_email(email)
        if not user:
            return None
        if not self.verify_password(password, user["password_hash"]):
            return None
        now = datetime.now(timezone.utc).isoformat()
        self.db.update_last_login(user["id"], now)
        user["last_login_at"] = now
        return to_public_user(user)

    def create_access_token(self, user: Dict[str, Any]) -> str:
        now = datetime.now(timezone.utc)
        exp = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        payload = {
            "sub": user["id"],
            "email": user["email"],
            "role": user["role"],
            "iss": settings.JWT_ISSUER,
            "aud": settings.JWT_AUDIENCE,
            "iat": int(now.timestamp()),
            "exp": int(exp.timestamp()),
            "jti": str(uuid.uuid4()),
        }
        return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")

    def verify_access_token(self, token: str) -> Optional[Dict[str, Any]]:
        try:
            payload = jwt.decode(
                token,
                settings.JWT_SECRET,
                algorithms=["HS256"],
                issuer=settings.JWT_ISSUER,
                audience=settings.JWT_AUDIENCE,
                options={"require": ["exp", "iss", "aud"]},
            )
            return payload
        except jwt.InvalidTokenError:
            return None

    def create_refresh_session(self, user_id: str, user_agent: str = "") -> Tuple[str, str, str]:
        """Returns (raw_refresh_token, csrf_token, jti)."""
        raw_refresh = secrets.token_urlsafe(48)
        csrf_token = secrets.token_urlsafe(32)
        jti = uuid.uuid4().hex
        now = datetime.now(timezone.utc)
        expires = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

        self.db.create_refresh_session(
            {
                "jti": jti,
                "user_id": user_id,
                "token_hash": hash_refresh_token(raw_refresh),
                "expires_at": expires.isoformat(),
                "user_agent": user_agent[:240],
                "created_at": now.isoformat(),
            }
        )
        return raw_refresh, csrf_token, jti

    def rotate_refresh_session(
        self, raw_refresh: str, user_agent: str = ""
    ) -> Tuple[str, Optional[Dict[str, Any]], Optional[str], Optional[str]]:
        """
        Validates and rotates refresh token atomically.
        Returns (status, user_public, new_raw_refresh, new_csrf_token)
        status: 'OK' | 'INVALID' | 'EXPIRED' | 'REPLAY'
        """
        token_hash = hash_refresh_token(raw_refresh)
        session = self.db.get_session_by_token_hash(token_hash)
        if not session:
            return "INVALID", None, None, None

        exp_dt = datetime.fromisoformat(session["expires_at"])
        if exp_dt <= datetime.now(timezone.utc):
            return "EXPIRED", None, None, None

        new_raw_refresh = secrets.token_urlsafe(48)
        new_csrf = secrets.token_urlsafe(32)
        new_jti = uuid.uuid4().hex
        now = datetime.now(timezone.utc)
        new_expires = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

        outcome = self.db.rotate_session_atomic(
            old_jti=session["jti"],
            user_id=session["user_id"],
            new_session={
                "jti": new_jti,
                "token_hash": hash_refresh_token(new_raw_refresh),
                "expires_at": new_expires.isoformat(),
                "user_agent": user_agent[:240],
                "created_at": now.isoformat(),
            },
        )
        if outcome != "OK":
            return outcome, None, None, None

        user_row = self.db.get_user_by_id(session["user_id"])
        if not user_row:
            return "INVALID", None, None, None

        return "OK", to_public_user(user_row), new_raw_refresh, new_csrf

    def revoke_refresh_token(self, raw_refresh: Optional[str]):
        if raw_refresh:
            self.db.revoke_session_by_token_hash(hash_refresh_token(raw_refresh))

    def get_user_public(self, user_id: str) -> Optional[Dict[str, Any]]:
        row = self.db.get_user_by_id(user_id)
        return to_public_user(row) if row else None

    def update_user_profile(self, user_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if "full_name" in fields and fields["full_name"]:
            fields["avatar_initials"] = compute_initials(fields["full_name"])
        row = self.db.update_profile(user_id, fields)
        return to_public_user(row) if row else None

    def get_user_activity(self, user_id: str) -> Dict[str, Any]:
        sessions = self.db.list_user_sessions(user_id, limit=12)
        now = datetime.now(timezone.utc)
        active_count = sum(
            1
            for s in sessions
            if s["revoked"] == 0 and datetime.fromisoformat(s["expires_at"]) > now
        )
        user = self.db.get_user_by_id(user_id)
        return {
            "active_session_count": active_count,
            "last_login_at": user.get("last_login_at") if user else None,
            "sessions": [
                {
                    "jti": s["jti"][:8],
                    "created_at": s["created_at"],
                    "expires_at": s["expires_at"],
                    "revoked": bool(s["revoked"]),
                    "user_agent": s.get("user_agent") or "Browser Client",
                }
                for s in sessions
            ],
        }

    def change_password(
        self,
        user_id: str,
        current_password: str,
        new_password: str,
        current_raw_refresh: Optional[str] = None,
    ) -> str:
        user = self.db.get_user_by_id(user_id)
        if not user:
            return "NOT_FOUND"
        if not self.verify_password(current_password, user["password_hash"]):
            return "INVALID_CURRENT"
        if len(new_password) < 8:
            return "WEAK_PASSWORD"

        keep_jti: Optional[str] = None
        if current_raw_refresh:
            sess = self.db.get_session_by_token_hash(hash_refresh_token(current_raw_refresh))
            if sess and sess["user_id"] == user_id and sess["revoked"] == 0:
                keep_jti = sess["jti"]

        new_hash = self.hash_password(new_password)
        self.db.update_password_and_revoke_others(user_id, new_hash, keep_jti=keep_jti)
        return "OK"


auth_service = AuthService()
