from pydantic import Field

from core.schemas.baseschema import BaseSchema


class ProjectAccessCookieGrant(BaseSchema):
    """Внутренняя проекция параметров для установки cookie tl_project_access ученика."""

    token: str = Field(default=..., description="Валидный токен доступа ученика для записи в cookie")
    project_name: str = Field(default=..., description="Имя каталога проекта для ограничения атрибута Path cookie")
    max_age: int = Field(default=..., description="Время жизни cookie tl_project_access в секундах")
