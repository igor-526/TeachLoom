from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from api.access_sessions import router as access_sessions_router
from api.auth import INTEGRATION_TOKEN_PATH
from api.auth import router as auth_router
from api.calendar_events import router as calendar_events_router
from api.calendar_template_events import router as calendar_template_events_router
from api.calendar_template_weeks import router as calendar_template_weeks_router
from api.calendar_templates import router as calendar_templates_router
from api.calendar_workspaces import router as calendar_workspaces_router
from api.folders import router as folders_router
from api.integrations import router as integrations_router
from api.project_accesses import router as project_accesses_router
from api.projects import router as projects_router
from api.responses import ERROR_CONTENT, NO_STORE_HEADER
from api.student_groups import router as student_groups_router
from api.students import router as students_router
from api.teacher_entry import router as teacher_entry_router
from api.user_settings import router as user_settings_router
from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from settings import settings
from utils.configure_sentry import configure_sentry
from utils.database import close_database
from utils.seeding import run_seeding

configure_sentry()


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncGenerator[None]:
    # Миграции выполняются раньше старта (make be-migrate, deploy.sh): без таблиц старт падает до приёма запросов.
    if settings.seeding_enabled:
        await run_seeding()
    yield
    await close_database()


class Application(FastAPI):
    def openapi(self) -> dict[str, Any]:
        schema = super().openapi()
        for path in schema["paths"].values():
            for operation in path.values():
                operation.get("responses", {}).pop("422", None)
        return schema


error_content = ERROR_CONTENT

app = Application(
    title=settings.app_title,
    debug=False,
    lifespan=lifespan,
    responses={
        400: {"description": "Bad Request", "content": error_content},
        404: {"description": "Not Found", "content": error_content},
        500: {"description": "Internal Server Error", "content": error_content},
    },
)

app.include_router(auth_router)
app.include_router(integrations_router)
app.include_router(projects_router)
app.include_router(project_accesses_router)
app.include_router(teacher_entry_router)
app.include_router(access_sessions_router)
app.include_router(folders_router)
app.include_router(students_router)
app.include_router(student_groups_router)
app.include_router(calendar_workspaces_router)
app.include_router(calendar_events_router)
app.include_router(user_settings_router)
app.include_router(calendar_templates_router)
app.include_router(calendar_template_weeks_router)
app.include_router(calendar_template_events_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.exception_handler(ClientError)
async def client_error_handler(request: Request, exc: ClientError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(NotFoundError)
async def not_found_error_handler(request: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(UnauthorizedError)
async def unauthorized_error_handler(request: Request, exc: UnauthorizedError) -> JSONResponse:
    return JSONResponse(
        status_code=401,
        content={"detail": str(exc)},
        headers={"Cache-Control": NO_STORE_HEADER},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": "Проверьте параметры запроса"})


@app.exception_handler(404)
async def route_not_found_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": "Ресурс не найден"})


@app.exception_handler(405)
async def method_not_allowed_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": "Запрос не может быть выполнен"})


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
    headers = {"Cache-Control": NO_STORE_HEADER} if request.url.path == INTEGRATION_TOKEN_PATH else None
    return JSONResponse(status_code=500, content={"detail": "На сервере произошла ошибка"}, headers=headers)
