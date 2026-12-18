"""Фабрики зависимостей доменных сервисов."""

from typing import Annotated

from fastapi import Depends

from core.protocols.repositories import (
    ProjectAccessRepositoryProtocol,
    TeacherEntryTicketRepositoryProtocol,
)
from core.protocols.utils import ProjectsReaderProtocol, SecurityProtocol
from core.services import AuthService, ProjectAccessService, ProjectsService, TeacherEntryService
from depends.repositories import get_project_access_repository, get_teacher_entry_ticket_repository
from depends.utils import get_projects_reader, get_security
from settings import auth_settings, project_access_settings


def get_projects_service(reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)]) -> ProjectsService:
    return ProjectsService(reader, project_access_settings.presentations_base_url)


def get_auth_service(security: Annotated[SecurityProtocol | None, Depends(get_security)]) -> AuthService:
    password_hash = (
        auth_settings.teacher_password_hash.get_secret_value()
        if auth_settings.teacher_password_hash is not None
        else None
    )
    return AuthService(security=security, password_hash=password_hash)


def get_project_access_service(
    repository: Annotated[ProjectAccessRepositoryProtocol, Depends(get_project_access_repository)],
    projects_reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)],
) -> ProjectAccessService:
    return ProjectAccessService(
        repository=repository,
        projects_reader=projects_reader,
        presentations_base_url=project_access_settings.presentations_base_url,
    )


def get_teacher_entry_service(
    repository: Annotated[TeacherEntryTicketRepositoryProtocol, Depends(get_teacher_entry_ticket_repository)],
    projects_reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)],
) -> TeacherEntryService:
    return TeacherEntryService(
        repository=repository,
        projects_reader=projects_reader,
        presentations_base_url=project_access_settings.presentations_base_url,
        ticket_ttl_seconds=project_access_settings.teacher_ticket_ttl_seconds,
        auth_enabled=auth_settings.is_enabled,
    )
