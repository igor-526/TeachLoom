from uuid import UUID

from pydantic import Field, field_validator

from core.exceptions import ClientError

from .base import Entity, TimeStampMixin

FOLDER_NAME_MAX_LENGTH = 100
FOLDER_DESCRIPTION_MAX_LENGTH = 500


class Folder(Entity, TimeStampMixin):
    """Папка дерева проектов преподавателя; хранится в БД отдельно от каталога PROJECTS_PATH."""

    name: str = Field(
        default=...,
        description=f"Наименование папки без пробелов по краям, от 1 до {FOLDER_NAME_MAX_LENGTH} символов",
    )
    description: str = Field(
        default="",
        description=(
            f"Описание папки без пробелов по краям, до {FOLDER_DESCRIPTION_MAX_LENGTH} символов; "
            "пустая строка — описания нет"
        ),
    )
    parent_id: UUID | None = Field(
        default=None,
        description="Идентификатор родительской папки; null — папка лежит в корне",
    )

    # ClientError не оборачивается Pydantic в ValidationError, поэтому доходит до клиента как 400 с полем и длиной.
    @field_validator("name", mode="before")
    @classmethod
    def _normalize_name(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        stripped = value.strip()
        if not 1 <= len(stripped) <= FOLDER_NAME_MAX_LENGTH:
            raise ClientError(
                f"Наименование папки должно содержать от 1 до {FOLDER_NAME_MAX_LENGTH} символов без пробелов по краям"
            )
        return stripped

    @field_validator("description", mode="before")
    @classmethod
    def _normalize_description(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        stripped = value.strip()
        if len(stripped) > FOLDER_DESCRIPTION_MAX_LENGTH:
            raise ClientError(f"Описание папки не должно превышать {FOLDER_DESCRIPTION_MAX_LENGTH} символов")
        return stripped
