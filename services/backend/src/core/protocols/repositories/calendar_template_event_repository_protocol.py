from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import CalendarTemplateEvent

from .base_repository_protocol import BaseRepositoryProtocol


class CalendarTemplateEventRepositoryProtocol(BaseRepositoryProtocol[CalendarTemplateEvent], Protocol):
    """Протокол репозитория занятий шаблона; строки удаляются физически."""

    async def list_for_week(self, week_id: UUID) -> list[CalendarTemplateEvent]:
        """Возвращает занятия недели по дню, началу и id."""
        ...

    async def list_for_weeks(self, week_ids: Sequence[UUID]) -> list[CalendarTemplateEvent]:
        """Возвращает занятия набора недель по дню, началу и id; пустой набор — пустой список без запроса."""
        ...

    async def delete_for_week(self, week_id: UUID) -> None:
        """Удаляет все занятия недели."""
        ...

    async def update_time(
        self, event_id: UUID, weekday: int, start_minute: int, end_minute: int
    ) -> CalendarTemplateEvent | None:
        """Меняет день и минуты занятия; для неизвестного — None без изменений."""
        ...
