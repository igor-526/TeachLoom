from datetime import datetime
from uuid import UUID

from pydantic import Field

from .base import Entity


class AccessSession(Entity):
    """Доменная сущность сессии просмотра презентации учеником по ссылке доступа."""

    project_access_id: UUID = Field(
        default=..., description="Идентификатор ссылки доступа; наименование берётся из самой ссылки"
    )
    started_at: datetime = Field(default=..., description="Момент первого пинга сессии (UTC)")
    last_seen_at: datetime = Field(default=..., description="Момент последнего пинга сессии (UTC)")
    first_ip: str | None = Field(
        default=None, description="IP-адрес первого пинга; null, если nginx не передал корректный адрес"
    )
    last_ip: str | None = Field(
        default=None, description="IP-адрес последнего пинга; null, если корректный адрес ни разу не передавался"
    )
    user_agent: str | None = Field(
        default=None, description="User-Agent браузера (не длиннее 512 символов); null, если не передан"
    )
    ping_count: int = Field(default=1, description="Количество принятых пингов сессии")
