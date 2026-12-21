from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    StudentGroupCard,
    StudentGroupDeleteResponse,
    StudentGroupDetail,
    StudentGroupWriteRequest,
)
from core.services import StudentGroupService
from depends.auth import require_teacher_access
from depends.services import get_student_group_service

router = APIRouter(
    prefix="/student-groups",
    tags=["StudentGroups"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_student_groups(
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> list[StudentGroupCard]:
    return await service.list_groups()


@router.get("/{group_id}")
async def get_student_group(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.get_group(group_id)


@router.post("")
async def create_student_group(
    payload: StudentGroupWriteRequest,
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.create_group(payload)


@router.post("/{group_id}")
async def update_student_group(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    payload: StudentGroupWriteRequest,
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.update_group(group_id, payload)


@router.delete("/{group_id}")
async def delete_student_group(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDeleteResponse:
    return await service.delete_group(group_id)
