from datetime import UTC, datetime
from uuid import UUID, uuid4

from pydantic import BaseModel, Field

from core.exceptions import ClientError


class Entity(BaseModel):
    """Базовая доменная сущность с идентификатором."""

    id: UUID = Field(default_factory=uuid4, description="Идентификатор сущности")


class SoftDeleteMixin(BaseModel):
    """Миксин мягкого удаления: флаг и время удаления."""

    is_deleted: bool = Field(default=False, description="Признак мягкого удаления")
    deleted_at: datetime | None = Field(
        default=None, description="Момент мягкого удаления (UTC); null без отметки удаления"
    )


class TimeStampMixin(BaseModel):
    """Миксин временных меток создания и обновления."""

    created_at: datetime = Field(
        default_factory=lambda: datetime.now(UTC),
        description="Момент создания записи (UTC)",
    )
    updated_at: datetime | None = Field(
        default=None, description="Момент последнего обновления (UTC); null до первого изменения"
    )


def strip_text_field(value: object, *, min_length: int, max_length: int, detail: str) -> object:
    """Обрезает пробелы по краям строки и проверяет длину; нестроковые значения оставляет Pydantic.

    ClientError не оборачивается Pydantic в ValidationError, поэтому доходит до клиента как 400 с detail.
    """
    if not isinstance(value, str):
        return value
    stripped = value.strip()
    if not min_length <= len(stripped) <= max_length:
        raise ClientError(detail)
    return stripped
