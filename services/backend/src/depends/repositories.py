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
    CalendarEventRepositoryProtocol,
    CalendarTemplateEventRepositoryProtocol,
    CalendarTemplateRepositoryProtocol,
    CalendarTemplateWeekRepositoryProtocol,
    CalendarWorkspaceRepositoryProtocol,
    FolderRepositoryProtocol,
    IntegrationTokenRepositoryProtocol,
    ProjectAccessRepositoryProtocol,
    ProjectPlacementRepositoryProtocol,
    StudentGroupMemberRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
    TeacherEntryTicketRepositoryProtocol,
    UserSettingRepositoryProtocol,
)
from repositories import (
    AccessSessionRepository,
    CalendarEventRepository,
    CalendarTemplateEventRepository,
    CalendarTemplateRepository,
    CalendarTemplateWeekRepository,
    CalendarWorkspaceRepository,
    FolderRepository,
    IntegrationTokenRepository,
    ProjectAccessRepository,
    ProjectPlacementRepository,
    StudentGroupMemberRepository,
    StudentGroupRepository,
    StudentRepository,
    TeacherEntryTicketRepository,
    UserSettingRepository,
)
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


def get_integration_token_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> IntegrationTokenRepositoryProtocol:
    return IntegrationTokenRepository(session)


def get_folder_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> FolderRepositoryProtocol:
    return FolderRepository(session)


def get_project_placement_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> ProjectPlacementRepositoryProtocol:
    return ProjectPlacementRepository(session)


def get_student_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> StudentRepositoryProtocol:
    return StudentRepository(session)


def get_student_group_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> StudentGroupRepositoryProtocol:
    return StudentGroupRepository(session)


def get_student_group_member_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> StudentGroupMemberRepositoryProtocol:
    return StudentGroupMemberRepository(session)


def get_calendar_workspace_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> CalendarWorkspaceRepositoryProtocol:
    return CalendarWorkspaceRepository(session)


def get_calendar_event_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> CalendarEventRepositoryProtocol:
    return CalendarEventRepository(session)


def get_calendar_template_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> CalendarTemplateRepositoryProtocol:
    return CalendarTemplateRepository(session)


def get_calendar_template_week_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> CalendarTemplateWeekRepositoryProtocol:
    return CalendarTemplateWeekRepository(session)


def get_calendar_template_event_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> CalendarTemplateEventRepositoryProtocol:
    return CalendarTemplateEventRepository(session)


def get_user_setting_repository(
    session: Annotated[AsyncSession, Depends(get_session, scope="function")],
) -> UserSettingRepositoryProtocol:
    return UserSettingRepository(session)
