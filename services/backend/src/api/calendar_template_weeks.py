from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarTemplateWeekCard,
    CalendarTemplateWeekStatusResponse,
    CalendarTemplateWeekSwapRequest,
)
from core.services import CalendarTemplateWeekService
from depends.auth import require_teacher_access
from depends.services import get_calendar_template_week_content_service, get_calendar_template_week_service

# Без prefix: маршруты недель принадлежат ресурсу недель, даже когда вложены в путь шаблона.
router = APIRouter(
    tags=["CalendarTemplateWeeks"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/calendar-templates/{template_id}/weeks")
async def list_calendar_template_weeks(
    template_id: Annotated[UUID, Path(description="Идентификатор шаблона расписания")],
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_service)],
) -> list[CalendarTemplateWeekCard]:
    return await service.list_weeks(template_id)


@router.post("/calendar-templates/{template_id}/weeks")
async def add_calendar_template_week(
    template_id: Annotated[UUID, Path(description="Идентификатор шаблона расписания")],
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_service)],
) -> CalendarTemplateWeekCard:
    return await service.add_week(template_id)


@router.post("/calendar-template-weeks/{week_id}/duplicate")
async def duplicate_calendar_template_week(
    week_id: Annotated[UUID, Path(description="Идентификатор копируемой недели шаблона")],
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_content_service)],
) -> CalendarTemplateWeekCard:
    return await service.duplicate_week(week_id)


@router.post("/calendar-template-weeks/{week_id}/clear")
async def clear_calendar_template_week(
    week_id: Annotated[UUID, Path(description="Идентификатор очищаемой недели шаблона")],
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_content_service)],
) -> CalendarTemplateWeekStatusResponse:
    return await service.clear_week(week_id)


@router.post("/calendar-template-weeks/{week_id}/swap")
async def swap_calendar_template_weeks(
    week_id: Annotated[UUID, Path(description="Идентификатор недели шаблона, которая меняется местами")],
    payload: CalendarTemplateWeekSwapRequest,
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_service)],
) -> CalendarTemplateWeekStatusResponse:
    return await service.swap_weeks(week_id, payload)


@router.delete("/calendar-template-weeks/{week_id}")
async def delete_calendar_template_week(
    week_id: Annotated[UUID, Path(description="Идентификатор удаляемой недели шаблона")],
    service: Annotated[CalendarTemplateWeekService, Depends(get_calendar_template_week_service)],
) -> CalendarTemplateWeekStatusResponse:
    return await service.delete_week(week_id)
