from uuid import uuid4

import pytest

from core.entities import Student
from core.exceptions import ClientError, NotFoundError
from core.schemas.api import CalendarTemplateWeekStatusResponse, CalendarTemplateWeekSwapRequest
from core.services import CalendarTemplateWeekService
from tests.calendar_template_fakes import (
    TemplatesStore,
    calendar_template_event_repository,
    calendar_template_repository,
    calendar_template_week_repository,
)

OK = CalendarTemplateWeekStatusResponse()
LOCK_WEEK = ["weeks.get_by_id", "templates.get_for_update", "weeks.get_by_id"]


@pytest.fixture
def store() -> TemplatesStore:
    return TemplatesStore()


@pytest.fixture
def student(store: TemplatesStore) -> Student:
    return store.students.add_student("Иванов", "Иван")


def _service(store: TemplatesStore) -> CalendarTemplateWeekService:
    return CalendarTemplateWeekService(
        calendar_template_repository(store),
        calendar_template_week_repository(store),
        template_event_repository=calendar_template_event_repository(store),
    )


def _positions(store: TemplatesStore, template_id: object) -> list[tuple[object, int]]:
    return [(week.id, week.position) for week in store.cycle(template_id)]  # type: ignore[arg-type]


async def test_list_weeks_in_cycle_order(store: TemplatesStore) -> None:
    template, weeks = store.add_template("Цикл", weeks=3)
    store.add_template("Другой", weeks=2)
    service = CalendarTemplateWeekService(
        calendar_template_repository(store), calendar_template_week_repository(store)
    )
    cards = await service.list_weeks(template.id)
    assert [(card.id, card.template_id, card.position) for card in cards] == [
        (week.id, template.id, week.position) for week in weeks
    ]
    assert store.calls == ["templates.get_by_id", "weeks.list_for_template"]
    with pytest.raises(NotFoundError, match="^Шаблон не найден$"):
        await service.list_weeks(uuid4())


async def test_add_week_appends_empty_week(store: TemplatesStore, student: Student) -> None:
    template, weeks = store.add_template("Цикл", weeks=2)
    store.add_event(weeks[0], 1, 600, 660, student_id=student.id)
    card = await _service(store).add_week(template.id)
    assert (card.template_id, card.position) == (template.id, 3)
    assert store.week_events(card.id) == [] and len(store.events) == 1
    assert store.calls == ["templates.get_for_update", "weeks.list_for_template", "weeks.create"]


async def test_add_week_rejects_limit_and_unknown_template(store: TemplatesStore) -> None:
    template, _ = store.add_template("Год", weeks=52)
    with pytest.raises(ClientError, match="^В шаблоне не может быть больше 52 недель$"):
        await _service(store).add_week(template.id)
    with pytest.raises(NotFoundError, match="^Шаблон не найден$"):
        await _service(store).add_week(uuid4())
    assert len(store.weeks) == 52 and "weeks.create" not in store.calls


async def test_duplicate_week_inserts_copy_after_source(store: TemplatesStore, student: Student) -> None:
    group = store.students.add_group("Английский")
    template, (a, b, c) = store.add_template("Цикл", weeks=3)
    source = [
        store.add_event(b, 1, 600, 660, student_id=student.id),
        store.add_event(b, 3, 720, 780, group_id=group.id),
    ]
    store.add_event(a, 2, 600, 660, student_id=student.id)

    card = await _service(store).duplicate_week(b.id)
    assert (card.template_id, card.position) == (template.id, 3)
    assert _positions(store, template.id) == [(a.id, 1), (b.id, 2), (card.id, 3), (c.id, 4)]
    assert store.week_events(b.id) == source
    copies = store.week_events(card.id)
    assert [(item.student_id, item.group_id, item.weekday, item.start_minute, item.end_minute) for item in copies] == [
        (item.student_id, item.group_id, item.weekday, item.start_minute, item.end_minute) for item in source
    ]
    assert {item.id for item in copies}.isdisjoint({item.id for item in source})
    assert store.calls == [
        *LOCK_WEEK,
        "weeks.list_for_template",
        "weeks.shift_positions",
        "weeks.create",
        "template_events.list_for_week",
        "template_events.bulk_create",
    ]


async def test_duplicate_last_and_empty_week(store: TemplatesStore) -> None:
    template, (a, b) = store.add_template("Цикл", weeks=2)
    card = await _service(store).duplicate_week(b.id)
    assert _positions(store, template.id) == [(a.id, 1), (b.id, 2), (card.id, 3)]
    assert store.events == {}


async def test_duplicate_week_rejects_limit(store: TemplatesStore) -> None:
    template, weeks = store.add_template("Год", weeks=52)
    before = _positions(store, template.id)
    with pytest.raises(ClientError, match="^В шаблоне не может быть больше 52 недель$"):
        await _service(store).duplicate_week(weeks[10].id)
    assert _positions(store, template.id) == before and "weeks.shift_positions" not in store.calls


