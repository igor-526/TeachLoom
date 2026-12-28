from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class StudentGroupCard(BaseSchema):
    """Карточка группы учеников."""

    id: UUID = Field(default=..., description="Идентификатор группы")
    name: str = Field(
        default=...,
        description="Наименование группы, уникальное среди активных групп без учёта регистра и различия «ё»/«е»",
    )
    comment: str = Field(default=..., description="Комментарий к группе; пустая строка — комментария нет")


class StudentGroupDetail(StudentGroupCard):
    """Карточка группы с составом для модального окна изменения."""

    student_ids: list[UUID] = Field(
        default=...,
        description="Идентификаторы учеников группы по порядку непустых частей ФИО (фамилия, имя, отчество)",
    )


class StudentGroupWriteRequest(BaseSchema):
    """Запрос на создание группы или полную замену её наименования, комментария и состава."""

    name: str = Field(
        default=...,
        description="Наименование: после обрезки пробелов от 1 до 100 символов; «Без группы» зарезервировано",
    )
    comment: str = Field(
        default="",
        description="Комментарий: после обрезки пробелов до 1000 символов; по умолчанию пустой",
    )
    student_ids: list[UUID] = Field(
        default_factory=list,
        description="Полный состав группы: до 1000 уникальных идентификаторов не удалённых учеников",
    )


class StudentGroupUpdateRequest(BaseSchema):
    """Интеграционный запрос на изменение указанных полей группы; пропущенные поля сохраняются."""

    name: str = Field(default="", description="Наименование после обрезки пробелов от 1 до 100 символов")
    comment: str = Field(default="", description="Комментарий до 1000 символов; пустая строка очищает комментарий")
    student_ids: list[UUID] = Field(
        default_factory=list,
        description="Замена состава: до 1000 уникальных UUID активных учеников; пустой массив снимает все связи",
    )


class StudentGroupDeleteResponse(BaseSchema):
    """Ответ об успешном мягком удалении группы; ученики группы не удаляются."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного удаления группы")
