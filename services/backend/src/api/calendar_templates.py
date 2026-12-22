from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarTemplateApplyRequest,
    CalendarTemplateApplyResponse,
    CalendarTemplateCard,
    CalendarTemplateCreateRequest,
    CalendarTemplateDeleteResponse,
    CalendarTemplateRenameRequest,
)
from core.services import CalendarTemplateService
from depends.auth import require_teacher_access
from depends.services import (
    get_calendar_template_apply_service,
    get_calendar_template_create_service,
    get_calendar_template_service,
)

router = APIRouter(
    prefix="/calendar-templates",
    tags=["CalendarTemplates"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_calendar_templates(
    service: Annotated[CalendarTemplateService, Depends(get_calendar_template_service)],
) -> list[CalendarTemplateCard]:
    return await service.list_templates()


@router.post("")
async def create_calendar_template(
    payload: CalendarTemplateCreateRequest,
    service: Annotated[CalendarTemplateService, Depends(get_calendar_template_create_service)],
) -> CalendarTemplateCard:
    return await service.create_template(payload)


@router.post("/{template_id}")
async def rename_calendar_template(
    template_id: Annotated[UUID, Path(description="Идентификатор шаблона расписания")],
    payload: CalendarTemplateRenameRequest,
    service: Annotated[CalendarTemplateService, Depends(get_calendar_template_service)],
) -> CalendarTemplateCard:
    return await service.rename_template(template_id, payload)


@router.delete("/{template_id}")
async def delete_calendar_template(
    template_id: Annotated[UUID, Path(description="Идентификатор шаблона расписания")],
    service: Annotated[CalendarTemplateService, Depends(get_calendar_template_service)],
) -> CalendarTemplateDeleteResponse:
    return await service.delete_template(template_id)


@router.post("/{template_id}/apply")
async def apply_calendar_template(
    template_id: Annotated[UUID, Path(description="Идентификатор применяемого шаблона расписания")],
    payload: CalendarTemplateApplyRequest,
    service: Annotated[CalendarTemplateService, Depends(get_calendar_template_apply_service)],
) -> CalendarTemplateApplyResponse:
    return await service.apply_template(template_id, payload)
