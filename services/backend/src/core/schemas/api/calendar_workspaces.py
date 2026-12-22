from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarWorkspaceCard(BaseSchema):
    """Карточка воркспейса расписания для селектора."""

    id: UUID = Field(default=..., description="Идентификатор воркспейса")
    name: str = Field(
        default=...,
        description="Наименование воркспейса, уникальное среди активных без учёта регистра и различия «ё»/«е»",
    )
    is_main: bool = Field(
        default=...,
        description="true — основной воркспейс: его нельзя переименовать или удалить",
    )


class CalendarWorkspaceWriteRequest(BaseSchema):
    """Запрос на создание воркспейса или замену его наименования."""

    name: str = Field(
        default=...,
        description="Наименование: после обрезки пробелов от 1 до 100 символов, уникальное среди активных",
    )


class CalendarWorkspaceDeleteResponse(BaseSchema):
    """Ответ об успешном мягком удалении воркспейса вместе с его занятиями."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления воркспейса")
