"""Зависимости проверки доступа преподавателя."""

from typing import Annotated

from fastapi import Cookie, Depends

from core.services import AuthService
from depends.services import get_auth_service


def require_teacher_access(
    service: Annotated[AuthService, Depends(get_auth_service)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> None:
    service.verify_access(access_token)
