"""Штатное сидирование воркспейсов и пользовательских настроек при старте backend.

Вызывается из lifespan, не через DI.
"""

import json
from collections.abc import Callable
from pathlib import Path
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from core.entities import CalendarWorkspace, Entity, UserSetting
from repositories import CalendarWorkspaceRepository, UserSettingRepository, acquire_seeding_lock
from utils.database import SessionFactory

CALENDAR_WORKSPACES_SEED_PATH = Path(__file__).parent.parent / "seeds" / "calendar_workspaces.json"
USER_SETTINGS_SEED_PATH = CALENDAR_WORKSPACES_SEED_PATH.with_name("user_settings.json")


def read_calendar_workspaces(path: Path) -> list[CalendarWorkspace]:
    return _read_entities(path, CalendarWorkspace)


def _read_entities[E: Entity](path: Path, entity_type: type[E]) -> list[E]:
    """Читает JSON-источник сущностей.

    UUID обязателен в каждой записи: сгенерированный при развёртывании id разошёлся бы между установками.
    """
    rows = json.loads(path.read_text(encoding="utf-8"))
    entities: list[E] = []
    for index, row in enumerate(rows, start=1):
        raw_id = row.get("id") if isinstance(row, dict) else None
        try:
            if not isinstance(raw_id, str):
                raise ValueError
            seed_id = UUID(raw_id)
        except ValueError as exc:
            raise ValueError(f"{path.name}, запись {index}: требуется явный UUID в поле id") from exc
        entity = entity_type.model_validate(row)
        if entity.id != seed_id:
            raise ValueError(f"{path.name}, запись {index}: id сущности не совпадает с UUID из JSON")
        entities.append(entity)
    return entities


async def run_seeding(*, session_factory: Callable[[], AsyncSession] = SessionFactory) -> None:
    """Применяет источник в одной транзакции под advisory-блокировкой; любая ошибка откатывает запись."""
    async with session_factory() as session, session.begin():
        await acquire_seeding_lock(session)
        workspaces = read_calendar_workspaces(CALENDAR_WORKSPACES_SEED_PATH)
        await CalendarWorkspaceRepository(session).upsert_many(workspaces)
        repository = UserSettingRepository(session)
        for setting in _read_entities(USER_SETTINGS_SEED_PATH, UserSetting):
            # Под общей блокировкой старта не перезаписываем настройки, изменённые преподавателем.
            existing = await repository.get_by_key(setting.key)
            if existing is None:
                await repository.create(setting)
            elif existing.id != setting.id:
                raise ValueError(f"UUID настройки {setting.key} не совпадает с источником")
