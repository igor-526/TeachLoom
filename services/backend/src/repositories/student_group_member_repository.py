from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, Select, false, func, select, update

from core.entities import StudentGroupMember
from models import student_group_members_table, student_groups_table, students_table

from .abstract_repository import AbstractRepository

# Ключ pg_advisory_xact_lock изменений учеников и групп; отличается от ключа дерева папок.
STUDENTS_LOCK_KEY = 7_310_014_216_513_020_012


class StudentGroupMemberRepository(AbstractRepository[StudentGroupMember]):
    """Репозиторий членства учеников в группах в PostgreSQL; строки только мягко удаляются."""

    table = student_group_members_table
    entity = StudentGroupMember

    def _active(self, stmt: Select[Any]) -> Select[Any]:
        # Условие на все три флага защищает от рассогласования, если связь пережила удаление ученика или группы.
        members = self.table
        return (
            stmt.join(students_table, students_table.c.id == members.c.student_id)
            .join(student_groups_table, student_groups_table.c.id == members.c.group_id)
            .where(
                members.c.is_deleted == false(),
                students_table.c.is_deleted == false(),
                student_groups_table.c.is_deleted == false(),
            )
        )

    async def _soft_delete_where(self, *conditions: ColumnElement[bool]) -> None:
        stmt = (
            update(self.table)
            .where(*conditions, self.table.c.is_deleted == false())
            .values(is_deleted=True, deleted_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)
        await self.session.flush()

    async def _replace(
        self,
        owner_column: ColumnElement[UUID],
        owner_id: UUID,
        target_column: ColumnElement[UUID],
        target_ids: Sequence[UUID],
        build: Callable[[UUID], StudentGroupMember],
    ) -> None:
        stmt = select(target_column).where(owner_column == owner_id, self.table.c.is_deleted == false())
        current = set((await self.session.execute(stmt)).scalars().all())
        removed = current.difference(target_ids)
        if removed:
            await self._soft_delete_where(owner_column == owner_id, target_column.in_(removed))
        await self.bulk_create([build(target_id) for target_id in target_ids if target_id not in current])

    async def lock(self) -> None:
        await self.session.execute(select(func.pg_advisory_xact_lock(STUDENTS_LOCK_KEY)))

    async def list_active(self) -> list[StudentGroupMember]:
        rows = await self.session.execute(self._active(select(self.table)))
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def list_group_ids(self, student_id: UUID) -> list[UUID]:
        stmt = self._active(select(self.table.c.group_id)).where(self.table.c.student_id == student_id)
        rows = await self.session.execute(stmt)
        return list(rows.scalars().all())

    async def list_student_ids(self, group_id: UUID) -> list[UUID]:
        stmt = self._active(select(self.table.c.student_id)).where(self.table.c.group_id == group_id)
        rows = await self.session.execute(stmt)
        return list(rows.scalars().all())

    async def replace_for_student(self, student_id: UUID, group_ids: Sequence[UUID]) -> None:
        await self._replace(
            self.table.c.student_id,
            student_id,
            self.table.c.group_id,
            group_ids,
            lambda group_id: StudentGroupMember(student_id=student_id, group_id=group_id),
        )

    async def replace_for_group(self, group_id: UUID, student_ids: Sequence[UUID]) -> None:
        await self._replace(
            self.table.c.group_id,
            group_id,
            self.table.c.student_id,
            student_ids,
            lambda student_id: StudentGroupMember(student_id=student_id, group_id=group_id),
        )

    async def soft_delete_for_student(self, student_id: UUID) -> None:
        await self._soft_delete_where(self.table.c.student_id == student_id)

    async def soft_delete_pair(self, group_id: UUID, student_id: UUID) -> None:
        await self._soft_delete_where(self.table.c.group_id == group_id, self.table.c.student_id == student_id)

    async def soft_delete_for_group(self, group_id: UUID) -> None:
        await self._soft_delete_where(self.table.c.group_id == group_id)
