from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import ProjectCard, ProjectDetail, ProjectLanguage, ProjectSortBy, SortDir
from core.services import ProjectsService
from depends.auth import require_teacher_access
from depends.services import get_projects_list_service, get_projects_service

router = APIRouter(
    prefix="/projects",
    tags=["Projects"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_projects(
    service: Annotated[ProjectsService, Depends(get_projects_list_service)],
    folder_id: Annotated[
        UUID | None,
        Query(description="Папка, проекты которой нужно вернуть; без параметра — все проекты каталога (корень)"),
    ] = None,
    language: Annotated[
        list[ProjectLanguage] | None,
        Query(description='Фильтр по языку занятия (повторяемый параметр, логика ИЛИ): "EN", "CN" или ""'),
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
        ProjectSortBy | None,
        Query(description="Поле одиночной сортировки: language, name или description"),
    ] = None,
    sort_dir: Annotated[
        SortDir | None,
        Query(description="Направление сортировки: asc или desc (допустимо только вместе с sort_by)"),
    ] = None,
) -> list[ProjectCard]:
    return await service.list_projects(
        folder_id=folder_id,
        languages=language,
        name=name,
        description=description,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/{project_name}")
async def get_project(
    project_name: str, service: Annotated[ProjectsService, Depends(get_projects_service)]
) -> ProjectDetail:
    return await service.get_project(project_name)
