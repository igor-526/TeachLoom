from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import case, select, update

from core.entities import CalendarTemplateWeek
from models import calendar_template_weeks_table

from .abstract_repository import AbstractRepository


class CalendarTemplateWeekRepository(AbstractRepository[CalendarTemplateWeek]):
    """Репозиторий недель шаблона в PostgreSQL.

    Уникальность (template_id, position) отложена до конца оператора, поэтому сдвиг и обмен позиций —
    один UPDATE без временных значений.
    """

    table = calendar_template_weeks_table
    entity = CalendarTemplateWeek

    async def list_for_template(self, template_id: UUID) -> list[CalendarTemplateWeek]:
        columns = self.table.c
        stmt = select(self.table).where(columns.template_id == template_id).order_by(columns.position)
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def shift_positions(self, template_id: UUID, *, after_position: int, delta: int) -> None:
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(columns.template_id == template_id, columns.position > after_position)
            .values(position=columns.position + delta, updated_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)

    async def swap_positions(self, first_id: UUID, second_id: UUID) -> None:
        columns = self.table.c
        first_position = select(columns.position).where(columns.id == first_id).scalar_subquery()
        second_position = select(columns.position).where(columns.id == second_id).scalar_subquery()
        stmt = (
            update(self.table)
            .where(columns.id.in_([first_id, second_id]))
            .values(
                position=case((columns.id == first_id, second_position), else_=first_position),
                updated_at=datetime.now(UTC),
            )
        )
        await self.session.execute(stmt)
