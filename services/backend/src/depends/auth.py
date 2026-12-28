"""Зависимости проверки доступа преподавателя."""

from typing import Annotated

from fastapi import Cookie, Depends, Header

from core.services import AuthService, IntegrationTokenService
from depends.services import get_auth_service, get_integration_token_service


def require_teacher_access(
    service: Annotated[AuthService, Depends(get_auth_service)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> None:
    service.verify_access(access_token)


async def require_integration_access(
    service: Annotated[IntegrationTokenService, Depends(get_integration_token_service)],
    token: Annotated[
        str | None, Header(alias="X-Integration-Token", description="Действующий токен интеграции преподавателя")
    ] = None,
) -> None:
    await service.verify_access(token)
