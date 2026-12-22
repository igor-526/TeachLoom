"""Штатное сидирование основного воркспейса при старте backend (вызывается из lifespan, не через DI)."""

import json
from collections.abc import Callable
from pathlib import Path
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from core.entities import CalendarWorkspace
from repositories import CalendarWorkspaceRepository, acquire_seeding_lock
from utils.database import SessionFactory

CALENDAR_WORKSPACES_SEED_PATH = Path(__file__).parent.parent / "seeds" / "calendar_workspaces.json"


def read_calendar_workspaces(path: Path) -> list[CalendarWorkspace]:
    """Читает JSON-источник воркспейсов.

    UUID обязателен в каждой записи: сгенерированный при развёртывании id разошёлся бы между установками.
    """
    rows = json.loads(path.read_text(encoding="utf-8"))
    workspaces: list[CalendarWorkspace] = []
    for index, row in enumerate(rows, start=1):
        raw_id = row.get("id") if isinstance(row, dict) else None
        try:
            if not isinstance(raw_id, str):
                raise ValueError
            seed_id = UUID(raw_id)
        except ValueError as exc:
            raise ValueError(f"{path.name}, запись {index}: требуется явный UUID в поле id") from exc
        workspace = CalendarWorkspace.model_validate(row)
        if workspace.id != seed_id:
            raise ValueError(f"{path.name}, запись {index}: id сущности не совпадает с UUID из JSON")
        workspaces.append(workspace)
    return workspaces


async def run_seeding(*, session_factory: Callable[[], AsyncSession] = SessionFactory) -> None:
    """Применяет источник в одной транзакции под advisory-блокировкой; любая ошибка откатывает запись."""
    async with session_factory() as session, session.begin():
        await acquire_seeding_lock(session)
        workspaces = read_calendar_workspaces(CALENDAR_WORKSPACES_SEED_PATH)
        await CalendarWorkspaceRepository(session).upsert_many(workspaces)
