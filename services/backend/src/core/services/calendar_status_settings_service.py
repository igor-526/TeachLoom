from uuid import UUID, uuid4

from core.entities import CALENDAR_EVENT_STATUSES_KEY, CalendarEventStatus, UserSetting
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import CalendarEventRepositoryProtocol, UserSettingRepositoryProtocol
from core.schemas.api import CalendarStatus, CalendarStatusColor, CalendarStatusSettings, CalendarStatusWriteRequest

CALENDAR_STATUS_SETTINGS_NOT_FOUND_DETAIL = "Настройка статусов занятий не найдена"
CALENDAR_STATUS_ORDER_CHANGED_DETAIL = "Список статусов изменился, обновите страницу"
CALENDAR_STATUS_COLORS = {
    code: CalendarStatusColor(code=code, name=name, color=color, contrast_color="#FFFFFF")
    for code, name, color in (
        ("blue", "Синий", "#1D4ED8"),
        ("green", "Зелёный", "#15803D"),
        ("red", "Красный", "#B91C1C"),
        ("orange", "Оранжевый", "#C2410C"),
    )
}
NO_STATUS_COLOR = CalendarStatusColor(code="gray", name="Серый", color="#475569", contrast_color="#FFFFFF")


class CalendarStatusSettingsService:
    """Справочник статусов и оформление занятий всех воркспейсов."""

    def __init__(
        self,
        user_setting_repository: UserSettingRepositoryProtocol,
        *,
        event_repository: CalendarEventRepositoryProtocol | None = None,
    ) -> None:
        self._user_settings = user_setting_repository
        self._events = event_repository

    async def _load(self, setting_id: UUID | None = None, *, for_update: bool = False) -> UserSetting:
        setting = await self._user_settings.get_by_key(CALENDAR_EVENT_STATUSES_KEY, for_update=for_update)
        if setting is None or (setting_id is not None and setting.id != setting_id):
            raise NotFoundError(CALENDAR_STATUS_SETTINGS_NOT_FOUND_DETAIL)
        return setting

    @staticmethod
    def _card(setting: UserSetting) -> CalendarStatusSettings:
        return CalendarStatusSettings(
            id=setting.id,
            key=setting.key,
            name=setting.name,
            statuses=[
                CalendarStatus(id=status.id, name=status.name, color=status.color)
                for status in CalendarEventStatus.parse_list(setting.value)
            ],
            palette=list(CALENDAR_STATUS_COLORS.values()),
            no_status_color=NO_STATUS_COLOR,
        )

    async def read(self) -> CalendarStatusSettings:
        return self._card(await self._load())

    async def _save(self, setting: UserSetting, statuses: list[CalendarEventStatus]) -> CalendarStatusSettings:
        setting.value = [status.model_dump(mode="json") for status in statuses]
        await self._user_settings.update(setting)
        return self._card(setting)

    @staticmethod
    def _index(statuses: list[CalendarEventStatus], status_id: UUID) -> int:
        for index, status in enumerate(statuses):
            if status.id == status_id:
                return index
        raise NotFoundError("Статус не найден")

    async def write(self, setting_id: UUID, payload: CalendarStatusWriteRequest) -> CalendarStatusSettings:
        name = payload.name.strip()
        if not 1 <= len(name) <= 50:
            raise ClientError("Название статуса должно содержать от 1 до 50 символов")
        if name.casefold() == "без статуса":
            raise ClientError("Название «Без статуса» зарезервировано")
        if payload.color not in CALENDAR_STATUS_COLORS:
            raise ClientError("Выберите цвет из палитры")
        setting = await self._load(setting_id, for_update=True)
        statuses = CalendarEventStatus.parse_list(setting.value)
        if any(item.name.casefold() == name.casefold() and item.id != payload.id for item in statuses):
            raise ClientError("Статус с таким названием уже существует")
        status = CalendarEventStatus(id=payload.id or uuid4(), name=name, color=payload.color)
        if payload.id is None:
            statuses.append(status)
        else:
            statuses[self._index(statuses, payload.id)] = status
        return await self._save(setting, statuses)

    async def reorder(self, setting_id: UUID, ids: list[UUID]) -> CalendarStatusSettings:
        setting = await self._load(setting_id, for_update=True)
        statuses = {status.id: status for status in CalendarEventStatus.parse_list(setting.value)}
        # Порядок принимается только как точная перестановка: иначе старая вкладка потеряла бы или вернула статусы.
        if len(ids) != len(statuses) or set(ids) != statuses.keys():
            raise ClientError(CALENDAR_STATUS_ORDER_CHANGED_DETAIL)
        return await self._save(setting, [statuses[status_id] for status_id in ids])

    async def remove(self, setting_id: UUID, status_id: UUID) -> CalendarStatusSettings:
        if self._events is None:
            raise RuntimeError("Для удаления статуса нужен репозиторий занятий")
        setting = await self._load(setting_id, for_update=True)
        statuses = CalendarEventStatus.parse_list(setting.value)
        statuses.pop(self._index(statuses, status_id))
        await self._events.clear_status(status_id)
        return await self._save(setting, statuses)
