"""Фабрики зависимостей репозиториев.

Сессия подключается через `get_session` со scope `function`: фиксация транзакции
завершается до отправки ответа, поэтому следующий запрос клиента видит изменения.
Scope входит в ключ кэша зависимости и обязан совпадать во всех фабриках,
иначе маршрут с несколькими репозиториями получит несколько сессий.
"""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from core.protocols.repositories import (
    AccessSessionRepositoryProtocol,
    ProjectAccessRepositoryProtocol,
    TeacherEntryTicketRepositoryProtocol,
)
from repositories import AccessSessionRepository, ProjectAccessRepository, TeacherEntryTicketRepository
from utils.database import get_session


def get_access_session_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> AccessSessionRepositoryProtocol:
    return AccessSessionRepository(session)


def get_project_access_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> ProjectAccessRepositoryProtocol:
    return ProjectAccessRepository(session)


def get_teacher_entry_ticket_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> TeacherEntryTicketRepositoryProtocol:
    return TeacherEntryTicketRepository(session)
