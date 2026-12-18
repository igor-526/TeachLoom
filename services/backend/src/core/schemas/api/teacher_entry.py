from pydantic import Field

from core.schemas.baseschema import BaseSchema


class TeacherEntryResponse(BaseSchema):
    """Ответ с URL для открытия презентации преподавателем."""

    url: str = Field(
        default=...,
        description="Одноразовый URL обмена тикета при включённой защите либо чистый URL проекта при отключённой",
    )
