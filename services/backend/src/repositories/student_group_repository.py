from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import false, select

from core.entities import StudentGroup
from models import student_groups_table

from .abstract_repository import AbstractRepository


class StudentGroupRepository(AbstractRepository[StudentGroup]):
    """Репозиторий групп учеников в PostgreSQL; чтения *_active видят только не удалённые группы."""

    table = student_groups_table
    entity = StudentGroup

    async def list_active(self) -> list[StudentGroup]:
        stmt = select(self.table).where(self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_active(self, group_id: UUID) -> StudentGroup | None:
        stmt = select(self.table).where(self.table.c.id == group_id, self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))

    async def get_active_by_ids(self, group_ids: Sequence[UUID]) -> dict[UUID, StudentGroup]:
        if not group_ids:
            return {}
        stmt = select(self.table).where(self.table.c.id.in_(group_ids), self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        return {row["id"]: self.entity.model_validate(dict(row)) for row in rows.mappings().all()}
