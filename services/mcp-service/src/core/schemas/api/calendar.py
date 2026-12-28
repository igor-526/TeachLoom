from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CalendarWorkspaceCard(BaseModel):
    """Активный воркспейс расписания."""

    id: UUID = Field(description="Workspace UUID")
    name: str = Field(description="Workspace name")
    is_main: bool = Field(description="Whether this is the main workspace")


class CalendarStatus(BaseModel):
    """Статус занятия из настроек преподавателя."""

    id: UUID = Field(description="Status UUID")
    name: str = Field(description="Status name")
    color: str = Field(description="Status palette color code")


class CalendarEventCard(BaseModel):
    """Карточка отдельного занятия."""

    id: UUID = Field(description="Event UUID")
    workspace_id: UUID = Field(description="Workspace UUID")
    student_id: UUID | None = Field(description="Student UUID, or null for a group lesson")
    group_id: UUID | None = Field(description="Group UUID, or null for a student lesson")
    starts_at: datetime = Field(description="Lesson start in UTC")
    ends_at: datetime = Field(description="Lesson end in UTC")
    status_id: UUID | None = Field(description="Status UUID, or null for a lesson without a status")
    comment: str | None = Field(description="Multiline lesson comment, or null for a lesson without a comment")


class CalendarEventFields(BaseModel):
    """Участник и подробности для создания или частичной правки занятия."""

    model_config = ConfigDict(extra="forbid")

    student_id: UUID | None = Field(default=None, description="Active student UUID when choosing a student")
    group_id: UUID | None = Field(default=None, description="Active group UUID when choosing a group")
    status_id: UUID | None = Field(default=None, description="An existing status UUID. Null clears the status.")
    comment: str | None = Field(
        default=None, max_length=2047, description="Multiline comment. Null or an empty string clears it."
    )


class CalendarEventCreate(CalendarEventFields):
    """Границы и подробности нового занятия."""

    starts_at: str = Field(description="Lesson start in ISO 8601 with a time zone offset")
    ends_at: str = Field(description="Lesson end in ISO 8601 with a time zone offset, within 24 hours of the start")


class CalendarEventUpdate(CalendarEventFields):
    """Частичная правка занятия с сохранением пропущенных полей."""

    workspace_id: UUID | None = Field(default=None, description="Destination workspace UUID. Omit to keep it.")
    starts_at: str | None = Field(default=None, description="New start in ISO 8601 with a time zone offset")
    ends_at: str | None = Field(default=None, description="New end in ISO 8601 with a time zone offset")
