from datetime import datetime

from pydantic import Field

from .base import Entity, TimeStampMixin


class ProjectAccess(Entity, TimeStampMixin):
    """Доменная сущность выданной ссылки доступа ученика к проекту."""

    project_name: str = Field(default=..., description="Имя каталога проекта, к которому выдан доступ")
    name: str | None = Field(
        default=None,
        description="Необязательное название доступа для преподавателя; null если не указано",
    )
    token: str = Field(default=..., description="Уникальный криптостойкий URL-safe токен доступа ученика")
    expires_at: datetime | None = Field(
        default=None,
        description="Момент окончания действия доступа (UTC); null для бессрочной ссылки",
    )
