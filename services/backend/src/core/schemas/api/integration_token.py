from datetime import datetime
from typing import Literal

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class IntegrationTokenStatusResponse(BaseSchema):
    """Состояние токена интеграции преподавателя."""

    configured: bool = Field(default=..., description="Есть ли действующий токен интеграции")
    issued_at: datetime | None = Field(default=..., description="Время выпуска в UTC или None при отсутствии токена")


class IntegrationTokenIssueResponse(BaseSchema):
    """Результат выпуска или замены токена интеграции."""

    token: str = Field(default=..., repr=False, description="Секрет для доступа к API интеграций")
    issued_at: datetime = Field(default=..., description="Время выпуска токена в UTC")


class IntegrationMeResponse(BaseSchema):
    """Роль, подтверждённая токеном интеграции."""

    role: Literal["teacher"] = Field(default="teacher", description="Роль преподавателя текущего экземпляра")
