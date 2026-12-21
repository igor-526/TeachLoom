from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from typing import Protocol
from uuid import UUID

from core.entities import AccessSession

from .base_repository_protocol import BaseRepositoryProtocol


class AccessSessionRepositoryProtocol(BaseRepositoryProtocol[AccessSession], Protocol):
    """Протокол репозитория сессий просмотра презентаций учениками."""

    async def touch_active(
        self,
        session_id: UUID,
        project_access_id: UUID,
        *,
        active_since: datetime,
        now: datetime,
        ip: str | None,
    ) -> bool:
        """Атомарно продлевает сессию ссылки, если её последний пинг позже active_since; иначе False."""
        ...

    async def list_by_access_ids_in_period(
        self,
        access_ids: Sequence[UUID],
        date_from: datetime,
        date_to: datetime,
    ) -> list[AccessSession]:
        """Возвращает сессии ссылок, пересекающие полуинтервал [date_from, date_to), по возрастанию начала."""
        ...
