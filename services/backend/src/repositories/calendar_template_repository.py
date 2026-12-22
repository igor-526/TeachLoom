from uuid import UUID

from sqlalchemy import func, select

from core.entities import CalendarTemplate
from models import calendar_templates_table

from .abstract_repository import AbstractRepository

# Ключ pg_advisory_xact_lock создания и переименования шаблонов; отличается от ключей папок, учеников,
# воркспейсов и сидирования. Применение шаблона его не берёт, поэтому не ждёт правки наименований.
CALENDAR_TEMPLATES_LOCK_KEY = 7_310_014_216_513_020_015


class CalendarTemplateRepository(AbstractRepository[CalendarTemplate]):
    """Репозиторий шаблонов расписания в PostgreSQL; недели и занятия удаляет каскад БД."""

    table = calendar_templates_table
    entity = CalendarTemplate

    async def lock_names(self) -> None:
        await self.session.execute(select(func.pg_advisory_xact_lock(CALENDAR_TEMPLATES_LOCK_KEY)))

    async def get_for_update(self, template_id: UUID) -> CalendarTemplate | None:
        stmt = select(self.table).where(self.table.c.id == template_id).with_for_update()
        rows = await self.session.execute(stmt)
        mapping = rows.mappings().first()
        return None if mapping is None else self.entity.model_validate(dict(mapping))
