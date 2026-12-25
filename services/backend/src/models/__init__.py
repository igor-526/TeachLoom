from .access_sessions import access_sessions_table
from .calendar_events import calendar_events_table
from .calendar_template_events import calendar_template_events_table
from .calendar_template_weeks import calendar_template_weeks_table
from .calendar_templates import calendar_templates_table
from .calendar_workspaces import calendar_workspaces_table
from .folders import folders_table
from .integration_tokens import integration_tokens_table
from .project_accesses import project_accesses_table
from .project_placements import project_placements_table
from .student_group_members import student_group_members_table
from .student_groups import student_groups_table
from .students import students_table
from .teacher_entry_tickets import teacher_entry_tickets_table
from .user_settings import user_settings_table

__all__ = [
    "user_settings_table",
    "access_sessions_table",
    "calendar_events_table",
    "calendar_template_events_table",
    "calendar_template_weeks_table",
    "calendar_templates_table",
    "calendar_workspaces_table",
    "folders_table",
    "integration_tokens_table",
    "project_accesses_table",
    "project_placements_table",
    "student_group_members_table",
    "student_groups_table",
    "students_table",
    "teacher_entry_tickets_table",
]
