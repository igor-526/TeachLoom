from uuid import UUID

from sqlalchemy import false, func, select

from core.entities import CalendarWorkspace
from models import calendar_workspaces_table

from .abstract_repository import AbstractRepository

# Ключ pg_advisory_xact_lock записи расписания: изменения воркспейсов, создание и перенос занятий, применение
# шаблонов. Отличается от ключей папок, учеников, сидирования и наименований шаблонов.
CALENDAR_WORKSPACES_LOCK_KEY = 7_310_014_216_513_020_013


class CalendarWorkspaceRepository(AbstractRepository[CalendarWorkspace]):
    """Репозиторий воркспейсов расписания в PostgreSQL; чтения *_active видят только не удалённые."""

    table = calendar_workspaces_table
    entity = CalendarWorkspace

    async def list_active(self) -> list[CalendarWorkspace]:
        stmt = select(self.table).where(self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_active(self, workspace_id: UUID) -> CalendarWorkspace | None:
        stmt = select(self.table).where(self.table.c.id == workspace_id, self.table.c.is_deleted == false())
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))

    async def lock(self) -> None:
        await self.session.execute(select(func.pg_advisory_xact_lock(CALENDAR_WORKSPACES_LOCK_KEY)))
