from typing import Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

WEAK_SECRETS = {"change-me", "secret", "changeme", "your-secret-key"}
MIN_SECRET_LENGTH = 32


class Settings(BaseSettings):
    database_url: str
    test_database_url: Optional[str] = None

    secret_key: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    tmdb_api_key: Optional[str] = None
    tmdb_language: str = "en-US"
    tmdb_region: str = "US"

    # run the daily job (series refresh, episode / premiere notifications) inside the web process;
    # meant for hosts without a cron, like Render's free plan
    run_scheduler: bool = False

    # Google Gemini for the film-taste portrait and the AI picks on Tonight; without a key both fall back to plain rules
    gemini_api_key: Optional[str] = None
    # pinned models: the "-latest" aliases point at the newest ones, which are often overloaded on the free tier
    gemini_model: str = "gemini-3.5-flash"
    gemini_fallback_model: Optional[str] = "gemini-3.5-flash-lite"  # tried when the main model is overloaded or slow
    ai_daily_portraits: int = 5
    ai_daily_tonight: int = 30

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @field_validator("database_url", "test_database_url")
    @classmethod
    def use_psycopg2_driver(cls, value):
        """Hosts hand out postgres:// or postgresql:// URLs; SQLAlchemy needs the driver named."""
        if value is None:
            return value
        value = value.strip()
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg2://" + value[len(prefix):]
        return value

    @field_validator("secret_key")
    @classmethod
    def secret_key_is_strong(cls, value):
        if value.strip().lower() in WEAK_SECRETS or len(value) < MIN_SECRET_LENGTH:
            raise ValueError(
                f"SECRET_KEY must be a random string of at least {MIN_SECRET_LENGTH} characters. "
                'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
            )
        return value


settings = Settings()
