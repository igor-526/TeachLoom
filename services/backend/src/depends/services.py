"""Фабрики зависимостей доменных сервисов."""

from typing import Annotated

from fastapi import Depends

from core.protocols.repositories import (
    AccessSessionRepositoryProtocol,
    CalendarEventRepositoryProtocol,
    CalendarWorkspaceRepositoryProtocol,
    FolderRepositoryProtocol,
    ProjectAccessRepositoryProtocol,
    ProjectPlacementRepositoryProtocol,
    StudentGroupMemberRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
    TeacherEntryTicketRepositoryProtocol,
)
from core.protocols.utils import ProjectsReaderProtocol, SecurityProtocol
from core.services import (
    AccessSessionService,
    AuthService,
    CalendarEventService,
    CalendarWorkspaceService,
    FolderService,
    ProjectAccessService,
    ProjectsService,
    StudentGroupService,
    StudentService,
    TeacherEntryService,
)
from depends.repositories import (
    get_access_session_repository,
    get_calendar_event_repository,
    get_calendar_workspace_repository,
    get_folder_repository,
    get_project_access_repository,
    get_project_placement_repository,
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
    get_teacher_entry_ticket_repository,
)
from depends.utils import get_projects_reader, get_security
from settings import auth_settings, project_access_settings


def get_projects_service(reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)]) -> ProjectsService:
    return ProjectsService(reader, project_access_settings.presentations_base_url)


def get_projects_list_service(
    reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)],
    folder_repository: Annotated[FolderRepositoryProtocol, Depends(get_folder_repository)],
    placement_repository: Annotated[ProjectPlacementRepositoryProtocol, Depends(get_project_placement_repository)],
) -> ProjectsService:
    return ProjectsService(
        reader,
        project_access_settings.presentations_base_url,
        folder_repository=folder_repository,
        placement_repository=placement_repository,
    )


def get_folder_service(
    folder_repository: Annotated[FolderRepositoryProtocol, Depends(get_folder_repository)],
) -> FolderService:
    return FolderService(folder_repository)


def get_folder_actions_service(
    folder_repository: Annotated[FolderRepositoryProtocol, Depends(get_folder_repository)],
    placement_repository: Annotated[ProjectPlacementRepositoryProtocol, Depends(get_project_placement_repository)],
    projects_reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)],
) -> FolderService:
    return FolderService(
        folder_repository,
        placement_repository=placement_repository,
        projects_reader=projects_reader,
    )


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


def get_access_session_service(
    session_repository: Annotated[AccessSessionRepositoryProtocol, Depends(get_access_session_repository)],
    access_repository: Annotated[ProjectAccessRepositoryProtocol, Depends(get_project_access_repository)],
) -> AccessSessionService:
    return AccessSessionService(
        session_repository=session_repository,
        access_repository=access_repository,
        session_ttl_minutes=project_access_settings.access_session_ttl_minutes,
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


def get_student_service(
    student_repository: Annotated[StudentRepositoryProtocol, Depends(get_student_repository)],
    group_repository: Annotated[StudentGroupRepositoryProtocol, Depends(get_student_group_repository)],
    member_repository: Annotated[StudentGroupMemberRepositoryProtocol, Depends(get_student_group_member_repository)],
) -> StudentService:
    return StudentService(student_repository, group_repository, member_repository)


def get_student_group_service(
    group_repository: Annotated[StudentGroupRepositoryProtocol, Depends(get_student_group_repository)],
    student_repository: Annotated[StudentRepositoryProtocol, Depends(get_student_repository)],
    member_repository: Annotated[StudentGroupMemberRepositoryProtocol, Depends(get_student_group_member_repository)],
) -> StudentGroupService:
    return StudentGroupService(group_repository, student_repository, member_repository)


def get_calendar_workspace_service(
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
) -> CalendarWorkspaceService:
    return CalendarWorkspaceService(workspace_repository)


def get_calendar_workspace_delete_service(
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
) -> CalendarWorkspaceService:
    return CalendarWorkspaceService(workspace_repository, event_repository=event_repository)


def get_calendar_event_service(
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
) -> CalendarEventService:
    return CalendarEventService(event_repository)


def get_calendar_event_list_service(
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
) -> CalendarEventService:
    return CalendarEventService(event_repository, workspace_repository=workspace_repository)


def get_calendar_event_create_service(
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
    student_repository: Annotated[StudentRepositoryProtocol, Depends(get_student_repository)],
    group_repository: Annotated[StudentGroupRepositoryProtocol, Depends(get_student_group_repository)],
) -> CalendarEventService:
    return CalendarEventService(
        event_repository,
        workspace_repository=workspace_repository,
        student_repository=student_repository,
        group_repository=group_repository,
    )
