from uuid import UUID

from core.protocols.repositories import CalendarRepositoryProtocol
from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreate,
    CalendarEventUpdate,
    CalendarStatus,
    CalendarWorkspaceCard,
    DeleteResponse,
)


class CalendarService:
    def __init__(self, repository: CalendarRepositoryProtocol) -> None:
        self._repository = repository

    async def list_calendar_workspaces(self, token: str) -> list[CalendarWorkspaceCard]:
        return await self._repository.list_calendar_workspaces(token)

    async def list_calendar_statuses(self, token: str) -> list[CalendarStatus]:
        return await self._repository.list_calendar_statuses(token)

    async def list_calendar_events(
        self, token: str, workspace_id: UUID, range_start: str, range_end: str
    ) -> list[CalendarEventCard]:
        return await self._repository.list_calendar_events(token, workspace_id, range_start, range_end)

    async def get_calendar_event(self, token: str, event_id: UUID) -> CalendarEventCard:
        return await self._repository.get_calendar_event(token, event_id)

    async def create_calendar_event(
        self, token: str, workspace_id: UUID, payload: CalendarEventCreate
    ) -> CalendarEventCard:
        return await self._repository.create_calendar_event(token, workspace_id, payload)

    async def update_calendar_event(
        self, token: str, event_id: UUID, payload: CalendarEventUpdate
    ) -> CalendarEventCard:
        return await self._repository.update_calendar_event(token, event_id, payload)

    async def delete_calendar_event(self, token: str, event_id: UUID) -> DeleteResponse:
        return await self._repository.delete_calendar_event(token, event_id)
