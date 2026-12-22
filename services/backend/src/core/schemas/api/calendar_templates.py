from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarTemplateCard(BaseSchema):
    """Карточка шаблона расписания для селектора; шаблон не привязан к воркспейсу."""

    id: UUID = Field(default=..., description="Идентификатор шаблона")
    name: str = Field(
        default=...,
        description="Наименование шаблона, уникальное без учёта регистра и различия «ё»/«е»",
    )


class CalendarTemplateCreateRequest(BaseSchema):
    """Запрос на создание пустого шаблона с заданным числом недель цикла."""

    name: str = Field(
        default=...,
        description="Наименование: после обрезки пробелов от 1 до 100 символов, уникальное среди шаблонов",
    )
    weeks_count: int = Field(
        default=1,
        description="Число пустых недель цикла от 1 до 52; без поля — одна неделя",
    )


class CalendarTemplateRenameRequest(BaseSchema):
    """Запрос на замену наименования шаблона; недели и занятия не меняются."""

    name: str = Field(
        default=...,
        description="Новое наименование: после обрезки пробелов от 1 до 100 символов, уникальное среди шаблонов",
    )


class CalendarTemplateDeleteResponse(BaseSchema):
    """Ответ об успешном физическом удалении шаблона вместе с неделями и занятиями шаблона."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления шаблона")


class CalendarTemplateApplyRequest(BaseSchema):
    """Запрос на применение цикла шаблона к пустым неделям воркспейса, начиная с недели 1 цикла."""

    workspace_id: UUID = Field(
        default=..., description="Идентификатор не удалённого воркспейса, куда создаются занятия"
    )
    start_week: date = Field(
        default=...,
        description="Первая целевая неделя — дата понедельника в формате YYYY-MM-DD в часовом поясе timezone",
    )
    weeks_count: int = Field(default=..., description="Число целевых недель подряд от 1 до 52")
    timezone: str = Field(
        default=...,
        description="Имя часового пояса IANA (например, Europe/Moscow), в котором считаются недели и время",
    )


class CalendarTemplateApplyResponse(BaseSchema):
    """Итог применения шаблона; история применений не хранится."""

    created_events: int = Field(default=..., description="Число созданных занятий расписания")
    skipped_weeks: int = Field(
        default=...,
        description="Число целевых недель, пропущенных целиком из-за хотя бы одного не удалённого занятия",
    )
