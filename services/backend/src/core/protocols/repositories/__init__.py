from .access_session_repository_protocol import AccessSessionRepositoryProtocol
from .base_repository_protocol import BaseRepositoryProtocol
from .calendar_event_repository_protocol import CalendarEventRepositoryProtocol
from .calendar_template_event_repository_protocol import CalendarTemplateEventRepositoryProtocol
from .calendar_template_repository_protocol import CalendarTemplateRepositoryProtocol
from .calendar_template_week_repository_protocol import CalendarTemplateWeekRepositoryProtocol
from .calendar_workspace_repository_protocol import CalendarWorkspaceRepositoryProtocol
from .folder_repository_protocol import FolderRepositoryProtocol
from .integration_token_repository_protocol import IntegrationTokenRepositoryProtocol
from .project_access_repository_protocol import ProjectAccessRepositoryProtocol
from .project_placement_repository_protocol import ProjectPlacementRepositoryProtocol
from .student_group_member_repository_protocol import StudentGroupMemberRepositoryProtocol
from .student_group_repository_protocol import StudentGroupRepositoryProtocol
from .student_repository_protocol import StudentRepositoryProtocol
from .teacher_entry_ticket_repository_protocol import TeacherEntryTicketRepositoryProtocol
from .user_setting_repository_protocol import UserSettingRepositoryProtocol

__all__ = [
    "UserSettingRepositoryProtocol",
    "AccessSessionRepositoryProtocol",
    "BaseRepositoryProtocol",
    "CalendarEventRepositoryProtocol",
    "CalendarTemplateEventRepositoryProtocol",
    "CalendarTemplateRepositoryProtocol",
    "CalendarTemplateWeekRepositoryProtocol",
    "CalendarWorkspaceRepositoryProtocol",
    "FolderRepositoryProtocol",
    "IntegrationTokenRepositoryProtocol",
    "ProjectAccessRepositoryProtocol",
    "ProjectPlacementRepositoryProtocol",
    "StudentGroupMemberRepositoryProtocol",
    "StudentGroupRepositoryProtocol",
    "StudentRepositoryProtocol",
    "TeacherEntryTicketRepositoryProtocol",
]
