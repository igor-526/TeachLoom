from uuid import UUID

from pydantic import TypeAdapter

from core.schemas.api import (
    DeleteResponse,
    StudentCard,
    StudentCreate,
    StudentDetail,
    StudentTreeSection,
    StudentUpdate,
)

from .integration_client import IntegrationClient

_STUDENT_CARDS = TypeAdapter(list[StudentCard])
_TREE_SECTIONS = TypeAdapter(list[StudentTreeSection])


class StudentRepository(IntegrationClient):
    async def list_students(self, token: str, search: str | None) -> list[StudentCard]:
        return await self._request(
            "GET",
            "students",
            token,
            _STUDENT_CARDS.validate_json,
            params={"search": search} if search is not None else None,
        )

    async def get_students_tree(self, token: str, search: str | None) -> list[StudentTreeSection]:
        return await self._request(
            "GET",
            "students/tree",
            token,
            _TREE_SECTIONS.validate_json,
            params={"search": search} if search is not None else None,
        )

    async def get_student(self, token: str, student_id: UUID) -> StudentDetail:
        return await self._request(
            "GET",
            f"students/{student_id}",
            token,
            StudentDetail.model_validate_json,
        )

    async def create_student(self, token: str, payload: StudentCreate) -> StudentDetail:
        return await self._request(
            "POST",
            "students",
            token,
            StudentDetail.model_validate_json,
            payload=payload,
        )

    async def update_student(self, token: str, student_id: UUID, payload: StudentUpdate) -> StudentDetail:
        return await self._request(
            "POST",
            f"students/{student_id}",
            token,
            StudentDetail.model_validate_json,
            payload=payload,
        )

    async def delete_student(self, token: str, student_id: UUID) -> DeleteResponse:
        return await self._request(
            "DELETE",
            f"students/{student_id}",
            token,
            DeleteResponse.model_validate_json,
        )
