from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Response

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas import AuthTokenPair
from core.schemas.api import AuthActionResponse, AuthStatusResponse, TeacherLoginRequest
from core.services import AuthService
from depends.services import get_auth_service
from settings import auth_settings, settings

ACCESS_TOKEN_COOKIE = "access_token"
REFRESH_TOKEN_COOKIE = "refresh_token"
NO_STORE_HEADER = "no-store"

router = APIRouter(prefix="/auth", tags=["Auth"])


def _is_secure_cookie() -> bool:
    if auth_settings.cookie_secure is not None:
        return auth_settings.cookie_secure
    return not settings.debug


def _set_auth_cookies(response: Response, tokens: AuthTokenPair) -> None:
    secure = _is_secure_cookie()
    response.set_cookie(
        key=ACCESS_TOKEN_COOKIE,
        value=tokens.access_token,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/",
        max_age=auth_settings.access_token_expires_in_minutes * 60,
    )
    response.set_cookie(
        key=REFRESH_TOKEN_COOKIE,
        value=tokens.refresh_token,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/",
        max_age=auth_settings.refresh_token_expires_in_days * 24 * 60 * 60,
    )


def _clear_auth_cookies(response: Response) -> None:
    secure = _is_secure_cookie()
    for key in (ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE):
        response.delete_cookie(
            key=key,
            path="/",
            httponly=True,
            secure=secure,
            samesite="lax",
        )


@router.get("/status")
def get_auth_status(
    response: Response,
    service: Annotated[AuthService, Depends(get_auth_service)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> AuthStatusResponse:
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return service.get_status(access_token)


@router.post("/login", responses=UNAUTHORIZED_RESPONSE)
def login_teacher(
    payload: TeacherLoginRequest,
    response: Response,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthActionResponse:
    tokens = service.login(payload.password)
    _set_auth_cookies(response, tokens)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return AuthActionResponse()


@router.post("/refresh", responses=UNAUTHORIZED_RESPONSE)
def refresh_teacher_session(
    response: Response,
    service: Annotated[AuthService, Depends(get_auth_service)],
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> AuthActionResponse:
    tokens = service.refresh(refresh_token)
    _set_auth_cookies(response, tokens)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return AuthActionResponse()


@router.post("/logout")
def logout_teacher(response: Response) -> AuthActionResponse:
    _clear_auth_cookies(response)
    response.headers["Cache-Control"] = NO_STORE_HEADER
    return AuthActionResponse()
