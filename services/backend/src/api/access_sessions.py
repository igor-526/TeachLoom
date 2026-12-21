from datetime import datetime
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Cookie, Depends, Header, Query, Response

from api.auth import NO_STORE_HEADER, is_secure_cookie
from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import AccessSessionPingResponse, ProjectAccessSessionsResponse
from core.services import AccessSessionService, AuthService
from depends.auth import require_teacher_access
from depends.services import get_access_session_service, get_auth_service

ACCESS_SESSION_COOKIE = "tl_session"

router = APIRouter(tags=["AccessSessions"])


@router.post("/access-sessions/ping", responses=UNAUTHORIZED_RESPONSE)
async def ping_access_session(
    response: Response,
    service: Annotated[AccessSessionService, Depends(get_access_session_service)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
    x_original_uri: Annotated[str | None, Header(alias="X-Original-URI")] = None,
    x_real_ip: Annotated[str | None, Header(alias="X-Real-IP")] = None,
    user_agent: Annotated[str | None, Header(alias="User-Agent")] = None,
    tl_teacher_session: Annotated[str | None, Cookie()] = None,
    tl_project_access: Annotated[str | None, Cookie()] = None,
    tl_session: Annotated[str | None, Cookie()] = None,
) -> AccessSessionPingResponse:
    is_teacher = auth_service.verify_presentations_token(tl_teacher_session)
    grant = await service.ping(
        original_uri=x_original_uri,
        is_teacher=is_teacher,
        access_cookie=tl_project_access,
        session_cookie=tl_session,
        client_ip=x_real_ip,
        user_agent=user_agent,
    )
    if grant is not None:
        # Без max_age: актуальность сессии определяет серверный TTL от последнего пинга.
        response.set_cookie(
            key=ACCESS_SESSION_COOKIE,
            value=str(grant.session_id),
            httponly=True,
            secure=is_secure_cookie(),
            samesite="lax",
            path=f"/{quote(grant.project_name, safe='')}/",
        )
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return AccessSessionPingResponse()


@router.get(
    "/projects/{project_name}/access-sessions",
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)
async def list_project_access_sessions(
    project_name: str,
    response: Response,
    service: Annotated[AccessSessionService, Depends(get_access_session_service)],
    date_from: Annotated[
        datetime,
        Query(alias="from", description="Начало периода включительно, ISO 8601 с часовым поясом"),
    ],
    date_to: Annotated[
        datetime,
        Query(alias="to", description="Конец периода не включительно, ISO 8601 с часовым поясом"),
    ],
) -> list[ProjectAccessSessionsResponse]:
    result = await service.list_project_sessions(project_name, date_from, date_to)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return result
