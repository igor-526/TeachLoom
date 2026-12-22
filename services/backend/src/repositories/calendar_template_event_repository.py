from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select, update

from core.entities import CalendarTemplateEvent
from models import calendar_template_events_table

from .abstract_repository import AbstractRepository


class CalendarTemplateEventRepository(AbstractRepository[CalendarTemplateEvent]):
    """Репозиторий занятий шаблона в PostgreSQL; строки удаляются физически."""

    table = calendar_template_events_table
    entity = CalendarTemplateEvent

    async def list_for_week(self, week_id: UUID) -> list[CalendarTemplateEvent]:
        return await self.list_for_weeks([week_id])

    async def list_for_weeks(self, week_ids: Sequence[UUID]) -> list[CalendarTemplateEvent]:
        if not week_ids:
            return []
        columns = self.table.c
        stmt = (
            select(self.table)
            .where(columns.week_id.in_(week_ids))
            .order_by(columns.weekday, columns.start_minute, columns.id)
        )
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def delete_for_week(self, week_id: UUID) -> None:
        await self.session.execute(delete(self.table).where(self.table.c.week_id == week_id))

    async def update_time(
        self, event_id: UUID, weekday: int, start_minute: int, end_minute: int
    ) -> CalendarTemplateEvent | None:
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(columns.id == event_id)
            .values(
                weekday=weekday,
                start_minute=start_minute,
                end_minute=end_minute,
                updated_at=datetime.now(UTC),
            )
            .returning(*columns)
        )
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))
