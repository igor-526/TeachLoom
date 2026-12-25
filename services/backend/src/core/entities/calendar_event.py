from datetime import UTC, datetime, timedelta
from typing import Self
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from core.exceptions import ClientError

from .base import Entity, SoftDeleteMixin, TimeStampMixin

CALENDAR_EVENT_MAX_DURATION = timedelta(hours=24)
CALENDAR_EVENT_COMMENT_MAX_LENGTH = 2047
TIMEZONE_REQUIRED_DETAIL = "Укажите время с часовым поясом"


def _to_utc(value: datetime) -> datetime:
    # Backend не знает пояса преподавателя, поэтому наивное время не угадывается, а отклоняется.
    if value.utcoffset() is None:
        raise ClientError(TIMEZONE_REQUIRED_DETAIL)
    return value.astimezone(UTC)


def _check_interval(starts_at: datetime, ends_at: datetime) -> None:
    if ends_at <= starts_at:
        raise ClientError("Окончание занятия должно быть позже начала")
    if ends_at - starts_at > CALENDAR_EVENT_MAX_DURATION:
        raise ClientError("Занятие не может длиться больше 24 часов")


class CalendarEvent(Entity, TimeStampMixin, SoftDeleteMixin):
    """Разовое занятие воркспейса ровно с одним учеником или одной группой; время хранится в UTC."""

    status_id: UUID | None = Field(default=None, description="Идентификатор статуса, null для занятия без статуса")
    comment: str | None = Field(default=None, description="Текст комментария; null — комментария нет")
    workspace_id: UUID = Field(default=..., description="Идентификатор воркспейса, которому принадлежит занятие")
    student_id: UUID | None = Field(
        default=None,
        description="Идентификатор ученика; null — занятие с группой",
    )
    group_id: UUID | None = Field(
        default=None,
        description="Идентификатор группы учеников; null — занятие с учеником",
    )
    starts_at: datetime = Field(default=..., description="Начало занятия в UTC")
    ends_at: datetime = Field(
        default=...,
        description="Окончание занятия в UTC: позже начала, не дальше 24 часов от него",
    )

    @field_validator("comment")
    @classmethod
    def normalize_comment(cls, value: str | None) -> str | None:
        if value is not None and len(value) > CALENDAR_EVENT_COMMENT_MAX_LENGTH:
            raise ClientError(f"Комментарий не должен превышать {CALENDAR_EVENT_COMMENT_MAX_LENGTH} символов")
        if value is not None and "\x00" in value:
            raise ClientError("Комментарий не должен содержать нулевой символ")
        return value or None

    @field_validator("starts_at", "ends_at")
    @classmethod
    def _normalize_time(cls, value: datetime) -> datetime:
        return _to_utc(value)

    @model_validator(mode="after")
    def _check_event(self) -> Self:
        if (self.student_id is None) == (self.group_id is None):
            raise ClientError("Укажите ученика или группу")
        _check_interval(self.starts_at, self.ends_at)
        return self

    @staticmethod
    def normalize_time(starts_at: datetime, ends_at: datetime) -> tuple[datetime, datetime]:
        """Проверяет новое время занятия без участника и возвращает его в UTC.

        Перенос меняет только время: повторная проверка ученика или группы сломала бы перенос
        занятий удалённых учеников.
        """
        start, end = _to_utc(starts_at), _to_utc(ends_at)
        _check_interval(start, end)
        return start, end
