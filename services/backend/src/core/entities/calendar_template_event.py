from typing import Self
from uuid import UUID

from pydantic import Field, model_validator

from core.exceptions import ClientError

from .base import Entity, TimeStampMixin

MINUTES_PER_DAY = 1440


class CalendarTemplateEvent(Entity, TimeStampMixin):
    """Относительное занятие недели шаблона: день недели и минуты от местной полуночи, без дат и UTC."""

    week_id: UUID = Field(default=..., description="Идентификатор недели шаблона, которой принадлежит занятие")
    student_id: UUID | None = Field(
        default=None,
        description="Идентификатор ученика; null — занятие с группой",
    )
    group_id: UUID | None = Field(
        default=None,
        description="Идентификатор группы учеников; null — занятие с учеником",
    )
    weekday: int = Field(default=..., description="День недели по ISO: 1 — понедельник, 7 — воскресенье")
    start_minute: int = Field(default=..., description="Начало занятия в минутах от местной полуночи, 0..1439")
    end_minute: int = Field(
        default=...,
        description=(
            "Окончание занятия в минутах от местной полуночи, 1..1440 (1440 — следующая полночь), позже начала"
        ),
    )

    @model_validator(mode="after")
    def _check_event(self) -> Self:
        if (self.student_id is None) == (self.group_id is None):
            raise ClientError("Укажите ученика или группу")
        self.check_time(self.weekday, self.start_minute, self.end_minute)
        return self

    @staticmethod
    def check_time(weekday: int, start_minute: int, end_minute: int) -> None:
        """Проверяет день и минуты без участника.

        Перенос меняет только время: повторная проверка ученика или группы сломала бы перенос
        занятий удалённых учеников.
        """
        if not 1 <= weekday <= 7:
            raise ClientError("Укажите день недели от 1 (понедельник) до 7 (воскресенье)")
        if not 0 <= start_minute < MINUTES_PER_DAY or not 0 < end_minute <= MINUTES_PER_DAY:
            raise ClientError("Время занятия шаблона должно быть в пределах суток")
        if end_minute <= start_minute:
            raise ClientError("Окончание занятия должно быть позже начала")
