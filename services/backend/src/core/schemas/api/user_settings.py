from uuid import UUID

from pydantic import Field

from core.schemas.baseschema import BaseSchema


class CalendarStatusColor(BaseSchema):
    """Образец цвета для карточки занятия и выбора в настройках."""

    code: str = Field(default=..., description="Системный код цвета")
    name: str = Field(default=..., description="Подпись образца в интерфейсе")
    color: str = Field(default=..., description="Цвет фона в формате #RRGGBB")
    contrast_color: str = Field(default=..., description="Контрастный цвет текста в формате #RRGGBB")


class CalendarStatus(BaseSchema):
    """Статус занятия в общем справочнике преподавателя."""

    id: UUID = Field(default=..., description="Постоянный идентификатор статуса")
    name: str = Field(default=..., description="Уникальное название статуса")
    color: str = Field(default=..., description="Код выбранного цвета палитры")


class CalendarStatusSettings(BaseSchema):
    """Настройка статусов для всех воркспейсов расписания."""

    id: UUID = Field(default=..., description="Идентификатор настройки")
    key: str = Field(default=..., description="Системный ключ настройки")
    name: str | None = Field(default=..., description="Заголовок раздела, null для стандартного названия")
    statuses: list[CalendarStatus] = Field(
        default=..., description="Статусы в порядке, заданном преподавателем; новые добавляются в конец"
    )
    palette: list[CalendarStatusColor] = Field(default=..., description="Доступные цвета для назначения статусам")
    no_status_color: CalendarStatusColor = Field(default=..., description="Оформление занятия без статуса")


class CalendarStatusWriteRequest(BaseSchema):
    """Создание или изменение статуса занятия."""

    id: UUID | None = Field(
        default=None, description="Идентификатор изменяемого статуса, null или отсутствие для нового"
    )
    name: str = Field(default=..., description="Название длиной 1–50 символов после удаления пробелов по краям")
    color: str = Field(default=..., description="Код доступного цвета из палитры настроек")


class CalendarStatusRemoveRequest(BaseSchema):
    """Удаление статуса из настроек и снятие его со всех занятий."""

    id: UUID = Field(default=..., description="Идентификатор удаляемого статуса")


class CalendarStatusOrderRequest(BaseSchema):
    """Новый порядок статусов в разделе настроек и меню расписания."""

    ids: list[UUID] = Field(
        default=..., description="Идентификаторы всех текущих статусов в новом порядке, каждый ровно один раз"
    )
