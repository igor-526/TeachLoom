from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import StudentGroup

from .base_repository_protocol import BaseRepositoryProtocol


class StudentGroupRepositoryProtocol(BaseRepositoryProtocol[StudentGroup], Protocol):
    """Протокол репозитория групп учеников; базовые get_by_id/get_all возвращают и мягко удалённые."""

    async def list_active(self) -> list[StudentGroup]:
        """Возвращает все не удалённые группы без гарантии порядка."""
        ...

    async def get_active(self, group_id: UUID) -> StudentGroup | None:
        """Возвращает не удалённую группу; для неизвестной или удалённой — None."""
        ...

    async def get_active_by_ids(self, group_ids: Sequence[UUID]) -> dict[UUID, StudentGroup]:
        """Возвращает не удалённые группы из набора; неизвестные и удалённые в словарь не попадают."""
        ...
