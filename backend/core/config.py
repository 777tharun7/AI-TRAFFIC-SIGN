"""
Application Configuration Settings for RoadSense AI.
"""

import os
import secrets
from pydantic import BaseModel

_ENV = os.getenv("ENV", os.getenv("ROADSENSE_ENV", "development")).lower()
_RAW_JWT_SECRET = os.getenv("JWT_SECRET", "").strip()

if not _RAW_JWT_SECRET:
    if _ENV not in ("development", "test"):
        raise RuntimeError(
            "JWT_SECRET environment variable must be set when ENV is not 'development' or 'test'."
        )
    _RAW_JWT_SECRET = secrets.token_urlsafe(32)


class Settings(BaseModel):
    PROJECT_NAME: str = "RoadSense AI"
    PROJECT_TAGLINE: str = "Predictive Road Intelligence for Connected Vehicles"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    ENV: str = _ENV

    # Server Settings
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", 8000))
    DEBUG: bool = os.getenv("DEBUG", "True").lower() == "true"

    # Primary Demo City
    PRIMARY_CITY: str = "HYDERABAD"
    DEFAULT_LAT: float = 17.44887  # Cyber Towers X Road
    DEFAULT_LON: float = 78.38103

    # Heading & Distance Geofence Defaults
    HEADING_TOLERANCE_DEG: float = 30.0
    DEFAULT_ACTIVATION_RADIUS_M: float = 250.0
    DEFAULT_TRIGGER_DISTANCE_M: float = 50.0
    DEFAULT_EXPIRY_DISTANCE_M: float = 60.0

    # Security & Auth
    JWT_SECRET: str = _RAW_JWT_SECRET
    JWT_ISSUER: str = os.getenv("JWT_ISSUER", "roadsense-ai")
    JWT_AUDIENCE: str = os.getenv("JWT_AUDIENCE", "roadsense-web")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 20))
    REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", 7))
    COOKIE_SECURE: bool = os.getenv("COOKIE_SECURE", "false").lower() == "true"

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./roadsense.db")
    AUTH_DB_PATH: str = os.getenv("AUTH_DB_PATH", "roadsense_auth.db")

    # Model Weights
    MODEL_PATH: str = os.getenv("MODEL_PATH", "models/traffic_sign_v1.pt")

    # Explicit CORS Origins (no wildcard with credentials)
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]


settings = Settings()
