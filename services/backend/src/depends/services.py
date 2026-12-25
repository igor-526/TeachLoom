"""Фабрики зависимостей доменных сервисов."""

from typing import Annotated

from fastapi import Depends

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
from core.protocols.utils import ProjectsReaderProtocol, SecurityProtocol
from core.services import (
    AccessSessionService,
    AuthService,
    CalendarEventService,
    CalendarStatusSettingsService,
    CalendarTemplateEventService,
    CalendarTemplateService,
    CalendarTemplateWeekService,
    CalendarWorkspaceService,
    FolderService,
    IntegrationTokenService,
    ProjectAccessService,
    ProjectsService,
    StudentGroupService,
    StudentService,
    TeacherEntryService,
)
from depends.repositories import (
    get_access_session_repository,
    get_calendar_event_repository,
    get_calendar_template_event_repository,
    get_calendar_template_repository,
    get_calendar_template_week_repository,
    get_calendar_workspace_repository,
    get_folder_repository,
    get_integration_token_repository,
    get_project_access_repository,
    get_project_placement_repository,
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
    get_teacher_entry_ticket_repository,
    get_user_setting_repository,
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


def get_integration_token_service(
    repository: Annotated[IntegrationTokenRepositoryProtocol, Depends(get_integration_token_repository)],
) -> IntegrationTokenService:
    return IntegrationTokenService(repository)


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
    user_setting_repository: Annotated[UserSettingRepositoryProtocol, Depends(get_user_setting_repository)],
) -> CalendarEventService:
    return CalendarEventService(
        event_repository,
        workspace_repository=workspace_repository,
        student_repository=student_repository,
        group_repository=group_repository,
        user_setting_repository=user_setting_repository,
    )


def get_calendar_event_time_service(
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
) -> CalendarEventService:
    return CalendarEventService(event_repository, workspace_repository=workspace_repository)


def get_calendar_template_service(
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
) -> CalendarTemplateService:
    return CalendarTemplateService(template_repository)


def get_calendar_template_create_service(
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
) -> CalendarTemplateService:
    return CalendarTemplateService(template_repository, week_repository=week_repository)


def get_calendar_template_apply_service(
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
    template_event_repository: Annotated[
        CalendarTemplateEventRepositoryProtocol, Depends(get_calendar_template_event_repository)
    ],
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
    student_repository: Annotated[StudentRepositoryProtocol, Depends(get_student_repository)],
    group_repository: Annotated[StudentGroupRepositoryProtocol, Depends(get_student_group_repository)],
) -> CalendarTemplateService:
    return CalendarTemplateService(
        template_repository,
        week_repository=week_repository,
        template_event_repository=template_event_repository,
        workspace_repository=workspace_repository,
        event_repository=event_repository,
        student_repository=student_repository,
        group_repository=group_repository,
    )


def get_calendar_template_week_service(
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
) -> CalendarTemplateWeekService:
    return CalendarTemplateWeekService(template_repository, week_repository)


def get_calendar_template_week_content_service(
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
    template_event_repository: Annotated[
        CalendarTemplateEventRepositoryProtocol, Depends(get_calendar_template_event_repository)
    ],
) -> CalendarTemplateWeekService:
    return CalendarTemplateWeekService(
        template_repository, week_repository, template_event_repository=template_event_repository
    )


def get_calendar_template_event_list_service(
    template_event_repository: Annotated[
        CalendarTemplateEventRepositoryProtocol, Depends(get_calendar_template_event_repository)
    ],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
) -> CalendarTemplateEventService:
    return CalendarTemplateEventService(template_event_repository, week_repository)


def get_calendar_template_event_service(
    template_event_repository: Annotated[
        CalendarTemplateEventRepositoryProtocol, Depends(get_calendar_template_event_repository)
    ],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
) -> CalendarTemplateEventService:
    return CalendarTemplateEventService(
        template_event_repository, week_repository, template_repository=template_repository
    )


def get_calendar_template_event_create_service(
    template_event_repository: Annotated[
        CalendarTemplateEventRepositoryProtocol, Depends(get_calendar_template_event_repository)
    ],
    week_repository: Annotated[CalendarTemplateWeekRepositoryProtocol, Depends(get_calendar_template_week_repository)],
    template_repository: Annotated[CalendarTemplateRepositoryProtocol, Depends(get_calendar_template_repository)],
    student_repository: Annotated[StudentRepositoryProtocol, Depends(get_student_repository)],
    group_repository: Annotated[StudentGroupRepositoryProtocol, Depends(get_student_group_repository)],
) -> CalendarTemplateEventService:
    return CalendarTemplateEventService(
        template_event_repository,
        week_repository,
        template_repository=template_repository,
        student_repository=student_repository,
        group_repository=group_repository,
    )


def get_calendar_status_settings_service(
    user_setting_repository: Annotated[UserSettingRepositoryProtocol, Depends(get_user_setting_repository)],
) -> CalendarStatusSettingsService:
    return CalendarStatusSettingsService(user_setting_repository)


def get_calendar_status_remove_service(
    user_setting_repository: Annotated[UserSettingRepositoryProtocol, Depends(get_user_setting_repository)],
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
) -> CalendarStatusSettingsService:
    return CalendarStatusSettingsService(user_setting_repository, event_repository=event_repository)


def get_calendar_event_status_service(
    event_repository: Annotated[CalendarEventRepositoryProtocol, Depends(get_calendar_event_repository)],
    workspace_repository: Annotated[CalendarWorkspaceRepositoryProtocol, Depends(get_calendar_workspace_repository)],
    user_setting_repository: Annotated[UserSettingRepositoryProtocol, Depends(get_user_setting_repository)],
) -> CalendarEventService:
    return CalendarEventService(
        event_repository, workspace_repository=workspace_repository, user_setting_repository=user_setting_repository
    )
