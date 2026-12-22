from typing import Any
from uuid import UUID, uuid4

import pytest

from core.entities import CalendarTemplateWeek, Student, StudentGroup
from core.exceptions import ClientError, NotFoundError
from core.schemas.api import (
    CalendarTemplateEventCreateRequest,
    CalendarTemplateEventDeleteResponse,
    CalendarTemplateEventTimeRequest,
)
from core.services import CalendarTemplateEventService
from tests.calendar_template_fakes import (
    FakeCalendarTemplateEventRepository,
    TemplatesStore,
    calendar_template_event_repository,
    calendar_template_repository,
    calendar_template_week_repository,
)
from tests.student_fakes import student_group_repository, student_repository

RANGE_DETAIL = "^Время занятия шаблона должно быть в пределах суток$"
WEEKDAY_DETAIL = r"^Укажите день недели от 1 \(понедельник\) до 7 \(воскресенье\)$"
ORDER_DETAIL = "^Окончание занятия должно быть позже начала$"
INVALID_TIMES = [
    (0, 600, 660, WEEKDAY_DETAIL),
    (8, 600, 660, WEEKDAY_DETAIL),
    (1, -1, 60, RANGE_DETAIL),
    (1, 1440, 1441, RANGE_DETAIL),
    (1, 600, 1441, RANGE_DETAIL),
    (1, 600, 0, RANGE_DETAIL),
    (1, 660, 600, ORDER_DETAIL),
    (1, 600, 600, ORDER_DETAIL),
]


@pytest.fixture
def store() -> TemplatesStore:
    return TemplatesStore()


@pytest.fixture
def student(store: TemplatesStore) -> Student:
    return store.students.add_student("Иванов", "Иван")


@pytest.fixture
def group(store: TemplatesStore) -> StudentGroup:
    return store.students.add_group("Английский")


@pytest.fixture
def week(store: TemplatesStore) -> CalendarTemplateWeek:
    _, (week, _) = store.add_template("Цикл", weeks=2)
    return week


def _service(store: TemplatesStore, **overrides: Any) -> CalendarTemplateEventService:
    repositories: dict[str, Any] = {
        "template_repository": calendar_template_repository(store),
        "student_repository": student_repository(store.students),
        "group_repository": student_group_repository(store.students),
    }
    return CalendarTemplateEventService(
        overrides.pop("template_event_repository", calendar_template_event_repository(store)),
        calendar_template_week_repository(store),
        **(repositories | overrides),
    )


def _create(
    student_id: UUID | None = None, group_id: UUID | None = None, weekday: int = 1, start: int = 600, end: int = 660
) -> CalendarTemplateEventCreateRequest:
    return CalendarTemplateEventCreateRequest(
        student_id=student_id, group_id=group_id, weekday=weekday, start_minute=start, end_minute=end
    )


async def test_list_events_in_week_order(store: TemplatesStore, student: Student, week: CalendarTemplateWeek) -> None:
    late = store.add_event(week, 3, 600, 660, student_id=student.id)
    early = store.add_event(week, 1, 720, 780, student_id=student.id)
    morning = store.add_event(week, 1, 540, 600, student_id=student.id)
    service = CalendarTemplateEventService(
        calendar_template_event_repository(store), calendar_template_week_repository(store)
    )
    cards = await service.list_events(week.id)
    assert [card.id for card in cards] == [morning.id, early.id, late.id]
    assert cards[0].model_dump() == {
        "id": morning.id,
        "week_id": week.id,
        "student_id": student.id,
        "group_id": None,
        "weekday": 1,
        "start_minute": 540,
        "end_minute": 600,
    }
    assert store.calls == ["weeks.get_by_id", "template_events.list_for_week"]
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await service.list_events(uuid4())


async def test_create_event_for_student_and_group(
    store: TemplatesStore, student: Student, group: StudentGroup, week: CalendarTemplateWeek
) -> None:
    service = _service(store)
    first = await service.create_event(week.id, _create(student_id=student.id, start=0, end=60))
    second = await service.create_event(week.id, _create(group_id=group.id, weekday=7, start=1380, end=1440))
    assert (first.student_id, first.group_id, first.start_minute) == (student.id, None, 0)
    assert (second.student_id, second.group_id, second.end_minute) == (None, group.id, 1440)
    assert [item.id for item in store.week_events(week.id)] == [first.id, second.id]
    assert store.calls[:5] == [
        "weeks.get_by_id",
        "templates.get_for_update",
        "weeks.get_by_id",
        "template_events.create",
        "weeks.get_by_id",
    ]


@pytest.mark.parametrize(("weekday", "start", "end", "detail"), INVALID_TIMES)
async def test_create_event_rejects_time_without_database(
    store: TemplatesStore,
    student: Student,
    week: CalendarTemplateWeek,
    weekday: int,
    start: int,
    end: int,
    detail: str,
) -> None:
    with pytest.raises(ClientError, match=detail):
        await _service(store).create_event(
            week.id, _create(student_id=student.id, weekday=weekday, start=start, end=end)
        )
    assert store.calls == [] and store.events == {}


@pytest.mark.parametrize("both", [True, False])
async def test_create_event_requires_one_participant(
    store: TemplatesStore, student: Student, group: StudentGroup, week: CalendarTemplateWeek, both: bool
) -> None:
    payload = _create(student_id=student.id, group_id=group.id) if both else _create()
    with pytest.raises(ClientError, match="^Укажите ученика или группу$"):
        await _service(store).create_event(week.id, payload)
    assert store.calls == []


