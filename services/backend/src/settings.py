import json
from functools import cached_property
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from utils.security import is_valid_password_hash

DEFAULT_CORS_ORIGINS = [
    "http://localhost:3401",
    "http://127.0.0.1:3401",
    "http://localhost:3400",
    "http://127.0.0.1:3400",
]

WEAK_SECRET_KEYS = frozenset(
    {
        "",
        "app",
        "changeme",
        "secret",
        "your-secret-key",
        "<generate-a-random-jwt-secret>",
    }
)


class ProjectsSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="PROJECTS_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )
    path: Path = Field(default=Path("/srv/PresentationMaster/output"))

    @field_validator("path")
    @classmethod
    def absolute_path(cls, value: Path) -> Path:
        if not value.is_absolute():
            raise ValueError("PROJECTS_PATH должен быть абсолютным")
        return value


class ProjectAccessSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    presentations_base_url: str = Field(
        default="http://127.0.0.1:8480",
        alias="PRESENTATIONS_BASE_URL",
    )
    teacher_ticket_ttl_seconds: int = Field(
        default=60,
        alias="TEACHER_TICKET_TTL_SECONDS",
        ge=10,
        le=600,
    )
    # Нижняя граница оставляет запас к интервалу пинга heartbeat (60 с).
    access_session_ttl_minutes: int = Field(
        default=30,
        alias="ACCESS_SESSION_TTL_MINUTES",
        ge=5,
        le=1440,
    )

    @field_validator("presentations_base_url")
    @classmethod
    def validate_presentations_base_url(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("PRESENTATIONS_BASE_URL не может быть пустым")
        parsed = urlsplit(stripped)
        if parsed.scheme not in ("http", "https") or not parsed.netloc or not parsed.hostname:
            raise ValueError("PRESENTATIONS_BASE_URL должен начинаться с http:// или https:// и содержать хост")
        return stripped.rstrip("/")


class AuthSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    teacher_password_hash: SecretStr | None = Field(default=None, alias="TEACHER_PASSWORD_HASH")
    secret_key: SecretStr = Field(default=SecretStr(""), alias="SECRET_KEY")
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    access_token_expires_in_minutes: int = Field(default=15, alias="ACCESS_TOKEN_EXPIRES_IN_MINUTES", ge=1)
    refresh_token_expires_in_days: int = Field(default=7, alias="REFRESH_TOKEN_EXPIRES_IN_DAYS", ge=1)
    cookie_secure: bool | None = Field(default=None, alias="AUTH_COOKIE_SECURE")
    environment: str = Field(default="development", alias="ENVIRONMENT")

    @field_validator("teacher_password_hash", mode="before")
    @classmethod
    def normalize_teacher_password_hash(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, SecretStr):
            raw = value.get_secret_value().strip()
            return SecretStr(raw) if raw else None
        if isinstance(value, str):
            raw = value.strip()
            return raw or None
        return value

    @field_validator("cookie_secure", mode="before")
    @classmethod
    def normalize_cookie_secure(cls, value: object) -> object:
        # Пустая строка из .env (например AUTH_COOKIE_SECURE=) означает «использовать not DEBUG».
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @property
    def is_enabled(self) -> bool:
        return self.teacher_password_hash is not None

    @model_validator(mode="after")
    def validate_auth_configuration(self) -> AuthSettings:
        if not self.is_enabled:
            return self
        assert self.teacher_password_hash is not None
        if not is_valid_password_hash(self.teacher_password_hash.get_secret_value()):
            raise ValueError("TEACHER_PASSWORD_HASH имеет недопустимый формат pbkdf2-sha256")
        secret = self.secret_key.get_secret_value().strip()
        if not secret:
            raise ValueError("SECRET_KEY обязателен при включённой авторизации преподавателя")
        if self.environment.strip().lower() == "production" and secret.lower() in WEAK_SECRET_KEYS:
            raise ValueError("SECRET_KEY содержит небезопасное значение для production")
        if self.jwt_algorithm != "HS256":
            raise ValueError("JWT_ALGORITHM должен быть равен HS256")
        return self


class Settings(BaseSettings):
    environment: str = Field(default="development", alias="ENVIRONMENT")
    debug: bool = Field(default=True, alias="DEBUG")
    app_title: str = Field(default="TeachLoom", alias="APP_TITLE")
    seeding_enabled: bool = Field(
        default=True,
        alias="SEEDING_ENABLED",
        description="Применять справочные данные при старте",
    )

    sentry_enabled: bool = Field(default=False, alias="SENTRY_ENABLED")
    sentry_dsn: str = Field(default="", alias="SENTRY_DSN")
    sentry_environment: str = Field(default="development", alias="SENTRY_ENVIRONMENT")
    sentry_traces_sample_rate: float = Field(default=0.0, alias="SENTRY_TRACES_SAMPLE_RATE", ge=0.0, le=1.0)
    sentry_release: str | None = Field(default=None, alias="SENTRY_RELEASE")

    postgres_user: str = Field(default="app", alias="POSTGRES_USER")
    postgres_password: str = Field(default="app", alias="POSTGRES_PASSWORD")
    postgres_host: str = Field(default="localhost", alias="POSTGRES_HOST")
    postgres_port: int = Field(default=5432, alias="POSTGRES_PORT")
    postgres_db: str = Field(default="teachloom", alias="POSTGRES_DB")

    cors_origins: list[str] = Field(
        default_factory=lambda: list(DEFAULT_CORS_ORIGINS),
        alias="CORS_ORIGINS",
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> object:
        if value is None or value == "":
            return list(DEFAULT_CORS_ORIGINS)
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith(("[", "{")):
                parsed = json.loads(raw)
                if not isinstance(parsed, list):
                    raise ValueError("CORS_ORIGINS JSON must be a list of strings")
                return parsed
            return [item.strip() for item in raw.split(",") if item.strip()]
        return value

    @field_validator("cors_origins")
    @classmethod
    def reject_wildcard_cors_origins(cls, value: list[str]) -> list[str]:
        if any(origin.strip() == "*" for origin in value):
            raise ValueError("CORS_ORIGINS не может содержать wildcard '*'")
        return value

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @model_validator(mode="after")
    def validate_production_secrets(self) -> Settings:
        if self.sentry_enabled and not self.sentry_dsn:
            raise ValueError("SENTRY_DSN is required when SENTRY_ENABLED=true")
        return self

    @cached_property
    def database_url(self) -> str:
        return (
            f"postgresql+asyncpg://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )


settings = Settings()
projects_settings = ProjectsSettings()
project_access_settings = ProjectAccessSettings()
auth_settings = AuthSettings()
