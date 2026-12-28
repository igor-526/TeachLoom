import httpx2

from core.services import CalendarService, StudentGroupService, StudentService, WhoamiService
from depends.repositories import (
    get_calendar_repository,
    get_student_group_repository,
    get_student_repository,
    get_whoami_repository,
)


def get_whoami_service(client: httpx2.AsyncClient) -> WhoamiService:
    return WhoamiService(get_whoami_repository(client))


def get_student_service(client: httpx2.AsyncClient) -> StudentService:
    return StudentService(get_student_repository(client))


def get_student_group_service(client: httpx2.AsyncClient) -> StudentGroupService:
    return StudentGroupService(get_student_group_repository(client))


def get_calendar_service(client: httpx2.AsyncClient) -> CalendarService:
    return CalendarService(get_calendar_repository(client))
