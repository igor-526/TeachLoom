from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class AccessSessionCookieGrant(BaseSchema):
    """Внутренняя проекция параметров для установки cookie tl_session новой сессии просмотра."""

    session_id: UUID = Field(default=..., description="UUID созданной сессии просмотра для записи в cookie tl_session")
    project_name: str = Field(default=..., description="Имя каталога проекта для ограничения атрибута Path cookie")
