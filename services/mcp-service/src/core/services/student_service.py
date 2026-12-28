from uuid import UUID

from core.protocols.repositories import StudentRepositoryProtocol
from core.schemas.api import (
    DeleteResponse,
    StudentCard,
    StudentCreate,
    StudentDetail,
    StudentTreeSection,
    StudentUpdate,
)


class StudentService:
    def __init__(self, repository: StudentRepositoryProtocol) -> None:
        self._repository = repository

    async def list_students(self, token: str, search: str | None) -> list[StudentCard]:
        return await self._repository.list_students(token, search)

    async def get_students_tree(self, token: str, search: str | None) -> list[StudentTreeSection]:
        return await self._repository.get_students_tree(token, search)

    async def get_student(self, token: str, student_id: UUID) -> StudentDetail:
        return await self._repository.get_student(token, student_id)

    async def create_student(self, token: str, payload: StudentCreate) -> StudentDetail:
        return await self._repository.create_student(token, payload)

    async def update_student(self, token: str, student_id: UUID, payload: StudentUpdate) -> StudentDetail:
        return await self._repository.update_student(token, student_id, payload)

    async def delete_student(self, token: str, student_id: UUID) -> DeleteResponse:
        return await self._repository.delete_student(token, student_id)
