from uuid import UUID

from pydantic import TypeAdapter

from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreate,
    CalendarEventUpdate,
    CalendarStatus,
    CalendarWorkspaceCard,
    DeleteResponse,
)

from .integration_client import IntegrationClient

_WORKSPACES = TypeAdapter(list[CalendarWorkspaceCard])
_STATUSES = TypeAdapter(list[CalendarStatus])
_EVENTS = TypeAdapter(list[CalendarEventCard])


class CalendarRepository(IntegrationClient):
    async def list_calendar_workspaces(self, token: str) -> list[CalendarWorkspaceCard]:
        return await self._request(
            "GET",
            "calendar-workspaces",
            token,
            _WORKSPACES.validate_json,
        )

    async def list_calendar_statuses(self, token: str) -> list[CalendarStatus]:
        return await self._request(
            "GET",
            "calendar-statuses",
            token,
            _STATUSES.validate_json,
        )

    async def list_calendar_events(
        self, token: str, workspace_id: UUID, range_start: str, range_end: str
    ) -> list[CalendarEventCard]:
        return await self._request(
            "GET",
            f"calendar-workspaces/{workspace_id}/events",
            token,
            _EVENTS.validate_json,
            params={"from": range_start, "to": range_end},
        )

    async def get_calendar_event(self, token: str, event_id: UUID) -> CalendarEventCard:
        return await self._request(
            "GET",
            f"calendar-events/{event_id}",
            token,
            CalendarEventCard.model_validate_json,
        )

    async def create_calendar_event(
        self, token: str, workspace_id: UUID, payload: CalendarEventCreate
    ) -> CalendarEventCard:
        return await self._request(
            "POST",
            f"calendar-workspaces/{workspace_id}/events",
            token,
            CalendarEventCard.model_validate_json,
            payload=payload,
        )

    async def update_calendar_event(
        self, token: str, event_id: UUID, payload: CalendarEventUpdate
    ) -> CalendarEventCard:
        return await self._request(
            "POST",
            f"calendar-events/{event_id}",
            token,
            CalendarEventCard.model_validate_json,
            payload=payload,
        )

    async def delete_calendar_event(self, token: str, event_id: UUID) -> DeleteResponse:
        return await self._request(
            "DELETE",
            f"calendar-events/{event_id}",
            token,
            DeleteResponse.model_validate_json,
        )
