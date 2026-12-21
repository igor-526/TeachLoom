from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update

from core.entities import AccessSession
from models import access_sessions_table

from .abstract_repository import AbstractRepository


class AccessSessionRepository(AbstractRepository[AccessSession]):
    """Репозиторий сессий просмотра презентаций учениками в PostgreSQL."""

    table = access_sessions_table
    entity = AccessSession

    async def touch_active(
        self,
        session_id: UUID,
        project_access_id: UUID,
        *,
        active_since: datetime,
        now: datetime,
        ip: str | None,
    ) -> bool:
        # Один UPDATE с инкрементом в SQL: пинги нескольких вкладок не теряют счётчик,
        # а протухшая или чужая сессия не продлевается.
        columns = self.table.c
        stmt = (
            update(self.table)
            .where(
                columns.id == session_id,
                columns.project_access_id == project_access_id,
                columns.last_seen_at > active_since,
            )
            .values(
                last_seen_at=now,
                last_ip=func.coalesce(ip, columns.last_ip),
                ping_count=columns.ping_count + 1,
            )
            .returning(columns.id)
        )
        row = await self.session.execute(stmt)
        await self.session.flush()
        return row.scalar_one_or_none() is not None

    async def list_by_access_ids_in_period(
        self,
        access_ids: Sequence[UUID],
        date_from: datetime,
        date_to: datetime,
    ) -> list[AccessSession]:
        if not access_ids:
            return []
        columns = self.table.c
        stmt = (
            select(self.table)
            .where(
                columns.project_access_id.in_(access_ids),
                columns.started_at < date_to,
                columns.last_seen_at >= date_from,
            )
            .order_by(columns.started_at, columns.id)
        )
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]
