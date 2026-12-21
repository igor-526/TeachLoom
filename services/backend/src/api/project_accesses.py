from typing import Annotated
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Cookie, Depends, Header, Response

from api.auth import NO_STORE_HEADER, is_secure_cookie
from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CreateProjectAccessRequest,
    ProjectAccessActionResponse,
    ProjectAccessResponse,
)
from core.services import AuthService, ProjectAccessService
from depends.auth import require_teacher_access
from depends.services import get_auth_service, get_project_access_service

PROJECT_ACCESS_COOKIE = "tl_project_access"

router = APIRouter(tags=["ProjectAccesses"])


@router.get("/project-accesses/verify", responses=UNAUTHORIZED_RESPONSE)
async def verify_project_access(
    response: Response,
    service: Annotated[ProjectAccessService, Depends(get_project_access_service)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
    x_original_uri: Annotated[str | None, Header(alias="X-Original-URI")] = None,
    tl_teacher_session: Annotated[str | None, Cookie()] = None,
    tl_project_access: Annotated[str | None, Cookie()] = None,
) -> ProjectAccessActionResponse:
    is_teacher = auth_service.verify_presentations_token(tl_teacher_session)
    result = await service.verify_access(
        original_uri=x_original_uri,
        is_teacher=is_teacher,
        access_cookie=tl_project_access,
    )
    grant = result.cookie_grant
    if grant is not None:
        response.set_cookie(
            key=PROJECT_ACCESS_COOKIE,
            value=grant.token,
            httponly=True,
            secure=is_secure_cookie(),
            samesite="lax",
            path=f"/{quote(grant.project_name, safe='')}/",
            max_age=grant.max_age,
        )
    response.headers["Cache-Control"] = NO_STORE_HEADER
    # Срок кэша решения в nginx; путь 401 идёт через обработчик исключений и этого заголовка не получает.
    response.headers["X-Accel-Expires"] = str(result.cache_ttl_seconds)
    return ProjectAccessActionResponse()


@router.delete(
    "/project-accesses/{access_id}",
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)
async def revoke_project_access(
    access_id: UUID,
    response: Response,
    service: Annotated[ProjectAccessService, Depends(get_project_access_service)],
) -> ProjectAccessActionResponse:
    result = await service.revoke_access(access_id)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return result


@router.get(
    "/projects/{project_name}/accesses",
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)
async def list_project_accesses(
    project_name: str,
    response: Response,
    service: Annotated[ProjectAccessService, Depends(get_project_access_service)],
) -> list[ProjectAccessResponse]:
    result = await service.list_accesses(project_name)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return result


@router.post(
    "/projects/{project_name}/accesses",
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)
async def create_project_access(
    project_name: str,
    payload: CreateProjectAccessRequest,
    response: Response,
    service: Annotated[ProjectAccessService, Depends(get_project_access_service)],
) -> ProjectAccessResponse:
    result = await service.create_access(
        project_name=project_name,
        name=payload.name,
        duration_hours=payload.duration_hours,
    )
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return result
