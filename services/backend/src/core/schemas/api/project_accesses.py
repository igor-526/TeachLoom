from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CreateProjectAccessRequest(BaseSchema):
    """Запрос на создание ссылки доступа ученика к проекту."""

    name: str | None = Field(
        default=None,
        description=(
            "Необязательное наименование доступа для преподавателя; null или пустая строка сохраняются как null"
        ),
    )
    duration_hours: int | None = Field(
        default=None,
        description="Срок действия ссылки в часах (от 1 до 87600); null означает бессрочный доступ",
    )


class ProjectAccessResponse(BaseSchema):
    """Представление активной ссылки доступа ученика без раскрытия сырого поля token."""

    id: UUID = Field(default=..., description="Уникальный идентификатор выданной ссылки доступа")
    project_name: str = Field(default=..., description="Имя каталога проекта, к которому выдан доступ")
    name: str | None = Field(
        default=None,
        description="Наименование доступа для преподавателя; null если не задано",
    )
    url: str = Field(default=..., description="Готовая ссылка для передачи ученику, собранная backend")
    created_at: datetime = Field(default=..., description="Момент создания ссылки доступа (UTC)")
    expires_at: datetime | None = Field(
        default=None,
        description="Момент окончания действия ссылки (UTC); null для бессрочного доступа",
    )


class ProjectAccessActionResponse(BaseSchema):
    """Ответ об успешном выполнении операции над доступом к проекту."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного выполнения операции доступа")
