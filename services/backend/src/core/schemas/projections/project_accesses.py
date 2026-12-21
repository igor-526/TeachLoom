from pydantic import Field

from core.schemas.baseschema import BaseSchema


class ProjectAccessCookieGrant(BaseSchema):
    """Внутренняя проекция параметров для установки cookie tl_project_access ученика."""

    token: str = Field(default=..., description="Валидный токен доступа ученика для записи в cookie")
    project_name: str = Field(default=..., description="Имя каталога проекта для ограничения атрибута Path cookie")
    max_age: int = Field(default=..., description="Время жизни cookie tl_project_access в секундах")


class ProjectAccessVerification(BaseSchema):
    """Внутренняя проекция результата проверки доступа для nginx auth_request."""

    cookie_grant: ProjectAccessCookieGrant | None = Field(
        default=...,
        description="Параметры выдачи cookie tl_project_access при входе по ?token=; null, если cookie не выдаётся",
    )
    cache_ttl_seconds: int = Field(
        default=...,
        description="Срок кэширования успешного решения в nginx (X-Accel-Expires), секунды; 0 отключает кэш",
    )
