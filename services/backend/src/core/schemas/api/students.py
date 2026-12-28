from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class StudentCard(BaseSchema):
    """Карточка ученика для списков и дерева."""

    id: UUID = Field(default=..., description="Идентификатор ученика")
    last_name: str = Field(default=..., description="Фамилия ученика; пустая строка — фамилии нет")
    first_name: str = Field(default=..., description="Имя ученика")
    middle_name: str = Field(default=..., description="Отчество ученика; пустая строка — отчества нет")
    comment: str = Field(default=..., description="Комментарий к ученику; пустая строка — комментария нет")


class StudentDetail(StudentCard):
    """Карточка ученика с его группами для модального окна изменения."""

    group_ids: list[UUID] = Field(
        default=...,
        description="Идентификаторы групп ученика по порядку наименований; пустой массив — ученик «Без группы»",
    )


class StudentWriteRequest(BaseSchema):
    """Запрос на создание ученика или полную замену его полей и набора групп."""

    last_name: str = Field(
        default="",
        description="Фамилия: после обрезки пробелов до 100 символов; по умолчанию пустая — фамилии нет",
    )
    first_name: str = Field(default=..., description="Имя: после обрезки пробелов от 1 до 100 символов")
    middle_name: str = Field(
        default="",
        description="Отчество: после обрезки пробелов до 100 символов; по умолчанию пустое — отчества нет",
    )
    comment: str = Field(
        default="",
        description="Комментарий: после обрезки пробелов до 1000 символов; по умолчанию пустой",
    )
    group_ids: list[UUID] = Field(
        default_factory=list,
        description=(
            "Полный набор групп ученика: до 1000 уникальных идентификаторов не удалённых групп; "
            "пустой массив — ученик «Без группы»"
        ),
    )


class StudentUpdateRequest(BaseSchema):
    """Интеграционный запрос на изменение указанных полей и групп ученика; пропущенные поля сохраняются."""

    last_name: str = Field(default="", description="Фамилия до 100 символов; пустая строка очищает фамилию")
    first_name: str = Field(default="", description="Имя после обрезки пробелов от 1 до 100 символов")
    middle_name: str = Field(default="", description="Отчество до 100 символов; пустая строка очищает отчество")
    comment: str = Field(default="", description="Комментарий до 1000 символов; пустая строка очищает комментарий")
    group_ids: list[UUID] = Field(
        default_factory=list,
        description="Замена групп ученика: до 1000 уникальных UUID активных групп; пустой массив снимает все связи",
    )


class StudentTreeSection(BaseSchema):
    """Секция дерева учеников: группа или псевдогруппа «Без группы» со своими учениками."""

    group_id: UUID | None = Field(
        default=...,
        description="Идентификатор группы; null — псевдогруппа «Без группы» (ученики без групп)",
    )
    name: str = Field(default=..., description="Наименование группы или «Без группы» для псевдогруппы")
    students: list[StudentCard] = Field(
        default=...,
        description="Ученики секции по непустым частям ФИО (фамилия, имя, отчество); при поиске — только подходящие",
    )


class StudentDeleteResponse(BaseSchema):
    """Ответ об успешном мягком удалении ученика вместе с его членством в группах."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления ученика")
