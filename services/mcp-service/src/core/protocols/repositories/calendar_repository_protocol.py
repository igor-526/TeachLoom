from typing import Protocol
from uuid import UUID

from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreate,
    CalendarEventUpdate,
    CalendarStatus,
    CalendarWorkspaceCard,
    DeleteResponse,
)


class CalendarRepositoryProtocol(Protocol):
    async def list_calendar_workspaces(self, token: str) -> list[CalendarWorkspaceCard]: ...

    async def list_calendar_statuses(self, token: str) -> list[CalendarStatus]: ...

    async def list_calendar_events(
        self, token: str, workspace_id: UUID, range_start: str, range_end: str
    ) -> list[CalendarEventCard]: ...

    async def get_calendar_event(self, token: str, event_id: UUID) -> CalendarEventCard: ...

    async def create_calendar_event(
        self, token: str, workspace_id: UUID, payload: CalendarEventCreate
    ) -> CalendarEventCard: ...

    async def update_calendar_event(
        self, token: str, event_id: UUID, payload: CalendarEventUpdate
    ) -> CalendarEventCard: ...

    async def delete_calendar_event(self, token: str, event_id: UUID) -> DeleteResponse: ...
