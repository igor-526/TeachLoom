from typing import Protocol
from uuid import UUID

from core.schemas.api import (
    DeleteResponse,
    StudentCard,
    StudentCreate,
    StudentDetail,
    StudentTreeSection,
    StudentUpdate,
)


class StudentRepositoryProtocol(Protocol):
    async def list_students(self, token: str, search: str | None) -> list[StudentCard]: ...

    async def get_students_tree(self, token: str, search: str | None) -> list[StudentTreeSection]: ...

    async def get_student(self, token: str, student_id: UUID) -> StudentDetail: ...

    async def create_student(self, token: str, payload: StudentCreate) -> StudentDetail: ...

    async def update_student(self, token: str, student_id: UUID, payload: StudentUpdate) -> StudentDetail: ...

    async def delete_student(self, token: str, student_id: UUID) -> DeleteResponse: ...
