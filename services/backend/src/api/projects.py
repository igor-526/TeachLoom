from typing import Annotated

from fastapi import APIRouter, Depends

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import ProjectCard, ProjectDetail
from core.services import ProjectsService
from depends.auth import require_teacher_access
from depends.services import get_projects_service

router = APIRouter(
    prefix="/projects",
    tags=["Projects"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
def list_projects(service: Annotated[ProjectsService, Depends(get_projects_service)]) -> list[ProjectCard]:
    return service.list_projects()


@router.get("/{project_name}")
def get_project(
    project_name: str, service: Annotated[ProjectsService, Depends(get_projects_service)]
) -> ProjectDetail:
    return service.get_project(project_name)
