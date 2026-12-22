from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import pytest

from core.entities import CalendarTemplate, CalendarTemplateWeek, CalendarWorkspace, Student, StudentGroup
from core.exceptions import ClientError, NotFoundError
from core.schemas.api import (
    CalendarTemplateApplyRequest,
    CalendarTemplateApplyResponse,
    CalendarTemplateCreateRequest,
    CalendarTemplateDeleteResponse,
    CalendarTemplateRenameRequest,
)
from core.services import CalendarTemplateService
from tests.calendar_fakes import calendar_event_repository, calendar_workspace_repository
from tests.calendar_template_fakes import (
    TemplatesStore,
    calendar_template_event_repository,
    calendar_template_repository,
    calendar_template_week_repository,
)
from tests.student_fakes import student_group_repository, student_repository

MSK = ZoneInfo("Europe/Moscow")
BERLIN = ZoneInfo("Europe/Berlin")
APPLY_CALLS = [
    "workspaces.lock",
    "workspaces.get_active",
    "templates.get_for_update",
    "weeks.list_for_template",
    "template_events.list_for_weeks",
    "events.list_active_in_range",
    "events.bulk_create",
]


@pytest.fixture
def store() -> TemplatesStore:
    store = TemplatesStore()
    store.calendar.add_main()
    return store


@pytest.fixture
def workspace(store: TemplatesStore) -> CalendarWorkspace:
    return store.calendar.add_workspace("Школа")


@pytest.fixture
def student(store: TemplatesStore) -> Student:
    return store.students.add_student("Иванов", "Иван")


@pytest.fixture
def group(store: TemplatesStore) -> StudentGroup:
    return store.students.add_group("Английский")


@pytest.fixture
def cycle(
    store: TemplatesStore, student: Student, group: StudentGroup
) -> tuple[CalendarTemplate, list[CalendarTemplateWeek]]:
    """Неделя А — Иванов в понедельник 10:00–11:00, неделя Б — группа в среду 12:00–13:00."""
    template, weeks = store.add_template("Четверть", weeks=2)
    store.add_event(weeks[0], 1, 600, 660, student_id=student.id)
    store.add_event(weeks[1], 3, 720, 780, group_id=group.id)
    return template, weeks


def _service(store: TemplatesStore) -> CalendarTemplateService:
    calendar = store.calendar
    return CalendarTemplateService(
        calendar_template_repository(store),
        week_repository=calendar_template_week_repository(store),
        template_event_repository=calendar_template_event_repository(store),
        workspace_repository=calendar_workspace_repository(calendar),
        event_repository=calendar_event_repository(calendar),
        student_repository=student_repository(calendar.students),
        group_repository=student_group_repository(calendar.students),
    )


def _request(workspace_id: UUID, start_week: date, weeks_count: int, timezone: str) -> CalendarTemplateApplyRequest:
    return CalendarTemplateApplyRequest(
        workspace_id=workspace_id, start_week=start_week, weeks_count=weeks_count, timezone=timezone
    )


async def _apply(
    store: TemplatesStore,
    template_id: UUID,
    workspace_id: UUID,
    start_week: date = date(2027, 1, 11),
    weeks_count: int = 5,
    timezone: str = "Europe/Moscow",
) -> CalendarTemplateApplyResponse:
    return await _service(store).apply_template(template_id, _request(workspace_id, start_week, weeks_count, timezone))


def _local(zone: ZoneInfo, day: date, hour: int, minute: int = 0) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=zone)


def _active(store: TemplatesStore, workspace: CalendarWorkspace) -> list[tuple[datetime, datetime, Any, Any]]:
    events = [
        (event.starts_at, event.ends_at, event.student_id, event.group_id)
        for event in store.calendar.events.values()
        if event.workspace_id == workspace.id and not event.is_deleted
    ]
    return sorted(events, key=lambda item: item[0])


