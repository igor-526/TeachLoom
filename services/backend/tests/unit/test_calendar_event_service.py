from datetime import UTC, datetime, timedelta, timezone
from typing import Any, cast
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from core.entities import CALENDAR_EVENT_STATUSES_KEY, CalendarEvent, CalendarWorkspace, UserSetting
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import CalendarEventRepositoryProtocol
from core.schemas.api import (
    CalendarEventCreateRequest,
    CalendarEventDeleteResponse,
    CalendarEventTimeRequest,
    CalendarEventUpdateRequest,
)
from core.services import CalendarEventService
from tests.calendar_fakes import (
    CalendarStore,
    FakeCalendarEventRepository,
    calendar_event_repository,
    calendar_workspace_repository,
)
from tests.student_fakes import student_group_repository, student_repository

MSK = timezone(timedelta(hours=3))
MONDAY = datetime(2026, 12, 21, 0, 0, tzinfo=MSK)
NEXT_MONDAY = MONDAY + timedelta(days=7)


@pytest.fixture
def store() -> CalendarStore:
    store = CalendarStore()
    store.add_main()
    return store


@pytest.fixture
def workspace(store: CalendarStore) -> CalendarWorkspace:
    return store.add_workspace("Школа")


def _service(store: CalendarStore) -> CalendarEventService:
    return CalendarEventService(
        calendar_event_repository(store),
        workspace_repository=calendar_workspace_repository(store),
        student_repository=student_repository(store.students),
        group_repository=student_group_repository(store.students),
    )


def _at(day: int, hour: int, minute: int = 0) -> datetime:
    return MONDAY + timedelta(days=day, hours=hour, minutes=minute)


def _create(**values: Any) -> CalendarEventCreateRequest:
    return CalendarEventCreateRequest(**{"starts_at": _at(1, 10), "ends_at": _at(1, 11), **values})


