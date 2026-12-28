from uuid import UUID

from pydantic import TypeAdapter

from core.schemas.api import (
    DeleteResponse,
    StudentGroupCard,
    StudentGroupCreate,
    StudentGroupDetail,
    StudentGroupUpdate,
)

from .integration_client import IntegrationClient

_GROUP_CARDS = TypeAdapter(list[StudentGroupCard])


class StudentGroupRepository(IntegrationClient):
    async def list_student_groups(self, token: str, search: str | None) -> list[StudentGroupCard]:
        return await self._request(
            "GET",
            "student-groups",
            token,
            _GROUP_CARDS.validate_json,
            params={"search": search} if search is not None else None,
        )

    async def get_student_group(self, token: str, group_id: UUID) -> StudentGroupDetail:
        return await self._request(
            "GET",
            f"student-groups/{group_id}",
            token,
            StudentGroupDetail.model_validate_json,
        )

    async def create_student_group(self, token: str, payload: StudentGroupCreate) -> StudentGroupDetail:
        return await self._request(
            "POST",
            "student-groups",
            token,
            StudentGroupDetail.model_validate_json,
            payload=payload,
        )

    async def update_student_group(
        self, token: str, group_id: UUID, payload: StudentGroupUpdate
    ) -> StudentGroupDetail:
        return await self._request(
            "POST",
            f"student-groups/{group_id}",
            token,
            StudentGroupDetail.model_validate_json,
            payload=payload,
        )

    async def delete_student_group(self, token: str, group_id: UUID) -> DeleteResponse:
        return await self._request(
            "DELETE",
            f"student-groups/{group_id}",
            token,
            DeleteResponse.model_validate_json,
        )

    async def add_student_group_member(self, token: str, group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await self._request(
            "POST",
            f"student-groups/{group_id}/members/{student_id}",
            token,
            StudentGroupDetail.model_validate_json,
        )

    async def remove_student_group_member(self, token: str, group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await self._request(
            "DELETE",
            f"student-groups/{group_id}/members/{student_id}",
            token,
            StudentGroupDetail.model_validate_json,
        )