async def test_create_event_rejects_missing_participants(
    store: TemplatesStore, student: Student, group: StudentGroup, week: CalendarTemplateWeek
) -> None:
    store.students.students[student.id] = student.model_copy(update={"is_deleted": True})
    store.students.groups[group.id] = group.model_copy(update={"is_deleted": True})
    service = _service(store)
    for payload in (_create(student_id=student.id), _create(student_id=uuid4())):
        with pytest.raises(ClientError, match="^Указан несуществующий ученик$"):
            await service.create_event(week.id, payload)
    for payload in (_create(group_id=group.id), _create(group_id=uuid4())):
        with pytest.raises(ClientError, match="^Указана несуществующая группа$"):
            await service.create_event(week.id, payload)
    assert store.events == {} and "template_events.create" not in store.calls


async def test_create_event_in_unknown_or_removed_week(
    store: TemplatesStore, student: Student, week: CalendarTemplateWeek
) -> None:
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await _service(store).create_event(uuid4(), _create(student_id=student.id))
    for concurrent in (
        lambda: store.delete_template(week.template_id),
        lambda: store.delete_week(week.id),
    ):
        store.on_lock = concurrent
        with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
            await _service(store).create_event(week.id, _create(student_id=student.id))
    assert store.events == {} and "template_events.create" not in store.calls


async def test_change_event_time_keeps_participant(
    store: TemplatesStore, student: Student, week: CalendarTemplateWeek
) -> None:
    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    store.students.students[student.id] = student.model_copy(update={"is_deleted": True})
    card = await _service(store).change_event_time(
        event.id, CalendarTemplateEventTimeRequest(weekday=5, start_minute=1380, end_minute=1440)
    )
    assert (card.id, card.week_id, card.student_id) == (event.id, week.id, student.id)
    assert (card.weekday, card.start_minute, card.end_minute) == (5, 1380, 1440)
    assert store.events[event.id].weekday == 5
    assert store.calls == [
        "template_events.get_by_id",
        "weeks.get_by_id",
        "templates.get_for_update",
        "template_events.get_by_id",
        "template_events.update_time",
    ]


@pytest.mark.parametrize(("weekday", "start", "end", "detail"), INVALID_TIMES)
async def test_change_event_time_rejects_without_database(
    store: TemplatesStore,
    student: Student,
    week: CalendarTemplateWeek,
    weekday: int,
    start: int,
    end: int,
    detail: str,
) -> None:
    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    with pytest.raises(ClientError, match=detail):
        await _service(store).change_event_time(
            event.id, CalendarTemplateEventTimeRequest(weekday=weekday, start_minute=start, end_minute=end)
        )
    assert store.calls == [] and store.events[event.id] == event


async def test_event_operations_on_missing_event(
    store: TemplatesStore, student: Student, week: CalendarTemplateWeek, monkeypatch: pytest.MonkeyPatch
) -> None:
    payload = CalendarTemplateEventTimeRequest(weekday=2, start_minute=600, end_minute=660)
    service = _service(store)
    with pytest.raises(NotFoundError, match="^Занятие шаблона не найдено$"):
        await service.change_event_time(uuid4(), payload)
    with pytest.raises(NotFoundError, match="^Занятие шаблона не найдено$"):
        await service.delete_event(uuid4())

    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    store.on_lock = lambda: store.events.pop(event.id)
    with pytest.raises(NotFoundError, match="^Занятие шаблона не найдено$"):
        await service.delete_event(event.id)
    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    store.on_lock = lambda: store.delete_template(week.template_id)
    with pytest.raises(NotFoundError, match="^Занятие шаблона не найдено$"):
        await service.change_event_time(event.id, payload)
    assert "template_events.update_time" not in store.calls and "template_events.delete" not in store.calls

    _, (other,) = store.add_template("Другой")
    vanishing = store.add_event(other, 1, 600, 660, student_id=student.id)
    repository = FakeCalendarTemplateEventRepository(store)

    async def update_time(*args: object) -> None:
        return None

    monkeypatch.setattr(repository, "update_time", update_time)
    with pytest.raises(NotFoundError, match="^Занятие шаблона не найдено$"):
        await _service(store, template_event_repository=repository).change_event_time(vanishing.id, payload)


async def test_delete_event_is_physical(store: TemplatesStore, student: Student, week: CalendarTemplateWeek) -> None:
    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    kept = store.add_event(week, 2, 600, 660, student_id=student.id)
    assert await _service(store).delete_event(event.id) == CalendarTemplateEventDeleteResponse()
    assert store.events == {kept.id: kept}
    assert store.calls[-1] == "template_events.delete"


async def test_operations_require_their_repositories(
    store: TemplatesStore, student: Student, week: CalendarTemplateWeek
) -> None:
    event = store.add_event(week, 1, 600, 660, student_id=student.id)
    bare = CalendarTemplateEventService(
        calendar_template_event_repository(store), calendar_template_week_repository(store)
    )
    with pytest.raises(RuntimeError, match="без репозитория шаблонов"):
        await bare.create_event(week.id, _create(student_id=student.id))
    with pytest.raises(RuntimeError, match="без репозитория шаблонов"):
        await bare.delete_event(event.id)
    locking = _service(store, student_repository=None, group_repository=None)
    with pytest.raises(RuntimeError, match="без репозитория учеников"):
        await locking.create_event(week.id, _create(student_id=student.id))
    group = store.students.add_group("Английский")
    with pytest.raises(RuntimeError, match="без репозитория групп"):
        await locking.create_event(week.id, _create(group_id=group.id))
    assert list(store.events) == [event.id]
