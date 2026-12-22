from __future__ import annotations

from typing import Protocol
from uuid import UUID

from core.entities import CalendarTemplateWeek

from .base_repository_protocol import BaseRepositoryProtocol


class CalendarTemplateWeekRepositoryProtocol(BaseRepositoryProtocol[CalendarTemplateWeek], Protocol):
    """Протокол репозитория недель шаблона; вызывающий держит блокировку строки шаблона при изменениях."""

    async def list_for_template(self, template_id: UUID) -> list[CalendarTemplateWeek]:
        """Возвращает недели шаблона по возрастанию позиции."""
        ...

    async def shift_positions(self, template_id: UUID, *, after_position: int, delta: int) -> None:
        """Одним UPDATE сдвигает на delta позиции недель шаблона, стоящих после after_position."""
        ...

    async def swap_positions(self, first_id: UUID, second_id: UUID) -> None:
        """Одним UPDATE меняет местами позиции двух недель."""
        ...