async def test_list_events_in_week(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student_id = store.students.add_student("Иванов", "Иван").id
    add = store.add_event
    crossing = add(workspace, _at(-1, 23), _at(0, 1), student_id=student_id)
    late = add(workspace, _at(2, 12), _at(2, 13), student_id=student_id)
    early = add(workspace, _at(2, 9), _at(2, 10), student_id=student_id)
    add(workspace, _at(-1, 22), MONDAY, student_id=student_id)
    add(workspace, NEXT_MONDAY, NEXT_MONDAY + timedelta(hours=1), student_id=student_id)
    add(store.workspaces[next(iter(store.workspaces))], _at(2, 9), _at(2, 10), student_id=student_id)
    deleted = add(workspace, _at(3, 9), _at(3, 10), student_id=student_id)
    store.events[deleted.id] = deleted.model_copy(update={"is_deleted": True})

    cards = await _service(store).list_events(workspace.id, MONDAY, NEXT_MONDAY)
    assert [card.id for card in cards] == [crossing.id, early.id, late.id]
    assert cards[0].starts_at == datetime(2026, 12, 20, 20, 0, tzinfo=UTC) and cards[0].starts_at.tzinfo is UTC
    assert (cards[0].workspace_id, cards[0].student_id, cards[0].group_id) == (workspace.id, student_id, None)


async def test_list_orders_equal_start_by_id(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    group_id = store.students.add_group("Английский").id
    events = [store.add_event(workspace, _at(0, 9), _at(0, 10), group_id=group_id) for _ in range(3)]
    cards = await _service(store).list_events(workspace.id, MONDAY, NEXT_MONDAY)
    assert [card.id for card in cards] == sorted((event.id for event in events), key=str)


@pytest.mark.parametrize(
    ("range_start", "range_end", "detail"),
    [
        (MONDAY, MONDAY, "Конец интервала должен быть позже начала"),
        (NEXT_MONDAY, MONDAY, "Конец интервала должен быть позже начала"),
        (MONDAY, MONDAY + timedelta(days=42, seconds=1), "Интервал не должен превышать 42 суток"),
        (datetime(2026, 12, 21), NEXT_MONDAY, "Укажите время с часовым поясом"),
        (MONDAY, datetime(2026, 12, 28), "Укажите время с часовым поясом"),
    ],
)
async def test_list_rejects_invalid_range(
    store: CalendarStore, workspace: CalendarWorkspace, range_start: datetime, range_end: datetime, detail: str
) -> None:
    with pytest.raises(ClientError, match=f"^{detail}$"):
        await _service(store).list_events(workspace.id, range_start, range_end)
    assert store.calls == []


async def test_list_allows_42_days(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    assert await _service(store).list_events(workspace.id, MONDAY, MONDAY + timedelta(days=42)) == []


async def test_list_unknown_or_deleted_workspace(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    store.workspaces[workspace.id] = workspace.model_copy(update={"is_deleted": True})
    for workspace_id in (workspace.id, uuid4()):
        with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
            await _service(store).list_events(workspace_id, MONDAY, NEXT_MONDAY)
    assert "events.list_active_in_range" not in store.calls


async def test_create_event_with_student(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student_id = store.students.add_student("Иванов", "Иван").id
    card = await _service(store).create_event(workspace.id, _create(student_id=student_id))
    assert (card.workspace_id, card.student_id, card.group_id) == (workspace.id, student_id, None)
    assert card.starts_at == datetime(2026, 12, 22, 7, 0, tzinfo=UTC)
    assert card.ends_at == datetime(2026, 12, 22, 8, 0, tzinfo=UTC)
    stored = store.events[card.id]
    assert stored.starts_at == card.starts_at and stored.updated_at == stored.created_at
    assert store.calls[0] == "workspaces.lock" and store.calls[-1] == "events.create"


async def test_create_event_with_group_and_overlap(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    group_id = store.students.add_group("Английский").id
    student_id = store.students.add_student("Иванов", "Иван").id
    service = _service(store)
    first = await service.create_event(workspace.id, _create(group_id=group_id))
    second = await service.create_event(
        workspace.id, _create(student_id=student_id, starts_at=_at(1, 10, 30), ends_at=_at(1, 12))
    )
    assert (first.student_id, first.group_id) == (None, group_id)
    assert {first.id, second.id} == set(store.events)


@pytest.mark.parametrize("participants", ["none", "both"])
async def test_create_requires_one_participant(
    store: CalendarStore, workspace: CalendarWorkspace, participants: str
) -> None:
    values = {}
    if participants == "both":
        values = {"student_id": store.students.add_student("И", "И").id, "group_id": store.students.add_group("Г").id}
    with pytest.raises(ClientError, match="^Укажите ученика или группу$"):
        await _service(store).create_event(workspace.id, _create(**values))
    assert store.calls == []


@pytest.mark.parametrize(
    ("times", "detail"),
    [
        ({"starts_at": datetime(2026, 12, 22, 10)}, "Укажите время с часовым поясом"),
        ({"ends_at": _at(1, 10)}, "Окончание занятия должно быть позже начала"),
        ({"ends_at": _at(2, 10, 1)}, "Занятие не может длиться больше 24 часов"),
    ],
)
async def test_create_rejects_invalid_time(
    store: CalendarStore, workspace: CalendarWorkspace, times: dict[str, datetime], detail: str
) -> None:
    student_id = store.students.add_student("Иванов", "Иван").id
    with pytest.raises(ClientError, match=f"^{detail}$"):
        await _service(store).create_event(workspace.id, _create(student_id=student_id, **times))
    assert store.calls == []


async def test_create_rejects_deleted_participants(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student = store.students.add_student("Иванов", "Иван")
    group = store.students.add_group("Английский")
    store.students.students[student.id] = student.model_copy(update={"is_deleted": True})
    store.students.groups[group.id] = group.model_copy(update={"is_deleted": True})
    service = _service(store)
    for student_id in (student.id, uuid4()):
        with pytest.raises(ClientError, match="^Указан несуществующий ученик$"):
            await service.create_event(workspace.id, _create(student_id=student_id))
    for group_id in (group.id, uuid4()):
        with pytest.raises(ClientError, match="^Указана несуществующая группа$"):
            await service.create_event(workspace.id, _create(group_id=group_id))
    assert store.events == {}


async def test_create_in_unknown_or_deleted_workspace(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student_id = store.students.add_student("Иванов", "Иван").id
    store.workspaces[workspace.id] = workspace.model_copy(update={"is_deleted": True})
    for workspace_id in (workspace.id, uuid4()):
        with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
            await _service(store).create_event(workspace_id, _create(student_id=student_id))
    assert store.events == {} and store.calls[0] == "workspaces.lock"


async def test_change_time_keeps_participant(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student = store.students.add_student("Иванов", "Иван")
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), student_id=student.id)
    store.students.students[student.id] = student.model_copy(update={"is_deleted": True})

    service = CalendarEventService(
        calendar_event_repository(store), workspace_repository=calendar_workspace_repository(store)
    )
    card = await service.change_event_time(
        event.id, CalendarEventTimeRequest(starts_at=_at(3, 12, 30), ends_at=_at(3, 13, 30))
    )
    assert (card.id, card.student_id, card.group_id, card.workspace_id) == (event.id, student.id, None, workspace.id)
    assert (card.starts_at, card.ends_at) == (
        datetime(2026, 12, 24, 9, 30, tzinfo=UTC),
        datetime(2026, 12, 24, 10, 30, tzinfo=UTC),
    )
    assert store.calls == ["workspaces.lock", "events.update_time_active"]


@pytest.mark.parametrize(
    ("starts_at", "ends_at", "detail"),
    [
        (datetime(2026, 12, 22, 10), _at(1, 11), "Укажите время с часовым поясом"),
        (_at(1, 11), _at(1, 11), "Окончание занятия должно быть позже начала"),
        (_at(1, 10), _at(2, 10, 1), "Занятие не может длиться больше 24 часов"),
    ],
)
async def test_change_time_rejects_invalid_time(
    store: CalendarStore, starts_at: datetime, ends_at: datetime, detail: str
) -> None:
    with pytest.raises(ClientError, match=f"^{detail}$"):
        await CalendarEventService(calendar_event_repository(store)).change_event_time(
            uuid4(), CalendarEventTimeRequest(starts_at=starts_at, ends_at=ends_at)
        )
    assert store.calls == []


async def test_change_time_of_deleted_event(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    group_id = store.students.add_group("Английский").id
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=group_id)
    service = CalendarEventService(
        calendar_event_repository(store), workspace_repository=calendar_workspace_repository(store)
    )
    assert await service.delete_event(event.id) == CalendarEventDeleteResponse()
    for event_id in (event.id, uuid4()):
        with pytest.raises(NotFoundError, match="^Занятие не найдено$"):
            await service.change_event_time(
                event_id, CalendarEventTimeRequest(starts_at=_at(2, 9), ends_at=_at(2, 10))
            )
    stored = store.events[event.id]
    assert stored.is_deleted and stored.deleted_at is not None and stored.starts_at == event.starts_at


async def test_delete_event_twice(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    group_id = store.students.add_group("Английский").id
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=group_id)
    service = CalendarEventService(calendar_event_repository(store))
    assert await service.delete_event(event.id) == CalendarEventDeleteResponse()
    assert store.events[event.id].is_deleted
    for event_id in (event.id, uuid4()):
        with pytest.raises(NotFoundError, match="^Занятие не найдено$"):
            await service.delete_event(event_id)


async def test_operations_require_their_repositories(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    bare = CalendarEventService(calendar_event_repository(store))
    with pytest.raises(RuntimeError, match="без репозитория воркспейсов"):
        await bare.list_events(workspace.id, MONDAY, NEXT_MONDAY)
    with pytest.raises(RuntimeError, match="без репозитория воркспейсов"):
        await bare.create_event(workspace.id, _create(group_id=uuid4()))
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=store.students.add_group("Английский").id)
    with pytest.raises(RuntimeError, match="без репозитория воркспейсов"):
        await bare.change_event_time(event.id, CalendarEventTimeRequest(starts_at=_at(2, 9), ends_at=_at(2, 10)))
    assert store.events[event.id] == event and "events.update_time_active" not in store.calls
    del store.events[event.id]
    partial = CalendarEventService(
        calendar_event_repository(store), workspace_repository=calendar_workspace_repository(store)
    )
    with pytest.raises(RuntimeError, match="без репозитория учеников"):
        await partial.create_event(workspace.id, _create(student_id=uuid4()))
    with pytest.raises(RuntimeError, match="без репозитория групп"):
        await partial.create_event(workspace.id, _create(group_id=uuid4()))
    assert store.events == {}


def _user_setting_repository(store: CalendarStore, setting: UserSetting | None) -> AsyncMock:
    async def get_by_key(key: str, *, for_update: bool = False) -> UserSetting | None:
        store.calls.append(f"user_settings.get_by_key({key}, for_update={for_update})")
        return setting

    repository = AsyncMock()
    repository.get_by_key.side_effect = get_by_key
    return repository


async def test_change_status_locks_schedule_then_setting(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    status_id = uuid4()
    setting = UserSetting(
        key=CALENDAR_EVENT_STATUSES_KEY, value=[{"id": str(status_id), "name": "Готово", "color": "green"}]
    )
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=store.students.add_group("Английский").id)
    service = CalendarEventService(
        calendar_event_repository(store),
        workspace_repository=calendar_workspace_repository(store),
        user_setting_repository=_user_setting_repository(store, setting),
    )
    assert (await service.change_event_status(event.id, status_id)).status_id == status_id
    assert store.calls == [
        "workspaces.lock",
        f"user_settings.get_by_key({CALENDAR_EVENT_STATUSES_KEY}, for_update=True)",
        "events.update_status_active",
    ]
    assert (await service.change_event_status(event.id, None)).status_id is None
    with pytest.raises(ClientError, match="^Указан несуществующий статус$"):
        await service.change_event_status(event.id, uuid4())
    with pytest.raises(NotFoundError, match="^Занятие не найдено$"):
        await service.change_event_status(uuid4(), status_id)
    assert store.events[event.id].status_id is None


async def test_change_status_requires_setting(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=store.students.add_group("Английский").id)
    events, workspaces = calendar_event_repository(store), calendar_workspace_repository(store)
    missing = CalendarEventService(
        events, workspace_repository=workspaces, user_setting_repository=_user_setting_repository(store, None)
    )
    with pytest.raises(NotFoundError, match="^Настройка статусов занятий не найдена$"):
        await missing.change_event_status(event.id, None)
    with pytest.raises(RuntimeError, match="без репозитория настроек"):
        await CalendarEventService(events, workspace_repository=workspaces).change_event_status(event.id, None)
    assert "events.update_status_active" not in store.calls


async def test_partial_update_preserves_concurrent_status_removal(
    store: CalendarStore, workspace: CalendarWorkspace
) -> None:
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=store.students.add_group("Группа").id)
    status_id = uuid4()
    event.status_id = status_id

    class RemovingStatusRepository(FakeCalendarEventRepository):
        async def update_fields_active(self, event: CalendarEvent, fields: set[str]) -> CalendarEvent | None:
            assert event.status_id == status_id
            await self.clear_status(status_id)
            return await super().update_fields_active(event, fields)

    service = CalendarEventService(
        cast(CalendarEventRepositoryProtocol, RemovingStatusRepository(store)),
        workspace_repository=calendar_workspace_repository(store),
    )
    updated = await service.update_event(
        event.id, CalendarEventUpdateRequest(ends_at=_at(2, 10), comment="Новый текст")
    )
    assert updated.status_id is None and updated.comment == "Новый текст"
    assert (updated.starts_at, updated.ends_at) == (event.starts_at, _at(2, 10))
    assert store.calls == [
        "workspaces.lock",
        "events.get_active",
        "workspaces.get_active",
        "events.update_fields_active",
    ]


async def test_update_does_not_revive_concurrently_deleted_event(
    store: CalendarStore, workspace: CalendarWorkspace
) -> None:
    event = store.add_event(workspace, _at(1, 10), _at(1, 11), group_id=store.students.add_group("Группа").id)

    class DeletingEventRepository(FakeCalendarEventRepository):
        async def update_fields_active(self, event: CalendarEvent, fields: set[str]) -> CalendarEvent | None:
            assert await self.soft_delete_active(event.id)
            return await super().update_fields_active(event, fields)

    service = CalendarEventService(
        cast(CalendarEventRepositoryProtocol, DeletingEventRepository(store)),
        workspace_repository=calendar_workspace_repository(store),
    )
    with pytest.raises(NotFoundError, match="^Занятие не найдено$"):
        await service.update_event(event.id, CalendarEventUpdateRequest(comment="Новый текст"))
    assert store.events[event.id].is_deleted and store.events[event.id].comment is None
