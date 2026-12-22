import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import pytest

from core.entities import CalendarWorkspace
from core.exceptions import ClientError, NotFoundError
from core.schemas.api import CalendarWorkspaceCard, CalendarWorkspaceDeleteResponse, CalendarWorkspaceWriteRequest
from core.services import CalendarWorkspaceService
from core.services.calendar_workspace_service import MAIN_WORKSPACE_ID, MAIN_WORKSPACE_NAME
from tests.calendar_fakes import CalendarStore, calendar_event_repository, calendar_workspace_repository

SEED_FILE = Path(__file__).resolve().parents[2] / "src" / "seeds" / "calendar_workspaces.json"
START = datetime(2026, 12, 22, 7, 0, tzinfo=UTC)


@pytest.fixture
def store() -> CalendarStore:
    store = CalendarStore()
    store.add_main()
    return store


def _service(store: CalendarStore, *, with_events: bool = True) -> CalendarWorkspaceService:
    events = calendar_event_repository(store) if with_events else None
    return CalendarWorkspaceService(calendar_workspace_repository(store), event_repository=events)


def _write(name: str) -> CalendarWorkspaceWriteRequest:
    return CalendarWorkspaceWriteRequest(name=name)


def test_seed_file_matches_main_workspace_constants() -> None:
    rows = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    assert rows == [{"id": str(MAIN_WORKSPACE_ID), "name": MAIN_WORKSPACE_NAME}]
    assert MAIN_WORKSPACE_ID == UUID("0c0a1e4d-2026-4c13-8013-000000000001") and MAIN_WORKSPACE_NAME == "Основной"


async def test_list_orders_main_first_then_by_folded_name(store: CalendarStore) -> None:
    for name in ("Школа", "Ель", "Ёлка", "Алгебра"):
        store.add_workspace(name)
    store.add_workspace("Удалённый")
    await _service(store).delete_workspace(next(w.id for w in store.workspaces.values() if w.name == "Удалённый"))

    cards = await _service(store).list_workspaces()
    assert [card.name for card in cards] == ["Основной", "Алгебра", "Ёлка", "Ель", "Школа"]
    assert [card.is_main for card in cards] == [True, False, False, False, False]
    assert cards[0] == CalendarWorkspaceCard(id=MAIN_WORKSPACE_ID, name="Основной", is_main=True)


async def test_list_orders_equal_names_by_id() -> None:
    store = CalendarStore()
    first, second = sorted([uuid4(), uuid4()], key=str)
    # Среди активных такие имена исключает индекс; ключ id всё равно делает порядок детерминированным.
    for workspace_id in (second, first):
        store.workspaces[workspace_id] = CalendarWorkspace(id=workspace_id, name="Школа")
    assert [card.id for card in await _service(store).list_workspaces()] == [first, second]


async def test_create_workspace(store: CalendarStore) -> None:
    card = await _service(store).create_workspace(_write("  Школа  "))
    assert (card.name, card.is_main) == ("Школа", False)
    stored = store.workspaces[card.id]
    assert stored.name == "Школа" and stored.updated_at == stored.created_at
    assert store.calls[0] == "workspaces.lock" and store.calls[-1] == "workspaces.create"


@pytest.mark.parametrize("name", ["школа", "ШКОЛА", "шкОла "])
async def test_create_rejects_duplicate_ignoring_case(store: CalendarStore, name: str) -> None:
    store.add_workspace("Школа")
    with pytest.raises(ClientError, match="^Воркспейс с таким наименованием уже есть$"):
        await _service(store).create_workspace(_write(name))


async def test_create_rejects_duplicate_ignoring_yo(store: CalendarStore) -> None:
    store.add_workspace("Ёлка")
    with pytest.raises(ClientError, match="уже есть"):
        await _service(store).create_workspace(_write("елка"))
    with pytest.raises(ClientError, match="уже есть"):
        await _service(store).create_workspace(_write("основной"))
    assert "workspaces.create" not in store.calls


async def test_create_rejects_invalid_name_before_lock(store: CalendarStore) -> None:
    with pytest.raises(ClientError, match="от 1 до 100 символов"):
        await _service(store).create_workspace(_write("   "))
    assert store.calls == []


