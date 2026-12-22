from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarTemplateEventCard,
    CalendarTemplateEventCreateRequest,
    CalendarTemplateEventDeleteResponse,
    CalendarTemplateEventTimeRequest,
)
from core.services import CalendarTemplateEventService
from depends.auth import require_teacher_access
from depends.services import (
    get_calendar_template_event_create_service,
    get_calendar_template_event_list_service,
    get_calendar_template_event_service,
)

# Без prefix: маршруты занятий шаблона принадлежат их ресурсу, даже когда вложены в путь недели.
router = APIRouter(
    tags=["CalendarTemplateEvents"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/calendar-template-weeks/{week_id}/events")
async def list_calendar_template_events(
    week_id: Annotated[UUID, Path(description="Идентификатор недели шаблона")],
    service: Annotated[CalendarTemplateEventService, Depends(get_calendar_template_event_list_service)],
) -> list[CalendarTemplateEventCard]:
    return await service.list_events(week_id)


@router.post("/calendar-template-weeks/{week_id}/events")
async def create_calendar_template_event(
    week_id: Annotated[UUID, Path(description="Идентификатор недели шаблона")],
    payload: CalendarTemplateEventCreateRequest,
    service: Annotated[CalendarTemplateEventService, Depends(get_calendar_template_event_create_service)],
) -> CalendarTemplateEventCard:
    return await service.create_event(week_id, payload)


@router.post("/calendar-template-events/{event_id}/time")
async def change_calendar_template_event_time(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия шаблона")],
    payload: CalendarTemplateEventTimeRequest,
    service: Annotated[CalendarTemplateEventService, Depends(get_calendar_template_event_service)],
) -> CalendarTemplateEventCard:
    return await service.change_event_time(event_id, payload)


@router.delete("/calendar-template-events/{event_id}")
async def delete_calendar_template_event(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия шаблона")],
    service: Annotated[CalendarTemplateEventService, Depends(get_calendar_template_event_service)],
) -> CalendarTemplateEventDeleteResponse:
    return await service.delete_event(event_id)