async def test_list_templates_is_shared_and_ordered(store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    january, _ = store.add_template("Январь")
    tree, _ = store.add_template("ёлка")
    cards = await CalendarTemplateService(calendar_template_repository(store)).list_templates()
    assert [(card.id, card.name) for card in cards] == [(tree.id, "ёлка"), (january.id, "Январь")]
    assert set(type(cards[0]).model_fields) == {"id", "name"}
    assert await CalendarTemplateService(calendar_template_repository(TemplatesStore())).list_templates() == []


async def test_create_template_with_empty_cycle(store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    calendar_events = dict(store.calendar.events)
    card = await _service(store).create_template(CalendarTemplateCreateRequest(name=" Четверть ", weeks_count=3))
    assert card.name == "Четверть" and store.templates[card.id].name == "Четверть"
    weeks = store.cycle(card.id)
    assert [week.position for week in weeks] == [1, 2, 3] and store.events == {}
    assert all(week.created_at == week.updated_at for week in weeks)
    assert store.calls == ["templates.lock_names", "templates.get_all", "templates.create", "weeks.bulk_create"]
    assert store.calendar.events == calendar_events and len(store.calendar.workspaces) == 2


@pytest.mark.parametrize(("weeks_count", "positions"), [(None, [1]), (52, list(range(1, 53)))])
async def test_create_template_weeks_count(
    store: TemplatesStore, weeks_count: int | None, positions: list[int]
) -> None:
    payload = CalendarTemplateCreateRequest(name="Цикл")
    if weeks_count is not None:
        payload = CalendarTemplateCreateRequest(name="Цикл", weeks_count=weeks_count)
    card = await _service(store).create_template(payload)
    assert [week.position for week in store.cycle(card.id)] == positions


@pytest.mark.parametrize("weeks_count", [0, -1, 53])
async def test_create_template_rejects_weeks_count(store: TemplatesStore, weeks_count: int) -> None:
    with pytest.raises(ClientError, match="^Число недель шаблона должно быть от 1 до 52$"):
        await _service(store).create_template(CalendarTemplateCreateRequest(name="Цикл", weeks_count=weeks_count))
    assert store.calls == [] and store.templates == {}


@pytest.mark.parametrize("name", ["", "   ", "я" * 101])
async def test_create_and_rename_reject_invalid_name(store: TemplatesStore, name: str) -> None:
    template, _ = store.add_template("Осень")
    detail = "^Наименование шаблона должно содержать от 1 до 100 символов без пробелов по краям$"
    with pytest.raises(ClientError, match=detail):
        await _service(store).create_template(CalendarTemplateCreateRequest(name=name))
    with pytest.raises(ClientError, match=detail):
        await _service(store).rename_template(template.id, CalendarTemplateRenameRequest(name=name))
    assert store.calls == [] and [item.name for item in store.templates.values()] == ["Осень"]


async def test_template_names_are_unique_without_case_and_yo(store: TemplatesStore) -> None:
    tree, _ = store.add_template("Ёлка")
    other, _ = store.add_template("Осень")
    service = _service(store)
    for name in ("елка", "ЁЛКА", " ёлка "):
        with pytest.raises(ClientError, match="^Шаблон с таким наименованием уже есть$"):
            await service.create_template(CalendarTemplateCreateRequest(name=name))
        with pytest.raises(ClientError, match="^Шаблон с таким наименованием уже есть$"):
            await service.rename_template(other.id, CalendarTemplateRenameRequest(name=name))
    renamed = await service.rename_template(tree.id, CalendarTemplateRenameRequest(name="ёлка"))
    assert (renamed.id, renamed.name) == (tree.id, "ёлка") and store.templates[tree.id].updated_at is not None
    assert len(store.templates) == 2


async def test_rename_keeps_weeks(
    store: TemplatesStore, cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]]
) -> None:
    template, weeks = cycle
    events = dict(store.events)
    card = await _service(store).rename_template(template.id, CalendarTemplateRenameRequest(name="Осень"))
    assert card.name == "Осень" and store.cycle(template.id) == weeks and store.events == events
    assert store.calls == ["templates.lock_names", "templates.get_for_update", "templates.get_all", "templates.update"]


