from uuid import UUID

from pydantic import Field

from .base import Entity, TimeStampMixin


class CalendarTemplateWeek(Entity, TimeStampMixin):
    """Неделя цикла шаблона; непрерывность позиций 1..N поддерживает сервис недель."""

    template_id: UUID = Field(default=..., description="Идентификатор шаблона, которому принадлежит неделя")
    position: int = Field(default=..., description="Номер недели в цикле шаблона, начиная с 1")
