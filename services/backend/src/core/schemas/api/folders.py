from datetime import datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class FolderSortBy(StrEnum):
    """Допустимые поля одиночной сортировки списка папок уровня."""

    NAME = "name"
    DESCRIPTION = "description"


class FolderAction(StrEnum):
    """Действие пакетного запроса над деревом: перемещение, копирование или удаление."""

    MOVE = "move"
    COPY = "copy"
    DELETE = "delete"


class FolderCard(BaseSchema):
    """Карточка папки дерева проектов."""

    id: UUID = Field(default=..., description="Идентификатор папки")
    name: str = Field(default=..., description="Наименование папки, уникальное в родителе без учёта регистра")
    description: str = Field(default=..., description="Описание папки; пустая строка — описания нет")
    parent_id: UUID | None = Field(
        default=...,
        description="Идентификатор родительской папки; null — папка лежит в корне",
    )
    created_at: datetime = Field(default=..., description="Дата и время создания папки в UTC (ISO 8601 с суффиксом Z)")
    updated_at: datetime = Field(
        default=...,
        description="Дата и время последнего изменения папки в UTC (ISO 8601 с суффиксом Z)",
    )


class FolderDetail(FolderCard):
    """Карточка папки с путём от корня для хлебных крошек."""

    path: list[FolderCard] = Field(
        default=...,
        description="Карточки всех предков папки от корня, без самой папки; для папки в корне — пустой массив",
    )


class FolderCreateRequest(BaseSchema):
    """Запрос на создание папки в текущем уровне дерева."""

    name: str = Field(default=..., description="Наименование папки: после обрезки пробелов от 1 до 100 символов")
    description: str = Field(
        default="",
        description="Описание папки: после обрезки пробелов до 500 символов; по умолчанию пустое",
    )
    parent_id: UUID | None = Field(
        default=None,
        description="Идентификатор родительской папки; null — создать папку в корне",
    )


class FolderUpdateRequest(BaseSchema):
    """Запрос на замену наименования и описания папки; родитель не меняется."""

    name: str = Field(default=..., description="Новое наименование папки: после обрезки пробелов от 1 до 100 символов")
    description: str = Field(
        default=...,
        description="Новое описание папки: после обрезки пробелов до 500 символов; пустая строка удаляет описание",
    )


class FolderActionsFoldersBlock(BaseSchema):
    """Блок пакетного запроса над папками исходного уровня."""

    action: FolderAction = Field(default=..., description="Действие над папками: move, copy или delete")
    source_ids: list[UUID] = Field(
        default=...,
        description="Идентификаторы папок исходного уровня: от 1 до 100 уникальных значений",
    )
    target_id: UUID | None = Field(
        default=None,
        description="Папка-цель для move и copy (null — корень); для delete обязательно null",
    )


class FolderActionsProjectsBlock(BaseSchema):
    """Блок пакетного запроса над проектами исходного уровня."""

    action: FolderAction = Field(
        default=...,
        description="Действие над проектами: move или copy в папку либо delete (снять размещение в исходной папке)",
    )
    source_ids: list[str] = Field(
        default=...,
        description="Имена каталогов проектов (project_name): от 1 до 100 уникальных значений",
    )
    target_id: UUID | None = Field(
        default=None,
        description="Папка-цель для move и copy (корень не может быть целью проекта); для delete обязательно null",
    )


class FolderActionsRequest(BaseSchema):
    """Пакетный запрос перемещения, копирования и удаления в пределах одной исходной папки."""

    source_folder_id: UUID | None = Field(
        default=...,
        description="Исходная папка всех элементов запроса; null — корень",
    )
    folders: FolderActionsFoldersBlock | None = Field(
        default=None,
        description="Действие над папками; null — папки не затрагиваются",
    )
    projects: FolderActionsProjectsBlock | None = Field(
        default=None,
        description="Действие над проектами, применяется раньше блока папок; null — проекты не затрагиваются",
    )


class FolderActionsResponse(BaseSchema):
    """Ответ об успешном применении пакетного запроса над деревом папок."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного применения всего пакета")
