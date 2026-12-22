from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import CalendarWorkspaceCard, CalendarWorkspaceDeleteResponse, CalendarWorkspaceWriteRequest
from core.services import CalendarWorkspaceService
from depends.auth import require_teacher_access
from depends.services import get_calendar_workspace_delete_service, get_calendar_workspace_service

router = APIRouter(
    prefix="/calendar-workspaces",
    tags=["CalendarWorkspaces"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_calendar_workspaces(
    service: Annotated[CalendarWorkspaceService, Depends(get_calendar_workspace_service)],
) -> list[CalendarWorkspaceCard]:
    return await service.list_workspaces()


@router.post("")
async def create_calendar_workspace(
    payload: CalendarWorkspaceWriteRequest,
    service: Annotated[CalendarWorkspaceService, Depends(get_calendar_workspace_service)],
) -> CalendarWorkspaceCard:
    return await service.create_workspace(payload)


@router.post("/{workspace_id}")
async def rename_calendar_workspace(
    workspace_id: Annotated[UUID, Path(description="Идентификатор воркспейса расписания")],
    payload: CalendarWorkspaceWriteRequest,
    service: Annotated[CalendarWorkspaceService, Depends(get_calendar_workspace_service)],
) -> CalendarWorkspaceCard:
    return await service.rename_workspace(workspace_id, payload)


@router.delete("/{workspace_id}")
async def delete_calendar_workspace(
    workspace_id: Annotated[UUID, Path(description="Идентификатор воркспейса расписания")],
    service: Annotated[CalendarWorkspaceService, Depends(get_calendar_workspace_delete_service)],
) -> CalendarWorkspaceDeleteResponse:
    return await service.delete_workspace(workspace_id)
