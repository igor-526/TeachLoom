from .access_session_repository_protocol import AccessSessionRepositoryProtocol
from .base_repository_protocol import BaseRepositoryProtocol
from .calendar_event_repository_protocol import CalendarEventRepositoryProtocol
from .calendar_workspace_repository_protocol import CalendarWorkspaceRepositoryProtocol
from .folder_repository_protocol import FolderRepositoryProtocol
from .project_access_repository_protocol import ProjectAccessRepositoryProtocol
from .project_placement_repository_protocol import ProjectPlacementRepositoryProtocol
from .student_group_member_repository_protocol import StudentGroupMemberRepositoryProtocol
from .student_group_repository_protocol import StudentGroupRepositoryProtocol
from .student_repository_protocol import StudentRepositoryProtocol
from .teacher_entry_ticket_repository_protocol import TeacherEntryTicketRepositoryProtocol

__all__ = [
    "AccessSessionRepositoryProtocol",
    "BaseRepositoryProtocol",
    "CalendarEventRepositoryProtocol",
    "CalendarWorkspaceRepositoryProtocol",
    "FolderRepositoryProtocol",
    "ProjectAccessRepositoryProtocol",
    "ProjectPlacementRepositoryProtocol",
    "StudentGroupMemberRepositoryProtocol",
    "StudentGroupRepositoryProtocol",
    "StudentRepositoryProtocol",
    "TeacherEntryTicketRepositoryProtocol",
]
