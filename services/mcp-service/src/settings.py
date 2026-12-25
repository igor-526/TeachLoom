from pydantic import Field, HttpUrl, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Адрес backend и опции транспорта MCP и Sentry."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    backend_url: HttpUrl = Field(
        default=HttpUrl("http://backend-service:8000"), description="Адрес HTTP-сервера TeachLoom"
    )
    mcp_allowed_hosts: list[str] = Field(
        default_factory=lambda: ["localhost", "localhost:*", "127.0.0.1", "127.0.0.1:*", "[::1]", "[::1]:*"],
        description="Допустимые значения HTTP Host для MCP",
    )
    mcp_allowed_origins: list[str] = Field(
        default_factory=list, description="Допустимые значения HTTP Origin для клиентов MCP"
    )
    sentry_enabled: bool = Field(default=False, description="Разрешено ли отправлять диагностику в Sentry")
    sentry_dsn: SecretStr = Field(default=SecretStr(""), description="Адрес проекта Sentry")
    sentry_environment: str = Field(default="development", description="Имя окружения в Sentry")
    sentry_release: str | None = Field(default=None, description="Версия сервиса в Sentry, None без привязки к версии")
    sentry_traces_sample_rate: float = Field(
        default=0.0, ge=0, le=1, description="Доля отправляемых трассировок от 0 до 1"
    )
