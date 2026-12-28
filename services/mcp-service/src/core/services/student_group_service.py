from uuid import UUID

from core.protocols.repositories import StudentGroupRepositoryProtocol
from core.schemas.api import (
    DeleteResponse,
    StudentGroupCard,
    StudentGroupCreate,
    StudentGroupDetail,
    StudentGroupUpdate,
)


class StudentGroupService:
    def __init__(self, repository: StudentGroupRepositoryProtocol) -> None:
        self._repository = repository

    async def list_student_groups(self, token: str, search: str | None) -> list[StudentGroupCard]:
        return await self._repository.list_student_groups(token, search)

    async def get_student_group(self, token: str, group_id: UUID) -> StudentGroupDetail:
        return await self._repository.get_student_group(token, group_id)

    async def create_student_group(self, token: str, payload: StudentGroupCreate) -> StudentGroupDetail:
        return await self._repository.create_student_group(token, payload)

    async def update_student_group(
        self, token: str, group_id: UUID, payload: StudentGroupUpdate
    ) -> StudentGroupDetail:
        return await self._repository.update_student_group(token, group_id, payload)

    async def delete_student_group(self, token: str, group_id: UUID) -> DeleteResponse:
        return await self._repository.delete_student_group(token, group_id)

    async def add_student_group_member(self, token: str, group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await self._repository.add_student_group_member(token, group_id, student_id)

    async def remove_student_group_member(self, token: str, group_id: UUID, student_id: UUID) -> StudentGroupDetail:
        return await self._repository.remove_student_group_member(token, group_id, student_id)
