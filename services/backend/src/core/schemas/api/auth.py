from typing import Literal

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class TeacherLoginRequest(BaseSchema):
    """Запрос на вход преподавателя по паролю."""

    password: str = Field(default=..., min_length=1, description="Пароль преподавателя для входа в систему")


class AuthStatusResponse(BaseSchema):
    """Текущее состояние парольной защиты и сессии преподавателя."""

    enabled: bool = Field(default=..., description="Признак того, что парольная защита преподавателя включена")
    authenticated: bool = Field(default=..., description="Признак того, что текущий запрос авторизован для доступа")


class AuthActionResponse(BaseSchema):
    """Ответ об успешном выполнении операции авторизации."""

    status: Literal["ok"] = Field(default="ok", description="Статус успешного выполнения операции авторизации")
