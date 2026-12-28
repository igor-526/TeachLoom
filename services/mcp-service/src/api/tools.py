from collections.abc import Awaitable, Callable
from typing import Annotated, Concatenate
from uuid import UUID

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations
from pydantic import Field

from core.exceptions import IntegrationError
from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreate,
    CalendarEventUpdate,
    CalendarStatus,
    CalendarWorkspaceCard,
    DeleteResponse,
    StudentCard,
    StudentCreate,
    StudentDetail,
    StudentGroupCard,
    StudentGroupCreate,
    StudentGroupDetail,
    StudentGroupUpdate,
    StudentTreeSection,
    StudentUpdate,
    WhoamiResponse,
)
from core.services import CalendarService, StudentGroupService, StudentService, WhoamiService
from utils.integration_token import current_token


async def _call[**Args, Result](
    operation: Callable[Concatenate[str, Args], Awaitable[Result]],
    *args: Args.args,
    **kwargs: Args.kwargs,
) -> Result:
    token = current_token.get()
    if token is None:
        raise ToolError("Токен интеграции не передан")
    try:
        return await operation(token, *args, **kwargs)
    except IntegrationError as exc:
        raise ToolError(str(exc)) from None


def register_whoami_tool(server: MCPServer, service: WhoamiService) -> None:
    @server.tool(
        description="Confirm that the integration token authenticates the teacher of this TeachLoom instance.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def whoami() -> WhoamiResponse:
        return await _call(service.whoami)


def register_student_tools(server: MCPServer, service: StudentService) -> None:
    @server.tool(
        description=(
            "List active students, optionally searching by full name or name parts. "
            "Use the returned UUIDs and comments to distinguish students with matching names before making changes."
        ),
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def list_students(search: str | None = None) -> list[StudentCard]:
        return await _call(service.list_students, search)

    @server.tool(
        description=(
            "List students by group, optionally filtered by name. "
            "The Ungrouped section (Bez gruppy) has a null group_id and cannot be edited."
        ),
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def get_students_tree(search: str | None = None) -> list[StudentTreeSection]:
        return await _call(service.get_students_tree, search)

    @server.tool(
        description="Get a student by UUID, including their comment and group UUIDs.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def get_student(student_id: UUID) -> StudentDetail:
        return await _call(service.get_student, student_id)

    @server.tool(description="Create a student with optional group UUIDs and return the new card with its UUID.")
    async def create_student(payload: StudentCreate) -> StudentDetail:
        return await _call(service.create_student, payload)

    @server.tool(
        description=(
            "Update a student by UUID. Supply only fields to change; omitted fields and groups are preserved. "
            "A supplied group_ids replaces all memberships; [] clears them. An empty optional string clears the field."
        ),
    )
    async def update_student(student_id: UUID, payload: StudentUpdate) -> StudentDetail:
        return await _call(service.update_student, student_id, payload)

    @server.tool(
        description=(
            "Soft-delete the student by UUID and remove their group memberships. "
            "The student disappears from active lists and groups. Call only on an explicit user request."
        ),
        annotations=ToolAnnotations(destructive_hint=True),
    )
    async def delete_student(student_id: UUID) -> DeleteResponse:
        return await _call(service.delete_student, student_id)


def register_student_group_tools(server: MCPServer, service: StudentGroupService) -> None:
    @server.tool(
        description="List active groups, optionally searching by part of the name. Use the returned group UUIDs.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def list_student_groups(search: str | None = None) -> list[StudentGroupCard]:
        return await _call(service.list_student_groups, search)

    @server.tool(
        description="Get an active group by UUID, including its comment and member UUIDs.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def get_student_group(group_id: UUID) -> StudentGroupDetail:
        return await _call(service.get_student_group, group_id)

    @server.tool(description="Create a group with optional student UUIDs and return the new card with its UUID.")
    async def create_student_group(payload: StudentGroupCreate) -> StudentGroupDetail:
        return await _call(service.create_student_group, payload)

    @server.tool(
        description=(
            "Update a group by UUID. Supply only fields to change; omitted fields and members are preserved. "
            "A supplied student_ids replaces all members; [] removes all memberships. An empty comment clears it."
        ),
    )
    async def update_student_group(group_id: UUID, payload: StudentGroupUpdate) -> StudentGroupDetail:
        return await _call(service.update_student_group, group_id, payload)

    @server.tool(
        description=(
            "Soft-delete the group by UUID and remove all its memberships. "
            "Students remain active. Call only on an explicit user request."
        ),
        annotations=ToolAnnotations(destructive_hint=True),
    )
    async def delete_student_group(group_id: UUID) -> DeleteResponse:
        return await _call(service.delete_student_group, group_id)

    @server.tool(description="Add one student to a group by their UUIDs and preserve all other memberships.")
    async def add_student_group_member(group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await _call(service.add_student_group_member, group_id, student_id)

    @server.tool(
        description=(
            "Remove one student from a group by their UUIDs and preserve all other memberships. "
            "The student and group remain active. Call only on an explicit user request."
        ),
        annotations=ToolAnnotations(destructive_hint=True),
    )
    async def remove_student_group_member(group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await _call(service.remove_student_group_member, group_id, student_id)


def register_calendar_tools(server: MCPServer, service: CalendarService) -> None:
    @server.tool(
        description="List active calendar workspaces with their UUIDs, with the main workspace first.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def list_calendar_workspaces() -> list[CalendarWorkspaceCard]:
        return await _call(service.list_calendar_workspaces)

    @server.tool(
        description="List lesson statuses in the teacher's configured order. Use their UUIDs to assign a status.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def list_calendar_statuses() -> list[CalendarStatus]:
        return await _call(service.list_calendar_statuses)

    @server.tool(
        description=(
            "List lessons overlapping the half-open interval [range_start, range_end) in one workspace. "
            "The interval must be positive and at most 42 days. Lesson times are returned in UTC."
        ),
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def list_calendar_events(
        workspace_id: UUID,
        range_start: Annotated[str, Field(description="Inclusive start in ISO 8601 with a time zone offset")],
        range_end: Annotated[str, Field(description="Exclusive end in ISO 8601 with a time zone offset")],
    ) -> list[CalendarEventCard]:
        return await _call(service.list_calendar_events, workspace_id, range_start, range_end)

    @server.tool(
        description="Get one active lesson by UUID, including its participant, status, comment and UTC times.",
        annotations=ToolAnnotations(read_only_hint=True),
    )
    async def get_calendar_event(event_id: UUID) -> CalendarEventCard:
        return await _call(service.get_calendar_event, event_id)

    @server.tool(
        description=(
            "Create a lesson for one active student or one active group and return the new card. "
            "Choose UUIDs via list_calendar_workspaces, list_students, list_student_groups "
            "and list_calendar_statuses. "
            "Provide exactly one participant UUID. Duration must be positive and at most 24 hours."
        ),
    )
    async def create_calendar_event(workspace_id: UUID, payload: CalendarEventCreate) -> CalendarEventCard:
        return await _call(service.create_calendar_event, workspace_id, payload)

    @server.tool(
        description=(
            "Update one lesson by UUID in a single operation. Omit fields to keep them. "
            "Specify one active student or group UUID to replace the participant. "
            "Pass null to clear the status or null or an empty string to clear the comment. "
            "Workspace and time values cannot be null. The resulting duration must be positive and at most 24 hours."
        ),
    )
    async def update_calendar_event(event_id: UUID, payload: CalendarEventUpdate) -> CalendarEventCard:
        return await _call(service.update_calendar_event, event_id, payload)

    @server.tool(
        description="Soft-delete a lesson by UUID. Call only on an explicit user request.",
        annotations=ToolAnnotations(destructive_hint=True),
    )
    async def delete_calendar_event(event_id: UUID) -> DeleteResponse:
        return await _call(service.delete_calendar_event, event_id)
