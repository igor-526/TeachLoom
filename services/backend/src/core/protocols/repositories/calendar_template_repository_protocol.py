from __future__ import annotations

from typing import Protocol
from uuid import UUID

from core.entities import CalendarTemplate

from .base_repository_protocol import BaseRepositoryProtocol


class CalendarTemplateRepositoryProtocol(BaseRepositoryProtocol[CalendarTemplate], Protocol):
    """Протокол репозитория шаблонов расписания; строки удаляются физически с каскадом недель и занятий."""

    async def lock_names(self) -> None:
        """Сериализует создание и переименование шаблонов транзакционной advisory-блокировкой."""
        ...

    async def get_for_update(self, template_id: UUID) -> CalendarTemplate | None:
        """Блокирует строку шаблона до конца транзакции и возвращает её; для неизвестного — None."""
        ...
