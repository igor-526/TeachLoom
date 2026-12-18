from __future__ import annotations

from datetime import datetime
from typing import Protocol

from core.entities import TeacherEntryTicket

from .base_repository_protocol import BaseRepositoryProtocol


class TeacherEntryTicketRepositoryProtocol(BaseRepositoryProtocol[TeacherEntryTicket], Protocol):
    """Протокол репозитория одноразовых тикетов входа преподавателя."""

    async def consume_by_hash(self, ticket_hash: str, now: datetime) -> str | None:
        """Атомарно погашает неиспользованный действующий тикет и возвращает project_name либо None."""
        ...

    async def delete_expired(self, now: datetime) -> None:
        """Удаляет истёкшие тикеты входа преподавателя."""
        ...
