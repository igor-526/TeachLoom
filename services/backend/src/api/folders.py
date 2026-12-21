from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    FolderActionsRequest,
    FolderActionsResponse,
    FolderCard,
    FolderCreateRequest,
    FolderDetail,
    FolderSortBy,
    FolderUpdateRequest,
    SortDir,
)
from core.services import FolderService
from depends.auth import require_teacher_access
from depends.services import get_folder_actions_service, get_folder_service

router = APIRouter(
    prefix="/folders",
    tags=["Folders"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_folders(
    service: Annotated[FolderService, Depends(get_folder_service)],
    parent_id: Annotated[
        UUID | None,
        Query(description="Родительская папка, дети которой нужны; без параметра — папки корня"),
    ] = None,
    name: Annotated[
        str | None,
        Query(description="Регистронезависимое регулярное выражение для фильтрации по наименованию (до 200 символов)"),
    ] = None,
    description: Annotated[
        str | None,
        Query(description="Регистронезависимое регулярное выражение для фильтрации по описанию (до 200 символов)"),
    ] = None,
    sort_by: Annotated[
        FolderSortBy | None,
        Query(description="Поле одиночной сортировки: name или description; по умолчанию — по наименованию"),
    ] = None,
    sort_dir: Annotated[
        SortDir | None,
        Query(description="Направление сортировки: asc или desc (допустимо только вместе с sort_by)"),
    ] = None,
) -> list[FolderCard]:
    return await service.list_folders(
        parent_id=parent_id,
        name=name,
        description=description,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.post("")
async def create_folder(
    payload: FolderCreateRequest,
    service: Annotated[FolderService, Depends(get_folder_service)],
) -> FolderCard:
    return await service.create_folder(payload)


# Объявлен раньше POST /folders/{folder_id}: иначе Starlette сопоставит "actions" с folder_id и вернёт 400.
@router.post("/actions")
async def apply_folder_actions(
    payload: FolderActionsRequest,
    service: Annotated[FolderService, Depends(get_folder_actions_service)],
) -> FolderActionsResponse:
    return await service.apply_actions(payload)


@router.get("/{folder_id}")
async def get_folder(
    folder_id: Annotated[UUID, Path(description="Идентификатор папки")],
    service: Annotated[FolderService, Depends(get_folder_service)],
) -> FolderDetail:
    return await service.get_folder(folder_id)


@router.post("/{folder_id}")
async def update_folder(
    folder_id: Annotated[UUID, Path(description="Идентификатор папки")],
    payload: FolderUpdateRequest,
    service: Annotated[FolderService, Depends(get_folder_service)],
) -> FolderCard:
    return await service.update_folder(folder_id, payload)
