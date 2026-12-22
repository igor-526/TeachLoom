from uuid import UUID

from pydantic import Field, JsonValue, TypeAdapter

from .base import Entity

CALENDAR_EVENT_STATUSES_KEY = "calendar.event_statuses"


class CalendarEventStatus(Entity):
    """Элемент справочника статусов в JSON-значении настройки calendar.event_statuses."""

    name: str = Field(default=..., description="Название статуса, уникальное без учёта регистра")
    color: str = Field(default=..., description="Код цвета из палитры статусов")

    @staticmethod
    def parse_list(value: JsonValue) -> list[CalendarEventStatus]:
        """Разбирает JSON-значение настройки; нарушение структуры — повреждение данных, а не ошибка клиента."""
        return _STATUS_LIST.validate_python(value)

    @staticmethod
    def contains(value: JsonValue, status_id: UUID) -> bool:
        """Проверяет наличие статуса в справочнике: у элемента JSON нет внешнего ключа в БД."""
        return any(status.id == status_id for status in CalendarEventStatus.parse_list(value))


_STATUS_LIST = TypeAdapter(list[CalendarEventStatus])