async def test_rename_and_delete_unknown_template(store: TemplatesStore) -> None:
    service = _service(store)
    with pytest.raises(NotFoundError, match="^Шаблон не найден$"):
        await service.rename_template(uuid4(), CalendarTemplateRenameRequest(name="Осень"))
    with pytest.raises(NotFoundError, match="^Шаблон не найден$"):
        await service.delete_template(uuid4())
    assert "templates.update" not in store.calls and "templates.delete" not in store.calls


async def test_delete_template_cascades_and_keeps_calendar(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    assert await _apply(store, template.id, workspace.id, weeks_count=2) == CalendarTemplateApplyResponse(
        created_events=2, skipped_weeks=0
    )
    created = dict(store.calendar.events)
    store.calls.clear()

    assert await _service(store).delete_template(template.id) == CalendarTemplateDeleteResponse()
    assert store.calls == ["templates.get_for_update", "templates.delete"]
    assert store.templates == {} and store.weeks == {} and store.events == {}
    assert store.calendar.events == created
    assert all(not hasattr(event, "template_id") for event in created.values())
    card = await _service(store).create_template(CalendarTemplateCreateRequest(name="четверть"))
    assert card.name == "четверть"


async def test_apply_task_example(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    group: StudentGroup,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    busy = store.calendar.add_event(
        workspace, _local(MSK, date(2027, 1, 20), 15), _local(MSK, date(2027, 1, 20), 16), student_id=student.id
    )
    other = store.calendar.add_workspace("Дом")
    store.calls.clear()

    result = await _apply(store, template.id, workspace.id)
    assert result == CalendarTemplateApplyResponse(created_events=4, skipped_weeks=1)
    assert store.calls == APPLY_CALLS
    a, b = (student.id, None), (None, group.id)
    expected = [
        (datetime(2027, 1, 11, 7, tzinfo=UTC), datetime(2027, 1, 11, 8, tzinfo=UTC), *a),
        (busy.starts_at, busy.ends_at, student.id, None),
        (datetime(2027, 1, 25, 7, tzinfo=UTC), datetime(2027, 1, 25, 8, tzinfo=UTC), *a),
        (datetime(2027, 2, 3, 9, tzinfo=UTC), datetime(2027, 2, 3, 10, tzinfo=UTC), *b),
        (datetime(2027, 2, 8, 7, tzinfo=UTC), datetime(2027, 2, 8, 8, tzinfo=UTC), *a),
    ]
    assert _active(store, workspace) == expected
    assert _active(store, other) == [] and store.calendar.events[busy.id] == busy
    created = [event for event in store.calendar.events.values() if event.id != busy.id]
    assert all(event.created_at == event.updated_at and event.starts_at.tzinfo is UTC for event in created)

    store.calls.clear()
    assert await _apply(store, template.id, workspace.id) == CalendarTemplateApplyResponse(
        created_events=0, skipped_weeks=5
    )
    assert _active(store, workspace) == expected and store.calls == APPLY_CALLS


async def test_apply_after_template_change_fills_only_freed_week(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, weeks = cycle
    await _apply(store, template.id, workspace.id)
    [event_a] = store.week_events(weeks[0].id)
    store.events[event_a.id] = event_a.model_copy(update={"start_minute": 630, "end_minute": 720})
    freed = next(
        event for event in store.calendar.events.values() if event.starts_at == datetime(2027, 1, 25, 7, tzinfo=UTC)
    )
    store.calendar.events[freed.id] = freed.model_copy(update={"is_deleted": True})
    before = {key: value for key, value in store.calendar.events.items()}

    result = await _apply(store, template.id, workspace.id)
    assert result == CalendarTemplateApplyResponse(created_events=1, skipped_weeks=4)
    [new_id] = set(store.calendar.events) - set(before)
    refilled = store.calendar.events[new_id]
    assert (refilled.starts_at, refilled.ends_at, refilled.student_id) == (
        datetime(2027, 1, 25, 7, 30, tzinfo=UTC),
        datetime(2027, 1, 25, 9, 0, tzinfo=UTC),
        student.id,
    )
    assert all(store.calendar.events[key] == value for key, value in before.items())


async def test_apply_empty_template_week_is_not_skipped(
    store: TemplatesStore, workspace: CalendarWorkspace, group: StudentGroup
) -> None:
    template, weeks = store.add_template("Пустая и Б", weeks=2)
    store.add_event(weeks[1], 3, 720, 780, group_id=group.id)
    result = await _apply(store, template.id, workspace.id, weeks_count=3)
    assert result == CalendarTemplateApplyResponse(created_events=1, skipped_weeks=0)
    assert [item[0] for item in _active(store, workspace)] == [datetime(2027, 1, 20, 9, tzinfo=UTC)]


async def test_apply_long_cycle_keeps_phase(
    store: TemplatesStore, workspace: CalendarWorkspace, student: Student
) -> None:
    template, weeks = store.add_template("Семь недель", weeks=7)
    for week in weeks:
        store.add_event(week, week.position, 600, 660, student_id=student.id)
    start = date(2027, 1, 11)
    occupied = start + timedelta(days=7 * 8)
    store.calendar.add_event(workspace, _local(MSK, occupied, 18), _local(MSK, occupied, 19), student_id=student.id)

    result = await _apply(store, template.id, workspace.id, weeks_count=10)
    assert result == CalendarTemplateApplyResponse(created_events=9, skipped_weeks=1)
    expected = [
        _local(MSK, start + timedelta(days=7 * offset + offset % 7), 10).astimezone(UTC)
        for offset in range(10)
        if offset != 8
    ]
    assert [item[0] for item in _active(store, workspace) if item[0].hour == 7] == expected


async def test_apply_allows_overlapping_created_events(
    store: TemplatesStore, workspace: CalendarWorkspace, student: Student, group: StudentGroup
) -> None:
    template, weeks = store.add_template("Пересечения")
    store.add_event(weeks[0], 2, 600, 660, student_id=student.id)
    store.add_event(weeks[0], 2, 630, 690, group_id=group.id)
    result = await _apply(store, template.id, workspace.id, weeks_count=1)
    assert result == CalendarTemplateApplyResponse(created_events=2, skipped_weeks=0)


async def test_apply_skips_week_busy_with_deleted_student_event(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    former = store.students.add_student("Петров", "Пётр")
    sunday = date(2027, 1, 17)
    busy = store.calendar.add_event(workspace, _local(MSK, sunday, 18), _local(MSK, sunday, 19), student_id=former.id)
    store.students.students[former.id] = former.model_copy(update={"is_deleted": True})
    result = await _apply(store, template.id, workspace.id, weeks_count=1)
    assert result == CalendarTemplateApplyResponse(created_events=0, skipped_weeks=1)
    assert list(store.calendar.events.values()) == [busy]


async def test_apply_ignores_other_workspace_and_deleted_events(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    monday = date(2027, 1, 11)
    other = store.calendar.add_workspace("Дом")
    store.calendar.add_event(other, _local(MSK, monday, 10), _local(MSK, monday, 11), student_id=student.id)
    deleted = store.calendar.add_event(
        workspace, _local(MSK, monday, 12), _local(MSK, monday, 13), student_id=student.id
    )
    store.calendar.events[deleted.id] = deleted.model_copy(update={"is_deleted": True})
    result = await _apply(store, template.id, workspace.id, weeks_count=1)
    assert result == CalendarTemplateApplyResponse(created_events=1, skipped_weeks=0)


@pytest.mark.parametrize(("end_minute", "skipped"), [(0, 0), (5, 1)])
async def test_apply_week_boundary_is_local_midnight(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
    end_minute: int,
    skipped: int,
) -> None:
    template, _ = cycle
    store.calendar.add_event(
        workspace,
        _local(MSK, date(2027, 1, 10), 23),
        _local(MSK, date(2027, 1, 11), 0, end_minute),
        student_id=student.id,
    )
    result = await _apply(store, template.id, workspace.id, weeks_count=1)
    assert result == CalendarTemplateApplyResponse(created_events=1 - skipped, skipped_weeks=skipped)


async def test_apply_keeps_local_time_after_offset_change(
    store: TemplatesStore, workspace: CalendarWorkspace, student: Student
) -> None:
    template, weeks = store.add_template("Вторник")
    store.add_event(weeks[0], 2, 600, 660, student_id=student.id)
    result = await _apply(
        store, template.id, workspace.id, start_week=date(2027, 3, 22), weeks_count=2, timezone="Europe/Berlin"
    )
    assert result == CalendarTemplateApplyResponse(created_events=2, skipped_weeks=0)
    assert [item[:2] for item in _active(store, workspace)] == [
        (datetime(2027, 3, 23, 9, tzinfo=UTC), datetime(2027, 3, 23, 10, tzinfo=UTC)),
        (datetime(2027, 3, 30, 8, tzinfo=UTC), datetime(2027, 3, 30, 9, tzinfo=UTC)),
    ]


async def test_apply_week_with_offset_change_uses_local_midnights(
    store: TemplatesStore, workspace: CalendarWorkspace, student: Student
) -> None:
    template, weeks = store.add_template("Понедельник")
    store.add_event(weeks[0], 1, 600, 660, student_id=student.id)
    # После перевода часов неделя короче 168 часов: занятие в понедельник 29.03 00:30 местного времени
    # лежит в следующей неделе, хотя до него меньше 168 часов от начала недели 22.03.
    store.calendar.add_event(
        workspace,
        _local(BERLIN, date(2027, 3, 29), 0, 30),
        _local(BERLIN, date(2027, 3, 29), 1),
        student_id=student.id,
    )
    result = await _apply(
        store, template.id, workspace.id, start_week=date(2027, 3, 22), weeks_count=2, timezone="Europe/Berlin"
    )
    assert result == CalendarTemplateApplyResponse(created_events=1, skipped_weeks=1)


@pytest.mark.parametrize(
    ("start_week", "weekday", "start_minute", "end_minute"),
    [
        (date(2027, 3, 22), 7, 150, 210),
        (date(2027, 10, 25), 7, 120, 180),
        (date(2027, 10, 25), 7, 60, 150),
    ],
)
async def test_apply_rejects_nonexistent_or_ambiguous_time(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    start_week: date,
    weekday: int,
    start_minute: int,
    end_minute: int,
) -> None:
    template, weeks = store.add_template("Перевод часов")
    store.add_event(weeks[0], 1, 600, 660, student_id=student.id)
    store.add_event(weeks[0], weekday, start_minute, end_minute, student_id=student.id)
    with pytest.raises(
        ClientError, match="^Время занятия шаблона не существует или неоднозначно из-за перевода часов$"
    ):
        await _apply(store, template.id, workspace.id, start_week=start_week, weeks_count=1, timezone="Europe/Berlin")
    assert store.calendar.events == {} and "events.bulk_create" not in store.calls


@pytest.mark.parametrize(
    ("start_week", "weeks_count", "timezone", "detail"),
    [
        (date(2027, 1, 12), 5, "Europe/Moscow", "Первая неделя должна начинаться с понедельника"),
        (date(2027, 1, 17), 5, "Europe/Moscow", "Первая неделя должна начинаться с понедельника"),
        (date(2027, 1, 11), 0, "Europe/Moscow", "Число недель применения должно быть от 1 до 52"),
        (date(2027, 1, 11), 53, "Europe/Moscow", "Число недель применения должно быть от 1 до 52"),
        (date(2027, 1, 11), 5, "Mars/Base", "Неизвестный часовой пояс"),
        (date(2027, 1, 11), 5, "", "Неизвестный часовой пояс"),
        (date(2027, 1, 11), 5, "../etc/passwd", "Неизвестный часовой пояс"),
        (date(2027, 1, 11), 5, "x" * 300, "Неизвестный часовой пояс"),
        (date(9999, 12, 27), 1, "Europe/Moscow", "Проверьте параметры запроса"),
        (date(1, 1, 1), 1, "Europe/Moscow", "Проверьте параметры запроса"),
    ],
)
async def test_apply_rejects_period_without_database(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
    start_week: date,
    weeks_count: int,
    timezone: str,
    detail: str,
) -> None:
    template, _ = cycle
    store.calls.clear()
    with pytest.raises(ClientError, match=f"^{detail}$"):
        await _apply(store, template.id, workspace.id, start_week, weeks_count, timezone)
    assert store.calls == [] and store.calendar.events == {}


async def test_apply_to_unknown_or_deleted_workspace(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    store.calendar.workspaces[workspace.id] = workspace.model_copy(update={"is_deleted": True})
    for workspace_id in (workspace.id, uuid4()):
        store.calls.clear()
        with pytest.raises(NotFoundError, match="^Воркспейс не найден$"):
            await _apply(store, template.id, workspace_id)
        assert store.calls == ["workspaces.lock", "workspaces.get_active"]
    assert store.calendar.events == {}


async def test_apply_unknown_template(store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    with pytest.raises(NotFoundError, match="^Шаблон не найден$"):
        await _apply(store, uuid4(), workspace.id)
    assert store.calls == ["workspaces.lock", "workspaces.get_active", "templates.get_for_update"]


async def test_apply_rejects_deleted_group_without_partial_write(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    group: StudentGroup,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    store.students.groups[group.id] = group.model_copy(update={"is_deleted": True})
    with pytest.raises(ClientError, match="^В шаблоне есть занятие удалённой группы$"):
        await _apply(store, template.id, workspace.id, weeks_count=2)
    assert store.calendar.events == {} and "events.bulk_create" not in store.calls


async def test_apply_rejects_deleted_student_without_partial_write(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    store.students.students[student.id] = student.model_copy(update={"is_deleted": True})
    with pytest.raises(ClientError, match="^В шаблоне есть занятие удалённого ученика$"):
        await _apply(store, template.id, workspace.id, weeks_count=2)
    assert store.calendar.events == {}


async def test_apply_ignores_deleted_participant_in_skipped_week(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    student: Student,
    group: StudentGroup,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    store.students.groups[group.id] = group.model_copy(update={"is_deleted": True})
    store.calendar.add_event(
        workspace, _local(MSK, date(2027, 1, 18), 9), _local(MSK, date(2027, 1, 18), 10), student_id=student.id
    )
    result = await _apply(store, template.id, workspace.id, weeks_count=3)
    assert result == CalendarTemplateApplyResponse(created_events=2, skipped_weeks=1)
    assert all(item[2] == student.id for item in _active(store, workspace))


async def test_operations_require_their_repositories(
    store: TemplatesStore,
    workspace: CalendarWorkspace,
    cycle: tuple[CalendarTemplate, list[CalendarTemplateWeek]],
) -> None:
    template, _ = cycle
    bare = CalendarTemplateService(calendar_template_repository(store))
    with pytest.raises(RuntimeError, match="без репозитория недель шаблона"):
        await bare.create_template(CalendarTemplateCreateRequest(name="Новый"))
    request = _request(workspace.id, date(2027, 1, 11), 1, "Europe/Moscow")
    with pytest.raises(RuntimeError, match="без репозитория воркспейсов"):
        await bare.apply_template(template.id, request)
    calendar = store.calendar
    partial: dict[str, Any] = {
        "workspace_repository": calendar_workspace_repository(calendar),
        "event_repository": calendar_event_repository(calendar),
    }
    with pytest.raises(RuntimeError, match="без репозитория занятий шаблона"):
        await CalendarTemplateService(
            calendar_template_repository(store), week_repository=calendar_template_week_repository(store), **partial
        ).apply_template(template.id, request)
    with pytest.raises(RuntimeError, match="без репозитория занятий$"):
        await CalendarTemplateService(
            calendar_template_repository(store), workspace_repository=calendar_workspace_repository(calendar)
        ).apply_template(template.id, request)
    complete: dict[str, Any] = {
        **partial,
        "week_repository": calendar_template_week_repository(store),
        "template_event_repository": calendar_template_event_repository(store),
    }
    with pytest.raises(RuntimeError, match="без репозитория учеников"):
        await CalendarTemplateService(calendar_template_repository(store), **complete).apply_template(
            template.id, request
        )
    with pytest.raises(RuntimeError, match="без репозитория групп"):
        await CalendarTemplateService(
            calendar_template_repository(store), **complete, student_repository=student_repository(calendar.students)
        ).apply_template(template.id, _request(workspace.id, date(2027, 1, 11), 2, "Europe/Moscow"))
    assert store.calendar.events == {}
