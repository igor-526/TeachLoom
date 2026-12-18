from datetime import datetime
from enum import StrEnum

from pydantic import ConfigDict, Field

from core.schemas.baseschema import BaseSchema


class ProjectLanguage(StrEnum):
    """Код языка занятия, вычисляемый по префиксу имени папки проекта."""

    UNDEFINED = ""
    EN = "EN"
    CN = "CN"


class ProjectSortBy(StrEnum):
    """Допустимые поля одиночной сортировки списка проектов."""

    LANGUAGE = "language"
    NAME = "name"
    DESCRIPTION = "description"


class SortDir(StrEnum):
    """Направление сортировки списка проектов."""

    ASC = "asc"
    DESC = "desc"


class ProjectChange(BaseSchema):
    """Одна запись авторской истории проекта."""

    model_config = ConfigDict(extra="allow")
    dt: datetime = Field(default=..., description="Дата и время изменения в UTC (ISO 8601 с суффиксом Z)")
    description: str = Field(default=..., description="Что изменилось в этой редакции занятия")


class ProjectCard(BaseSchema):
    """Карточка проекта для списка без материалов и истории изменений."""

    model_config = ConfigDict(extra="allow")
    project_name: str = Field(default=..., description="Полное имя папки для запроса подробной карточки проекта")
    presentation_url: str = Field(
        default=...,
        description="Канонический URL презентации без токена, сформированный на базе PRESENTATIONS_BASE_URL",
    )
    language: ProjectLanguage = Field(
        default=...,
        description='Код языка занятия, вычисляемый по имени папки: "EN", "CN" или ""',
    )
    name: str = Field(default=..., description="Отображаемое название занятия, не обязательно уникальное")
    description: str = Field(default=..., description="Содержание занятия по данным автора")
    created_at: datetime = Field(default=..., description="Дата и время создания в UTC (ISO 8601 с суффиксом Z)")
    updated_at: datetime = Field(
        default=...,
        description="Дата и время последнего обновления в UTC (ISO 8601 с суффиксом Z)",
    )


class ProjectDetail(ProjectCard):
    """Подробная карточка проекта с историей изменений без материалов."""

    changes: list[ProjectChange] = Field(
        default=...,
        description="Записи авторской истории изменений в исходном порядке метафайла",
    )
