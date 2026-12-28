from typing import Protocol
from uuid import UUID

from core.schemas.api import (
    DeleteResponse,
    StudentGroupCard,
    StudentGroupCreate,
    StudentGroupDetail,
    StudentGroupUpdate,
)


class StudentGroupRepositoryProtocol(Protocol):
    async def list_student_groups(self, token: str, search: str | None) -> list[StudentGroupCard]: ...

    async def get_student_group(self, token: str, group_id: UUID) -> StudentGroupDetail: ...

    async def create_student_group(self, token: str, payload: StudentGroupCreate) -> StudentGroupDetail: ...

    async def update_student_group(
        self, token: str, group_id: UUID, payload: StudentGroupUpdate
    ) -> StudentGroupDetail: ...

    async def delete_student_group(self, token: str, group_id: UUID) -> DeleteResponse: ...

    async def add_student_group_member(self, token: str, group_id: UUID, student_id: UUID) -> StudentGroupDetail: ...

    async def remove_student_group_member(
        self, token: str, group_id: UUID, student_id: UUID
    ) -> StudentGroupDetail: ...
