"""Фабрики зависимостей доменных сервисов."""

from typing import Annotated

from fastapi import Depends

from core.protocols.utils import ProjectsReaderProtocol, SecurityProtocol
from core.services import AuthService, ProjectsService
from depends.utils import get_projects_reader, get_security
from settings import auth_settings


def get_projects_service(reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)]) -> ProjectsService:
    return ProjectsService(reader)


def get_auth_service(security: Annotated[SecurityProtocol | None, Depends(get_security)]) -> AuthService:
    password_hash = (
        auth_settings.teacher_password_hash.get_secret_value()
        if auth_settings.teacher_password_hash is not None
        else None
    )
    return AuthService(security=security, password_hash=password_hash)
