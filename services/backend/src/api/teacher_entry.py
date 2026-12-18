from typing import Annotated

from fastapi import APIRouter, Depends, Response
from fastapi.responses import RedirectResponse

from api.auth import NO_STORE_HEADER, is_secure_cookie
from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import TeacherEntryResponse
from core.services import AuthService, TeacherEntryService
from depends.auth import require_teacher_access
from depends.services import get_auth_service, get_teacher_entry_service
from settings import auth_settings

TEACHER_SESSION_COOKIE = "tl_teacher_session"

router = APIRouter(tags=["TeacherEntry"])


@router.post(
    "/projects/{project_name}/teacher-entry",
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)
async def create_teacher_entry(
    project_name: str,
    response: Response,
    service: Annotated[TeacherEntryService, Depends(get_teacher_entry_service)],
) -> TeacherEntryResponse:
    result = await service.create_entry(project_name)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return result


@router.get(
    "/teacher-entry/exchange",
    status_code=302,
    response_class=RedirectResponse,
    responses={
        302: {"description": "Перенаправление на презентацию с установкой cookie преподавателя"},
        **UNAUTHORIZED_RESPONSE,
    },
)
async def exchange_teacher_entry(
    service: Annotated[TeacherEntryService, Depends(get_teacher_entry_service)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
    ticket: str | None = None,
) -> RedirectResponse:
    location = await service.exchange_ticket(ticket)
    token = auth_service.issue_presentations_token()
    redirect = RedirectResponse(url=location, status_code=302)
    redirect.set_cookie(
        key=TEACHER_SESSION_COOKIE,
        value=token,
        httponly=True,
        secure=is_secure_cookie(),
        samesite="lax",
        path="/",
        max_age=auth_settings.refresh_token_expires_in_days * 24 * 60 * 60,
    )
    redirect.headers["Cache-Control"] = NO_STORE_HEADER
    return redirect
