from __future__ import annotations

from datetime import datetime
from typing import Protocol
from uuid import UUID

from core.entities import CalendarEvent

from .base_repository_protocol import BaseRepositoryProtocol


class CalendarEventRepositoryProtocol(BaseRepositoryProtocol[CalendarEvent], Protocol):
    """Протокол репозитория занятий; базовые get_by_id/get_all возвращают и мягко удалённые."""

    async def get_active(self, event_id: UUID) -> CalendarEvent | None:
        """Возвращает только активное занятие по UUID."""
        ...

    async def update_fields_active(self, event: CalendarEvent, fields: set[str]) -> CalendarEvent | None:
        """Записывает выбранные поля карточки, только если занятие всё ещё активно."""
        ...

    async def list_active_in_range(
        self, workspace_id: UUID, range_start: datetime, range_end: datetime
    ) -> list[CalendarEvent]:
        """Возвращает не удалённые занятия воркспейса, пересекающие [range_start, range_end), по началу и id."""
        ...

    async def update_time_active(self, event_id: UUID, starts_at: datetime, ends_at: datetime) -> CalendarEvent | None:
        """Меняет время не удалённого занятия; для неизвестного или удалённого — None без изменений."""
        ...

    async def soft_delete_active(self, event_id: UUID) -> bool:
        """Мягко удаляет не удалённое занятие; False — занятие неизвестно или уже удалено."""
        ...

    async def soft_delete_for_workspace(self, workspace_id: UUID) -> None:
        """Мягко удаляет все не удалённые занятия воркспейса."""
        ...

    async def update_status_active(self, event_id: UUID, status_id: UUID | None) -> CalendarEvent | None: ...

    async def update_details_active(
        self, event_id: UUID, status_id: UUID | None, comment: str | None
    ) -> CalendarEvent | None:
        """Меняет статус и комментарий одной операцией; для неизвестного или удалённого занятия возвращает None."""
        ...

    async def clear_status(self, status_id: UUID) -> None:
        """Снимает статус со всех занятий, в том числе мягко удалённых."""
        ...
