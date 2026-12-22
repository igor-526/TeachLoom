from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarTemplateEventCard(BaseSchema):
    """Карточка занятия шаблона; имена ученика и группы клиент берёт из их справочников."""

    id: UUID = Field(default=..., description="Идентификатор занятия шаблона")
    week_id: UUID = Field(default=..., description="Идентификатор недели шаблона")
    student_id: UUID | None = Field(default=..., description="Идентификатор ученика; null — занятие с группой")
    group_id: UUID | None = Field(
        default=...,
        description="Идентификатор группы учеников; null — занятие с учеником",
    )
    weekday: int = Field(default=..., description="День недели по ISO: 1 — понедельник, 7 — воскресенье")
    start_minute: int = Field(default=..., description="Начало в минутах от местной полуночи, 0..1439")
    end_minute: int = Field(
        default=...,
        description="Окончание в минутах от местной полуночи, 1..1440 (1440 — следующая полночь)",
    )


class CalendarTemplateEventCreateRequest(BaseSchema):
    """Запрос на создание занятия шаблона ровно с одним учеником или одной группой."""

    student_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённого ученика; null или отсутствие — занятие с группой",
    )
    group_id: UUID | None = Field(
        default=None,
        description="Идентификатор не удалённой группы; null или отсутствие — занятие с учеником",
    )
    weekday: int = Field(default=..., description="День недели по ISO: 1 — понедельник, 7 — воскресенье")
    start_minute: int = Field(default=..., description="Начало в минутах от местной полуночи, 0..1439")
    end_minute: int = Field(
        default=...,
        description="Окончание в минутах от местной полуночи, 1..1440 и позже начала",
    )


class CalendarTemplateEventTimeRequest(BaseSchema):
    """Запрос на перенос занятия шаблона внутри его недели; участник и неделя не меняются."""

    weekday: int = Field(default=..., description="Новый день недели по ISO: 1 — понедельник, 7 — воскресенье")
    start_minute: int = Field(default=..., description="Новое начало в минутах от местной полуночи, 0..1439")
    end_minute: int = Field(
        default=...,
        description="Новое окончание в минутах от местной полуночи, 1..1440 и позже начала",
    )


class CalendarTemplateEventDeleteResponse(BaseSchema):
    """Ответ об успешном физическом удалении занятия шаблона."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления занятия шаблона")
