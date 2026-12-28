from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Response

from api import calendar_events, calendar_workspaces, student_groups, students
from api.responses import NO_STORE_HEADER, UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    CalendarEventCard,
    CalendarEventUpdateRequest,
    CalendarStatus,
    IntegrationMeResponse,
    StudentCard,
    StudentDetail,
    StudentGroupCard,
    StudentGroupDetail,
    StudentGroupUpdateRequest,
    StudentUpdateRequest,
)
from core.services import CalendarEventService, CalendarStatusSettingsService, StudentGroupService, StudentService
from depends.auth import require_integration_access
from depends.services import (
    get_calendar_event_create_service,
    get_calendar_event_service,
    get_calendar_status_settings_service,
    get_student_group_service,
    get_student_service,
)


def disable_caching(response: Response) -> None:
    response.headers["Cache-Control"] = NO_STORE_HEADER


router = APIRouter(
    prefix="/api/integrations",
    tags=["Integrations"],
    dependencies=[Depends(require_integration_access), Depends(disable_caching)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("/me")
async def get_integration_me() -> IntegrationMeResponse:
    return IntegrationMeResponse()


@router.get("/students")
async def list_integration_students(
    service: Annotated[StudentService, Depends(get_student_service)],
    search: Annotated[str | None, Query(description="Подстроки частей ФИО через пробел, до 200 символов")] = None,
) -> list[StudentCard]:
    return await service.list_students(search)


router.add_api_route("/students/tree", students.get_students_tree, methods=["GET"])
router.add_api_route("/students", students.create_student, methods=["POST"])
router.add_api_route("/students/{student_id}", students.get_student, methods=["GET"])
router.add_api_route("/students/{student_id}", students.delete_student, methods=["DELETE"])


@router.post("/students/{student_id}")
async def update_integration_student(
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    payload: StudentUpdateRequest,
    service: Annotated[StudentService, Depends(get_student_service)],
) -> StudentDetail:
    return await service.update_student_fields(student_id, payload)


@router.get("/student-groups")
async def list_integration_student_groups(
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
    search: Annotated[str | None, Query(description="Подстрока наименования группы, до 200 символов")] = None,
) -> list[StudentGroupCard]:
    return await service.list_groups(search)


router.add_api_route("/student-groups", student_groups.create_student_group, methods=["POST"])
router.add_api_route("/student-groups/{group_id}", student_groups.get_student_group, methods=["GET"])
router.add_api_route("/student-groups/{group_id}", student_groups.delete_student_group, methods=["DELETE"])


@router.post("/student-groups/{group_id}")
async def update_integration_student_group(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    payload: StudentGroupUpdateRequest,
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.update_group_fields(group_id, payload)


@router.post("/student-groups/{group_id}/members/{student_id}")
async def add_integration_student_group_member(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.set_member(group_id, student_id, included=True)


@router.delete("/student-groups/{group_id}/members/{student_id}")
async def remove_integration_student_group_member(
    group_id: Annotated[UUID, Path(description="Идентификатор группы учеников")],
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    service: Annotated[StudentGroupService, Depends(get_student_group_service)],
) -> StudentGroupDetail:
    return await service.set_member(group_id, student_id, included=False)


router.add_api_route("/calendar-workspaces", calendar_workspaces.list_calendar_workspaces, methods=["GET"])
router.add_api_route(
    "/calendar-workspaces/{workspace_id}/events", calendar_events.list_calendar_events, methods=["GET"]
)
router.add_api_route(
    "/calendar-workspaces/{workspace_id}/events", calendar_events.create_calendar_event, methods=["POST"]
)
router.add_api_route("/calendar-events/{event_id}", calendar_events.delete_calendar_event, methods=["DELETE"])


@router.get("/calendar-statuses")
async def list_integration_calendar_statuses(
    service: Annotated[CalendarStatusSettingsService, Depends(get_calendar_status_settings_service)],
) -> list[CalendarStatus]:
    return (await service.read()).statuses


@router.get("/calendar-events/{event_id}")
async def get_integration_calendar_event(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    service: Annotated[CalendarEventService, Depends(get_calendar_event_service)],
) -> CalendarEventCard:
    return await service.get_event(event_id)


@router.post("/calendar-events/{event_id}")
async def update_integration_calendar_event(
    event_id: Annotated[UUID, Path(description="Идентификатор занятия")],
    payload: CalendarEventUpdateRequest,
    service: Annotated[CalendarEventService, Depends(get_calendar_event_create_service)],
) -> CalendarEventCard:
    return await service.update_event(event_id, payload)
