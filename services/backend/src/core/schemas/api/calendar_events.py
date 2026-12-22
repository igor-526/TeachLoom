from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarEventCard(BaseSchema):
    """Карточка разового занятия; имена ученика и группы клиент берёт из их справочников."""

    id: UUID = Field(default=..., description="Идентификатор занятия")
    status_id: UUID | None = Field(default=..., description="Идентификатор статуса, null для занятия без статуса")
    workspace_id: UUID = Field(default=..., description="Идентификатор воркспейса занятия")
    student_id: UUID | None = Field(default=..., description="Идентификатор ученика; null — занятие с группой")
    group_id: UUID | None = Field(
        default=...,
        description="Идентификатор группы учеников; null — занятие с учеником",
    )
    starts_at: datetime = Field(default=..., description="Начало занятия в UTC (ISO 8601 с суффиксом Z)")
    ends_at: datetime = Field(default=..., description="Окончание занятия в UTC (ISO 8601 с суффиксом Z)")


class CalendarEventCreateRequest(BaseSchema):
    """Запрос на создание разового занятия ровно с одним учеником или одной группой."""

    student_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённого ученика; null или отсутствие — занятие с группой",
    )
    group_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённой группы; null или отсутствие — занятие с учеником",
    )
    starts_at: datetime = Field(default=..., description="Начало занятия, ISO 8601 с часовым поясом")
    ends_at: datetime = Field(
        default=...,
        description="Окончание занятия, ISO 8601 с часовым поясом: позже начала, не дальше 24 часов от него",
    )


class CalendarEventTimeRequest(BaseSchema):
    """Запрос на замену начала и окончания занятия; участник и воркспейс не меняются."""

    starts_at: datetime = Field(default=..., description="Новое начало занятия, ISO 8601 с часовым поясом")
    ends_at: datetime = Field(
        default=...,
        description="Новое окончание занятия, ISO 8601 с часовым поясом: позже начала, не дальше 24 часов от него",
    )


class CalendarEventDeleteResponse(BaseSchema):
    """Ответ об успешном мягком удалении занятия."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления занятия")


class CalendarEventStatusRequest(BaseSchema):
    """Выбор статуса для конкретного занятия расписания."""

    status_id: UUID | None = Field(default=..., description="Идентификатор статуса, явный null для снятия")
