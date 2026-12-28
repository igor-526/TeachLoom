import re
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BeforeValidator, Field

from core.entities.calendar_event import CALENDAR_EVENT_COMMENT_MAX_LENGTH
from core.schemas.baseschema import BaseSchema


def _require_calendar_datetime(value: object) -> datetime | str:
    if isinstance(value, datetime):
        return value
    # Дата в начале исключает Unix timestamp, остальной формат проверяет Pydantic.
    if isinstance(value, str) and re.match(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return value
    raise ValueError("Ожидается время ISO 8601")


CalendarDateTime = Annotated[datetime, BeforeValidator(_require_calendar_datetime)]


class CalendarEventCard(BaseSchema):
    """Карточка разового занятия; имена ученика и группы клиент берёт из их справочников."""

    id: UUID = Field(default=..., description="Идентификатор занятия")
    status_id: UUID | None = Field(default=..., description="Идентификатор статуса, null для занятия без статуса")
    comment: str | None = Field(
        default=..., max_length=CALENDAR_EVENT_COMMENT_MAX_LENGTH, description="Комментарий занятия или null"
    )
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

    status_id: UUID | None = Field(default=None, description="Идентификатор статуса или null")
    comment: str | None = Field(
        default=None,
        max_length=CALENDAR_EVENT_COMMENT_MAX_LENGTH,
        description="Текст с переносами; пустая строка и null означают отсутствие комментария",
    )
    student_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённого ученика; null или отсутствие — занятие с группой",
    )
    group_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённой группы; null или отсутствие — занятие с учеником",
    )
    starts_at: CalendarDateTime = Field(default=..., description="Начало занятия, ISO 8601 с часовым поясом")
    ends_at: CalendarDateTime = Field(
        default=...,
        description="Окончание занятия, ISO 8601 с часовым поясом: позже начала, не дальше 24 часов от него",
    )


class CalendarEventUpdateRequest(BaseSchema):
    """Частичная правка занятия. Пропущенные поля сохраняются."""

    workspace_id: UUID | None = Field(
        default=None, description="Идентификатор целевого воркспейса; явный null недопустим"
    )
    student_id: UUID | None = Field(
        default=None, description="UUID активного ученика, который заменяет прежнего участника"
    )
    group_id: UUID | None = Field(
        default=None, description="UUID активной группы, которая заменяет прежнего участника"
    )
    starts_at: CalendarDateTime | None = Field(
        default=None, description="Новое начало, ISO 8601 с часовым поясом; явный null недопустим"
    )
    ends_at: CalendarDateTime | None = Field(
        default=None, description="Новое окончание, ISO 8601 с часовым поясом; явный null недопустим"
    )
    status_id: UUID | None = Field(default=None, description="Идентификатор нового статуса, явный null снимает статус")
    comment: str | None = Field(
        default=None,
        max_length=CALENDAR_EVENT_COMMENT_MAX_LENGTH,
        description="Новое примечание с переносами строк; явный null или пустая строка очищают комментарий",
    )


class CalendarEventTimeRequest(BaseSchema):
    """Запрос на замену начала и окончания занятия; участник и воркспейс не меняются."""

    starts_at: CalendarDateTime = Field(default=..., description="Новое начало занятия, ISO 8601 с часовым поясом")
    ends_at: CalendarDateTime = Field(
        default=...,
        description="Новое окончание занятия, ISO 8601 с часовым поясом: позже начала, не дальше 24 часов от него",
    )


class CalendarEventDeleteResponse(BaseSchema):
    """Ответ об успешном мягком удалении занятия."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления занятия")


class CalendarEventStatusRequest(BaseSchema):
    """Выбор статуса для конкретного занятия расписания."""

    status_id: UUID | None = Field(default=..., description="Идентификатор статуса, явный null для снятия")


class CalendarEventDetailsRequest(CalendarEventStatusRequest):
    """Одновременная замена статуса и комментария занятия."""

    comment: str | None = Field(
        default=...,
        max_length=CALENDAR_EVENT_COMMENT_MAX_LENGTH,
        description="Текст с переносами; пустая строка и null очищают комментарий",
    )
