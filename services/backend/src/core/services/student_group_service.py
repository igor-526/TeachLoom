from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from core.entities import Student, StudentGroup
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    StudentGroupMemberRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)
from core.schemas.api import (
    StudentGroupCard,
    StudentGroupDeleteResponse,
    StudentGroupDetail,
    StudentGroupWriteRequest,
)

from .student_service import UNGROUPED_NAME, ensure_unique_ids, fold_text, group_order_key, student_order_key

GROUP_NOT_FOUND_DETAIL = "Группа не найдена"


class StudentGroupService:
    """Сервис-владелец групп учеников: список, карточка, создание, изменение и мягкое удаление с составом."""

    def __init__(
        self,
        group_repository: StudentGroupRepositoryProtocol,
        student_repository: StudentRepositoryProtocol,
        member_repository: StudentGroupMemberRepositoryProtocol,
    ) -> None:
        self._groups = group_repository
        self._students = student_repository
        self._members = member_repository

    @staticmethod
    def _to_card(group: StudentGroup) -> StudentGroupCard:
        return StudentGroupCard(id=group.id, name=group.name, comment=group.comment)

    @classmethod
    def _to_detail(cls, group: StudentGroup, students: Sequence[Student]) -> StudentGroupDetail:
        return StudentGroupDetail(
            **cls._to_card(group).model_dump(),
            student_ids=[student.id for student in sorted(students, key=student_order_key)],
        )

    @staticmethod
    def _ensure_name_allowed(name: str) -> None:
        if fold_text(name) == fold_text(UNGROUPED_NAME):
            raise ClientError(f"Наименование «{UNGROUPED_NAME}» зарезервировано")

    async def _ensure_name_free(self, name: str, *, exclude: UUID | None = None) -> None:
        key = fold_text(name)
        for group in await self._groups.list_active():
            if group.id != exclude and fold_text(group.name) == key:
                raise ClientError("Группа с таким наименованием уже есть")

    async def _require_group(self, group_id: UUID) -> StudentGroup:
        group = await self._groups.get_active(group_id)
        if group is None:
            raise NotFoundError(GROUP_NOT_FOUND_DETAIL)
        return group

    async def _require_students(self, student_ids: Sequence[UUID]) -> list[Student]:
        students = await self._students.get_active_by_ids(student_ids)
        if len(students) != len(student_ids):
            raise ClientError("Указаны несуществующие ученики")
        return list(students.values())

    async def list_groups(self) -> list[StudentGroupCard]:
        groups = sorted(await self._groups.list_active(), key=group_order_key)
        return [self._to_card(group) for group in groups]

    async def get_group(self, group_id: UUID) -> StudentGroupDetail:
        group = await self._require_group(group_id)
        students = await self._students.get_active_by_ids(await self._members.list_student_ids(group_id))
        return self._to_detail(group, list(students.values()))

    async def create_group(self, payload: StudentGroupWriteRequest) -> StudentGroupDetail:
        now = datetime.now(UTC)
        group = StudentGroup(name=payload.name, comment=payload.comment, created_at=now, updated_at=now)
        self._ensure_name_allowed(group.name)
        ensure_unique_ids(payload.student_ids, "student_ids")
        await self._members.lock()
        await self._ensure_name_free(group.name)
        students = await self._require_students(payload.student_ids)
        await self._groups.create(group)
        await self._members.replace_for_group(group.id, payload.student_ids)
        return self._to_detail(group, students)

    async def update_group(self, group_id: UUID, payload: StudentGroupWriteRequest) -> StudentGroupDetail:
        changes = StudentGroup(name=payload.name, comment=payload.comment)
        self._ensure_name_allowed(changes.name)
        ensure_unique_ids(payload.student_ids, "student_ids")
        await self._members.lock()
        group = await self._require_group(group_id)
        await self._ensure_name_free(changes.name, exclude=group_id)
        students = await self._require_students(payload.student_ids)
        updated = await self._groups.update(
            group.model_copy(update={"name": changes.name, "comment": changes.comment})
        )
        await self._members.replace_for_group(group_id, payload.student_ids)
        return self._to_detail(updated, students)

    async def delete_group(self, group_id: UUID) -> StudentGroupDeleteResponse:
        await self._members.lock()
        await self._require_group(group_id)
        await self._members.soft_delete_for_group(group_id)
        await self._groups.soft_delete(group_id)
        return StudentGroupDeleteResponse()
