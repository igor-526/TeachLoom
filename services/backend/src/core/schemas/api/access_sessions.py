from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class AccessSessionPingResponse(BaseSchema):
    """Ответ на пинг присутствия ученика в презентации."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешной обработки пинга")


class AccessSessionResponse(BaseSchema):
    """Сессия просмотра презентации учеником для диаграммы статистики."""

    id: UUID = Field(default=..., description="UUID сессии просмотра (значение cookie tl_session)")
    started_at: datetime = Field(default=..., description="Момент первого пинга сессии (UTC)")
    last_seen_at: datetime = Field(default=..., description="Момент последнего пинга сессии (UTC)")
    duration_seconds: int = Field(
        default=..., description="Длительность сессии в целых секундах: последний пинг минус начало"
    )
    first_ip: str | None = Field(default=..., description="IP-адрес первого пинга; null, если адрес не определён")
    last_ip: str | None = Field(default=..., description="IP-адрес последнего пинга; null, если адрес не определён")
    user_agent: str | None = Field(default=..., description="User-Agent браузера ученика; null, если не передан")
    ping_count: int = Field(default=..., description="Количество принятых пингов сессии")


class ProjectAccessSessionsResponse(BaseSchema):
    """Ссылка доступа проекта любого статуса с её сессиями просмотра за выбранный период."""

    access_id: UUID = Field(default=..., description="Идентификатор ссылки доступа")
    access_name: str | None = Field(
        default=..., description="Наименование ссылки из записи доступа; null, если наименование не задано"
    )
    access_created_at: datetime = Field(default=..., description="Момент выдачи ссылки доступа (UTC)")
    sessions: list[AccessSessionResponse] = Field(
        default=..., description="Сессии ссылки, пересекающие период, по возрастанию начала"
    )
