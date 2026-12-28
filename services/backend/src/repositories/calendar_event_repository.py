from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import false, select, update

from core.entities import CalendarEvent
from models import calendar_events_table

from .abstract_repository import AbstractRepository


class CalendarEventRepository(AbstractRepository[CalendarEvent]):
    """Репозиторий занятий расписания в PostgreSQL; строки только мягко удаляются.

    Изменения по занятию — условный UPDATE по не удалённой строке: базовый update() перезаписал бы
    is_deleted и «воскресил» занятие, удалённое параллельно вместе с воркспейсом.
    """

    table = calendar_events_table
    entity = CalendarEvent

    async def get_active(self, event_id: UUID) -> CalendarEvent | None:
        columns = self.table.c
        stmt = select(self.table).where(columns.id == event_id, columns.is_deleted == false())
        mapping = (await self.session.execute(stmt)).mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))

    async def update_fields_active(self, event: CalendarEvent, fields: set[str]) -> CalendarEvent | None:
        return await self._update_active(event.id, **event.model_dump(include=fields))

    async def list_active_in_range(
        self, workspace_id: UUID, range_start: datetime, range_end: datetime
    ) -> list[CalendarEvent]:
        columns = self.table.c
        stmt = (
            select(self.table)
            .where(
                columns.workspace_id == workspace_id,
                columns.is_deleted == false(),
                columns.starts_at < range_end,
                columns.ends_at > range_start,
            )
            .order_by(columns.starts_at, columns.id)
        )
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def update_time_active(self, event_id: UUID, starts_at: datetime, ends_at: datetime) -> CalendarEvent | None:
        return await self._update_active(event_id, starts_at=starts_at, ends_at=ends_at)

    async def _update_active(self, event_id: UUID, **values: UUID | datetime | str | None) -> CalendarEvent | None:
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(columns.id == event_id, columns.is_deleted == false())
            .values(**values, updated_at=datetime.now(UTC))
            .returning(*columns)
        )
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))

    async def soft_delete_active(self, event_id: UUID) -> bool:
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(columns.id == event_id, columns.is_deleted == false())
            .values(is_deleted=True, deleted_at=datetime.now(UTC))
            .returning(columns.id)
        )
        rows = await self.session.execute(stmt)
        return rows.scalars().first() is not None

    async def soft_delete_for_workspace(self, workspace_id: UUID) -> None:
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(columns.workspace_id == workspace_id, columns.is_deleted == false())
            .values(is_deleted=True, deleted_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)

    async def update_status_active(self, event_id: UUID, status_id: UUID | None) -> CalendarEvent | None:
        return await self._update_active(event_id, status_id=status_id)

    async def update_details_active(
        self, event_id: UUID, status_id: UUID | None, comment: str | None
    ) -> CalendarEvent | None:
        return await self._update_active(event_id, status_id=status_id, comment=comment)

    async def clear_status(self, status_id: UUID) -> None:
        await self.session.execute(
            update(self.table)
            .where(self.table.c.status_id == status_id)
            .values(status_id=None, updated_at=datetime.now(UTC))
        )
