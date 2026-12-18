from datetime import datetime

from sqlalchemy import delete, update

from core.entities import TeacherEntryTicket
from models import teacher_entry_tickets_table

from .abstract_repository import AbstractRepository


class TeacherEntryTicketRepository(AbstractRepository[TeacherEntryTicket]):
    """Репозиторий одноразовых тикетов входа преподавателя в PostgreSQL."""

    table = teacher_entry_tickets_table
    entity = TeacherEntryTicket

    async def consume_by_hash(self, ticket_hash: str, now: datetime) -> str | None:
        stmt = (
            update(self.table)
            .where(
                self.table.c.ticket_hash == ticket_hash,
                self.table.c.used_at.is_(None),
                self.table.c.expires_at > now,
            )
            .values(used_at=now, updated_at=now)
            .returning(self.table.c.project_name)
        )
        row = await self.session.execute(stmt)
        await self.session.flush()
        return row.scalar_one_or_none()

    async def delete_expired(self, now: datetime) -> None:
        stmt = delete(self.table).where(self.table.c.expires_at <= now)
        await self.session.execute(stmt)
