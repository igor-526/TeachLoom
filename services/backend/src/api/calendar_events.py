from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarDateTime,
    CalendarEventCard,
    CalendarEventCreateRequest,
    CalendarEventDeleteResponse,
    CalendarEventDetailsRequest,
    CalendarEventStatusRequest,
    CalendarEventTimeRequest,
)
from core.services import CalendarEventService
from depends.auth import require_teacher_access
from depends.services import (
    get_calendar_event_create_service,
    get_calendar_event_list_service,
    get_calendar_event_service,
    get_calendar_event_status_service,
    get_calendar_event_time_service,
)

# Без prefix: маршруты занятий принадлежат ресурсу занятий, даже когда вложены в путь воркспейса.
router = APIRouter(
    tags=["CalendarEvents"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/calendar-workspaces/{workspace_id}/events")
async def list_calendar_events(
    workspace_id: Annotated[UUID, Path(description="Идентификатор воркспейса расписания")],
    range_start: Annotated[
        CalendarDateTime,
        Query(alias="from", description="Начало интервала включительно, ISO 8601 с часовым поясом"),
    ],
    range_end: Annotated[
        CalendarDateTime,
        Query(
            alias="to",
            description="Конец интервала не включительно, ISO 8601 с часовым поясом; не дальше 42 суток от начала",
        ),
    ],
    service: Annotated[CalendarEventService, Depends(get_calendar_event_list_service)],
) -> list[CalendarEventCard]:
    return await service.list_events(workspace_id, range_start, range_end)


@router.post("/calendar-workspaces/{workspace_id}/events")
async def create_calendar_event(
    workspace_id: Annotated[UUID, Path(description="Идентификатор воркспейса расписания")],
    payload: CalendarEventCreateRequest,
    service: Annotated[CalendarEventService, Depends(get_calendar_event_create_service)],
) -> CalendarEventCard:
    return await service.create_event(workspace_id, payload)


@router.post("/calendar-events/{event_id}/time")
async def change_calendar_event_time(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    payload: CalendarEventTimeRequest,
    service: Annotated[CalendarEventService, Depends(get_calendar_event_time_service)],
) -> CalendarEventCard:
    return await service.change_event_time(event_id, payload)


@router.delete("/calendar-events/{event_id}")
async def delete_calendar_event(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    service: Annotated[CalendarEventService, Depends(get_calendar_event_service)],
) -> CalendarEventDeleteResponse:
    return await service.delete_event(event_id)


@router.post("/calendar-events/{event_id}/status")
async def change_calendar_event_status(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    payload: CalendarEventStatusRequest,
    service: Annotated[CalendarEventService, Depends(get_calendar_event_status_service)],
) -> CalendarEventCard:
    return await service.change_event_status(event_id, payload.status_id)


@router.post("/calendar-events/{event_id}/details")
async def change_calendar_event_details(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    payload: CalendarEventDetailsRequest,
    service: Annotated[CalendarEventService, Depends(get_calendar_event_status_service)],
) -> CalendarEventCard:
    return await service.change_event_details(event_id, payload)
