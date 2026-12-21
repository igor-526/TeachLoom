from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import Student

from .base_repository_protocol import BaseRepositoryProtocol


class StudentRepositoryProtocol(BaseRepositoryProtocol[Student], Protocol):
    """Протокол репозитория учеников; базовые get_by_id/get_all возвращают и мягко удалённых."""

    async def list_active(self) -> list[Student]:
        """Возвращает всех не удалённых учеников без гарантии порядка."""
        ...

    async def get_active(self, student_id: UUID) -> Student | None:
        """Возвращает не удалённого ученика; для неизвестного или удалённого — None."""
        ...

    async def get_active_by_ids(self, student_ids: Sequence[UUID]) -> dict[UUID, Student]:
        """Возвращает не удалённых учеников из набора; неизвестные и удалённые в словарь не попадают."""
        ...
