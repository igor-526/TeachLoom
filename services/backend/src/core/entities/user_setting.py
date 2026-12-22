from pydantic import Field, JsonValue

from .base import Entity, TimeStampMixin


class UserSetting(Entity, TimeStampMixin):
    """Пользовательская настройка с произвольным JSON-значением."""

    key: str = Field(default=..., description="Уникальный системный ключ настройки")
    name: str | None = Field(default=None, description="Название настройки для интерфейса, null при отсутствии")
    value: JsonValue = Field(default=..., description="Значение настройки в формате JSON")
