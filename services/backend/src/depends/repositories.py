"""Фабрики зависимостей репозиториев (DI через Depends(get_session))."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from core.protocols.repositories import (
    ProjectAccessRepositoryProtocol,
    TeacherEntryTicketRepositoryProtocol,
)
from repositories import ProjectAccessRepository, TeacherEntryTicketRepository
from utils.database import get_session


def get_project_access_repository(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ProjectAccessRepositoryProtocol:
    return ProjectAccessRepository(session)


def get_teacher_entry_ticket_repository(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> TeacherEntryTicketRepositoryProtocol:
    return TeacherEntryTicketRepository(session)
