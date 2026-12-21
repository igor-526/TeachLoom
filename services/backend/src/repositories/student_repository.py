from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import false, select

from core.entities import Student
from models import students_table

from .abstract_repository import AbstractRepository


class StudentRepository(AbstractRepository[Student]):
    """Репозиторий учеников в PostgreSQL; чтения *_active видят только не удалённых."""

    table = students_table
    entity = Student

    async def list_active(self) -> list[Student]:
        stmt = select(self.table).where(self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_active(self, student_id: UUID) -> Student | None:
        stmt = select(self.table).where(self.table.c.id == student_id, self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))

    async def get_active_by_ids(self, student_ids: Sequence[UUID]) -> dict[UUID, Student]:
        if not student_ids:
            return {}
        stmt = select(self.table).where(self.table.c.id.in_(student_ids), self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        return {row["id"]: self.entity.model_validate(dict(row)) for row in rows.mappings().all()}