async def test_name_of_deleted_workspace_can_be_reused(store: CalendarStore) -> None:
    service = _service(store)
    first = await service.create_workspace(_write("Школа"))
    await service.delete_workspace(first.id)
    second = await service.create_workspace(_write("школа"))
    assert second.id != first.id and second.name == "школа"


async def test_rename_workspace(store: CalendarStore) -> None:
    workspace = store.add_workspace("Школа")
    store.add_workspace("Курсы")
    service = _service(store)

    card = await service.rename_workspace(workspace.id, _write(" ШКОЛА "))
    assert (card.id, card.name, card.is_main) == (workspace.id, "ШКОЛА", False)
    assert store.workspaces[workspace.id].name == "ШКОЛА" and store.workspaces[workspace.id].updated_at is not None
    assert store.calls[0] == "workspaces.lock" and store.calls[-1] == "workspaces.update"

    with pytest.raises(ClientError, match="уже есть"):
        await service.rename_workspace(workspace.id, _write("курсы"))
    with pytest.raises(ClientError, match="уже есть"):
        await service.rename_workspace(workspace.id, _write("Основной"))


async def test_rename_unknown_or_deleted_workspace(store: CalendarStore) -> None:
    workspace = store.add_workspace("Школа")
    service = _service(store)
    await service.delete_workspace(workspace.id)
    for workspace_id in (workspace.id, uuid4()):
        with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
            await service.rename_workspace(workspace_id, _write("Новая"))
    assert store.workspaces[workspace.id].is_deleted and store.workspaces[workspace.id].name == "Школа"


@pytest.mark.parametrize("name", ["Основной", "Главный", "   "])
async def test_main_workspace_cannot_be_renamed(store: CalendarStore, name: str) -> None:
    with pytest.raises(ClientError, match="^Основной воркспейс нельзя переименовать$"):
        await _service(store).rename_workspace(MAIN_WORKSPACE_ID, CalendarWorkspaceWriteRequest(name=name))
    assert store.calls == [] and store.workspaces[MAIN_WORKSPACE_ID].name == "Основной"


async def test_main_workspace_cannot_be_deleted(store: CalendarStore) -> None:
    event = store.add_event(
        store.workspaces[MAIN_WORKSPACE_ID], START, START + timedelta(hours=1), student_id=_student(store)
    )
    with pytest.raises(ClientError, match="^Основной воркспейс нельзя удалить$"):
        await _service(store).delete_workspace(MAIN_WORKSPACE_ID)
    assert store.calls == []
    assert not store.workspaces[MAIN_WORKSPACE_ID].is_deleted and not store.events[event.id].is_deleted


def _student(store: CalendarStore) -> UUID:
    return store.students.add_student("Иванов", "Иван").id


async def test_delete_workspace_with_events(store: CalendarStore) -> None:
    school, other = store.add_workspace("Школа"), store.add_workspace("Курсы")
    student_id = _student(store)
    own = [
        store.add_event(
            school, START + timedelta(days=day), START + timedelta(days=day, hours=1), student_id=student_id
        )
        for day in range(3)
    ]
    foreign = store.add_event(other, START, START + timedelta(hours=1), student_id=student_id)
    main = store.add_event(
        store.workspaces[MAIN_WORKSPACE_ID], START, START + timedelta(hours=1), student_id=student_id
    )
    service = _service(store)

    assert await service.delete_workspace(school.id) == CalendarWorkspaceDeleteResponse()
    assert store.calls[0] == "workspaces.lock"
    assert store.calls[-2:] == ["events.soft_delete_for_workspace", "workspaces.soft_delete"]
    assert store.workspaces[school.id].is_deleted and store.workspaces[school.id].deleted_at is not None
    assert all(store.events[event.id].is_deleted for event in own)
    assert not store.events[foreign.id].is_deleted and not store.events[main.id].is_deleted
    assert not store.workspaces[other.id].is_deleted

    with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
        await service.delete_workspace(school.id)
    with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
        await service.delete_workspace(uuid4())


async def test_delete_requires_event_repository(store: CalendarStore) -> None:
    workspace = store.add_workspace("Школа")
    with pytest.raises(RuntimeError, match="без репозитория занятий"):
        await _service(store, with_events=False).delete_workspace(workspace.id)
    assert store.calls == [] and not store.workspaces[workspace.id].is_deleted
    assert len(await _service(store, with_events=False).list_workspaces()) == 2