async def test_clear_week_keeps_week_and_others(store: TemplatesStore, student: Student) -> None:
    template, (a, b) = store.add_template("Цикл", weeks=2)
    store.add_event(a, 1, 600, 660, student_id=student.id)
    store.add_event(a, 2, 600, 660, student_id=student.id)
    kept = store.add_event(b, 1, 600, 660, student_id=student.id)
    assert await _service(store).clear_week(a.id) == OK
    assert store.week_events(a.id) == [] and store.week_events(b.id) == [kept]
    assert _positions(store, template.id) == [(a.id, 1), (b.id, 2)]
    assert store.calls == [*LOCK_WEEK, "template_events.delete_for_week"]


async def test_swap_weeks_exchanges_positions(store: TemplatesStore, student: Student) -> None:
    template, (a, b, c) = store.add_template("Цикл", weeks=3)
    event = store.add_event(a, 1, 600, 660, student_id=student.id)
    assert await _service(store).swap_weeks(a.id, CalendarTemplateWeekSwapRequest(other_week_id=c.id)) == OK
    assert _positions(store, template.id) == [(c.id, 1), (b.id, 2), (a.id, 3)]
    assert store.week_events(a.id) == [event]
    assert store.calls == [*LOCK_WEEK, "weeks.get_by_id", "weeks.swap_positions"]


async def test_swap_weeks_rejects_invalid_pairs(store: TemplatesStore) -> None:
    template, (a, b) = store.add_template("Цикл", weeks=2)
    _, (foreign,) = store.add_template("Другой")
    service = _service(store)
    with pytest.raises(ClientError, match="^Выберите другую неделю для обмена$"):
        await service.swap_weeks(a.id, CalendarTemplateWeekSwapRequest(other_week_id=a.id))
    assert store.calls == []
    with pytest.raises(ClientError, match="^Недели принадлежат разным шаблонам$"):
        await service.swap_weeks(a.id, CalendarTemplateWeekSwapRequest(other_week_id=foreign.id))
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await service.swap_weeks(a.id, CalendarTemplateWeekSwapRequest(other_week_id=uuid4()))
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await service.swap_weeks(uuid4(), CalendarTemplateWeekSwapRequest(other_week_id=b.id))
    assert _positions(store, template.id) == [(a.id, 1), (b.id, 2)] and "weeks.swap_positions" not in store.calls


@pytest.mark.parametrize("index", [0, 1, 2])
async def test_delete_week_closes_gap(store: TemplatesStore, student: Student, index: int) -> None:
    template, weeks = store.add_template("Цикл", weeks=3)
    store.add_event(weeks[index], 1, 600, 660, student_id=student.id)
    assert await _service(store).delete_week(weeks[index].id) == OK
    rest = [week.id for week in weeks if week.id != weeks[index].id]
    assert _positions(store, template.id) == [(rest[0], 1), (rest[1], 2)]
    assert store.events == {}
    assert store.calls == [*LOCK_WEEK, "weeks.list_for_template", "weeks.delete", "weeks.shift_positions"]


async def test_delete_week_rejects_only_week_and_unknown(store: TemplatesStore) -> None:
    template, (only,) = store.add_template("Цикл")
    with pytest.raises(ClientError, match="^Нельзя удалить единственную неделю шаблона$"):
        await _service(store).delete_week(only.id)
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await _service(store).delete_week(uuid4())
    assert _positions(store, template.id) == [(only.id, 1)]


@pytest.mark.parametrize("removed", ["template", "week"])
@pytest.mark.parametrize("operation", ["duplicate_week", "clear_week", "delete_week"])
async def test_week_removed_while_waiting_for_lock(
    store: TemplatesStore, student: Student, removed: str, operation: str
) -> None:
    template, (a, b) = store.add_template("Цикл", weeks=2)
    store.add_event(a, 1, 600, 660, student_id=student.id)

    def concurrent() -> None:
        if removed == "template":
            store.delete_template(template.id)
        else:
            store.delete_week(a.id)
            store.weeks[b.id] = b.model_copy(update={"position": 1})

    store.on_lock = concurrent
    with pytest.raises(NotFoundError, match="^Неделя шаблона не найдена$"):
        await getattr(_service(store), operation)(a.id)
    assert store.events == {}
    assert not {"weeks.create", "weeks.delete", "weeks.shift_positions"} & set(store.calls)


async def test_duplicate_uses_positions_read_after_lock(store: TemplatesStore) -> None:
    template, (a, b) = store.add_template("Цикл", weeks=2)

    def concurrent() -> None:
        store.weeks[a.id] = a.model_copy(update={"position": 2})
        store.weeks[b.id] = b.model_copy(update={"position": 1})

    store.on_lock = concurrent
    card = await _service(store).duplicate_week(a.id)
    assert _positions(store, template.id) == [(b.id, 1), (a.id, 2), (card.id, 3)]


async def test_week_content_operations_require_template_events(store: TemplatesStore) -> None:
    _, (week,) = store.add_template("Цикл")
    service = CalendarTemplateWeekService(
        calendar_template_repository(store), calendar_template_week_repository(store)
    )
    for operation in (service.duplicate_week, service.clear_week):
        with pytest.raises(RuntimeError, match="без репозитория занятий шаблона"):
            await operation(week.id)
    assert store.calls == []
