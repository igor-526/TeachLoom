import httpx2

from repositories.calendar_repository import CalendarRepository
from repositories.student_group_repository import StudentGroupRepository
from repositories.student_repository import StudentRepository
from repositories.whoami_repository import WhoamiRepository


def get_whoami_repository(client: httpx2.AsyncClient) -> WhoamiRepository:
    return WhoamiRepository(client)


def get_student_repository(client: httpx2.AsyncClient) -> StudentRepository:
    return StudentRepository(client)


def get_student_group_repository(client: httpx2.AsyncClient) -> StudentGroupRepository:
    return StudentGroupRepository(client)


def get_calendar_repository(client: httpx2.AsyncClient) -> CalendarRepository:
    return CalendarRepository(client)
