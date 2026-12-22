from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarStatusOrderRequest,
    CalendarStatusRemoveRequest,
    CalendarStatusSettings,
    CalendarStatusWriteRequest,
)
from core.services import CalendarStatusSettingsService
from depends.auth import require_teacher_access
from depends.services import get_calendar_status_remove_service, get_calendar_status_settings_service

router = APIRouter(
    prefix="/user-settings",
    tags=["User settings"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/calendar-statuses")
async def read_calendar_statuses(
    service: Annotated[CalendarStatusSettingsService, Depends(get_calendar_status_settings_service)],
) -> CalendarStatusSettings:
    return await service.read()


@router.post("/{setting_id}/calendar-statuses")
async def write_calendar_status(
    setting_id: Annotated[UUID, Path(description="Идентификатор настройки статусов")],
    payload: CalendarStatusWriteRequest,
    service: Annotated[CalendarStatusSettingsService, Depends(get_calendar_status_settings_service)],
) -> CalendarStatusSettings:
    return await service.write(setting_id, payload)


@router.post("/{setting_id}/calendar-statuses/order")
async def reorder_calendar_statuses(
    setting_id: Annotated[UUID, Path(description="Идентификатор настройки статусов")],
    payload: CalendarStatusOrderRequest,
    service: Annotated[CalendarStatusSettingsService, Depends(get_calendar_status_settings_service)],
) -> CalendarStatusSettings:
    return await service.reorder(setting_id, payload.ids)


@router.post("/{setting_id}/calendar-statuses/remove")
async def remove_calendar_status(
    setting_id: Annotated[UUID, Path(description="Идентификатор настройки статусов")],
    payload: CalendarStatusRemoveRequest,
    service: Annotated[CalendarStatusSettingsService, Depends(get_calendar_status_remove_service)],
) -> CalendarStatusSettings:
    return await service.remove(setting_id, payload.id)
