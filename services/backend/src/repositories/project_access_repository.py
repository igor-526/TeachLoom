from datetime import datetime

from sqlalchemy import or_, select

from core.entities import ProjectAccess
from models import project_accesses_table

from .abstract_repository import AbstractRepository


class ProjectAccessRepository(AbstractRepository[ProjectAccess]):
    """Репозиторий ссылок доступа учеников к проектам в PostgreSQL."""

    table = project_accesses_table
    entity = ProjectAccess

    async def list_active_by_project_name(self, project_name: str, now: datetime) -> list[ProjectAccess]:
        stmt = (
            select(self.table)
            .where(
                self.table.c.project_name == project_name,
                or_(self.table.c.expires_at.is_(None), self.table.c.expires_at > now),
            )
            .order_by(self.table.c.created_at.desc())
        )
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def list_by_project_name(self, project_name: str) -> list[ProjectAccess]:
        stmt = (
            select(self.table)
            .where(self.table.c.project_name == project_name)
            .order_by(self.table.c.created_at.desc())
        )
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_by_token(self, token: str) -> ProjectAccess | None:
        stmt = select(self.table).where(self.table.c.token == token)
        row = await self.session.execute(stmt)
        mapping = row.mappings().first()
        if mapping is None:
            return None
        return self.entity.model_validate(dict(mapping))
