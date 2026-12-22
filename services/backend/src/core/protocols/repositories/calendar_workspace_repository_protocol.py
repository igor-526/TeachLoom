from __future__ import annotations

from typing import Protocol
from uuid import UUID

from core.entities import CalendarWorkspace

from .base_repository_protocol import BaseRepositoryProtocol


class CalendarWorkspaceRepositoryProtocol(BaseRepositoryProtocol[CalendarWorkspace], Protocol):
    """Протокол репозитория воркспейсов; базовые get_by_id/get_all возвращают и мягко удалённые."""

    async def list_active(self) -> list[CalendarWorkspace]:
        """Возвращает все не удалённые воркспейсы без гарантии порядка."""
        ...

    async def get_active(self, workspace_id: UUID) -> CalendarWorkspace | None:
        """Возвращает не удалённый воркспейс; для неизвестного или удалённого — None."""
        ...

    async def lock(self) -> None:
        """Сериализует изменения воркспейсов и создание занятий транзакционной advisory-блокировкой."""
        ...
