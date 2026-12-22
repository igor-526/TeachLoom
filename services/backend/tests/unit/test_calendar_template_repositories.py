from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from sqlalchemy.dialects import postgresql

from core.entities import CalendarTemplate, CalendarTemplateEvent, CalendarTemplateWeek
from depends.repositories import (
    get_calendar_template_event_repository,
    get_calendar_template_repository,
    get_calendar_template_week_repository,
)
from repositories import (
    CalendarTemplateEventRepository,
    CalendarTemplateRepository,
    CalendarTemplateWeekRepository,
)
from repositories.calendar_template_repository import CALENDAR_TEMPLATES_LOCK_KEY

NOW = datetime(2026, 12, 22, 7, 0, tzinfo=UTC)
EVENT_COLUMNS = (
    "calendar_template_events.id, calendar_template_events.week_id, calendar_template_events.student_id, "
    "calendar_template_events.group_id, calendar_template_events.weekday, calendar_template_events.start_minute, "
    "calendar_template_events.end_minute, calendar_template_events.created_at, calendar_template_events.updated_at"
)


def _sql(session: AsyncMock, *, literal: bool = False) -> str:
    stmt = session.execute.call_args.args[0]
    kwargs: dict[str, Any] = {"compile_kwargs": {"literal_binds": True}} if literal else {}
    return str(stmt.compile(dialect=postgresql.dialect(), **kwargs))


def _params(session: AsyncMock) -> dict[str, Any]:
    return session.execute.call_args.args[0].compile(dialect=postgresql.dialect()).params


def _make_session(rows: list[dict[str, object]] | None = None) -> AsyncMock:
    session = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows or []
    result.mappings.return_value.first.return_value = rows[0] if rows else None
    session.execute.return_value = result
    return session


def _row(**values: object) -> dict[str, object]:
    return {"id": uuid4(), "created_at": NOW, "updated_at": None, **values}


def _event_row(**values: object) -> dict[str, object]:
    data: dict[str, object] = {
        "week_id": uuid4(),
        "student_id": uuid4(),
        "group_id": None,
        "weekday": 1,
        "start_minute": 600,
        "end_minute": 660,
        **values,
    }
    return _row(**data)


async def test_template_lock_and_row_lock() -> None:
    stored = _row(name="Четверть")
    session = _make_session([stored])
    repo = get_calendar_template_repository(session)
    assert isinstance(repo, CalendarTemplateRepository) and repo.entity is CalendarTemplate

    await repo.lock_names()
    assert _sql(session, literal=True) == (
        f"SELECT pg_advisory_xact_lock({CALENDAR_TEMPLATES_LOCK_KEY}) AS pg_advisory_xact_lock_1"
    )
    found = await repo.get_for_update(stored["id"])  # type: ignore[arg-type]
    assert found is not None and found.name == "Четверть"
    assert _sql(session).endswith("WHERE calendar_templates.id = %(id_1)s::UUID FOR UPDATE")
    session.execute.return_value.mappings.return_value.first.return_value = None
    assert await repo.get_for_update(uuid4()) is None


async def test_week_list_and_positions() -> None:
    stored = _row(template_id=uuid4(), position=1)
    session = _make_session([stored])
    repo = get_calendar_template_week_repository(session)
    assert isinstance(repo, CalendarTemplateWeekRepository) and repo.entity is CalendarTemplateWeek

    template_id = uuid4()
    items = await repo.list_for_template(template_id)
    assert [item.id for item in items] == [stored["id"]] and isinstance(items[0], CalendarTemplateWeek)
    assert _sql(session).endswith(
        "WHERE calendar_template_weeks.template_id = %(template_id_1)s::UUID ORDER BY calendar_template_weeks.position"
    )

    await repo.shift_positions(template_id, after_position=2, delta=-1)
    assert _sql(session) == (
        "UPDATE calendar_template_weeks SET position=(calendar_template_weeks.position + %(position_1)s::INTEGER), "
        "updated_at=%(updated_at)s::TIMESTAMP WITH TIME ZONE "
        "WHERE calendar_template_weeks.template_id = %(template_id_1)s::UUID "
        "AND calendar_template_weeks.position > %(position_2)s::INTEGER"
    )
    params = _params(session)
    assert (params["position_1"], params["position_2"], params["template_id_1"]) == (-1, 2, template_id)
    assert params["updated_at"] is not None

    first, second = uuid4(), uuid4()
    await repo.swap_positions(first, second)
    assert session.execute.await_count == 3
    sql = " ".join(_sql(session).split())
    assert sql == (
        "UPDATE calendar_template_weeks SET position=CASE WHEN (calendar_template_weeks.id = %(id_1)s::UUID) "
        "THEN (SELECT calendar_template_weeks.position FROM calendar_template_weeks "
        "WHERE calendar_template_weeks.id = %(id_2)s::UUID) "
        "ELSE (SELECT calendar_template_weeks.position FROM calendar_template_weeks "
        "WHERE calendar_template_weeks.id = %(id_3)s::UUID) END, "
        "updated_at=%(updated_at)s::TIMESTAMP WITH TIME ZONE "
        "WHERE calendar_template_weeks.id IN (__[POSTCOMPILE_id_4])"
    )
    params = _params(session)
    assert (params["id_1"], params["id_2"], params["id_3"], params["id_4"]) == (first, second, first, [first, second])


async def test_template_event_reads() -> None:
    stored = _event_row()
    session = _make_session([stored])
    repo = get_calendar_template_event_repository(session)
    assert isinstance(repo, CalendarTemplateEventRepository) and repo.entity is CalendarTemplateEvent

    weeks = [uuid4(), uuid4()]
    items = await repo.list_for_weeks(weeks)
    assert [item.id for item in items] == [stored["id"]] and isinstance(items[0], CalendarTemplateEvent)
    assert _sql(session) == (
        f"SELECT {EVENT_COLUMNS} \nFROM calendar_template_events \n"
        "WHERE calendar_template_events.week_id IN (__[POSTCOMPILE_week_id_1]) "
        "ORDER BY calendar_template_events.weekday, calendar_template_events.start_minute, "
        "calendar_template_events.id"
    )
    assert _params(session)["week_id_1"] == weeks

    week_id = uuid4()
    assert [item.id for item in await repo.list_for_week(week_id)] == [stored["id"]]
    assert _params(session)["week_id_1"] == [week_id]


async def test_template_event_list_for_no_weeks_without_query() -> None:
    session = _make_session()
    assert await CalendarTemplateEventRepository(session).list_for_weeks([]) == []
    session.execute.assert_not_awaited()


async def test_template_event_writes() -> None:
    stored = _event_row(weekday=2, start_minute=630, end_minute=720)
    session = _make_session([stored])
    repo = CalendarTemplateEventRepository(session)

    week_id = uuid4()
    await repo.delete_for_week(week_id)
    assert _sql(session) == (
        "DELETE FROM calendar_template_events WHERE calendar_template_events.week_id = %(week_id_1)s::UUID"
    )
    assert _params(session)["week_id_1"] == week_id

    updated = await repo.update_time(stored["id"], 2, 630, 720)  # type: ignore[arg-type]
    assert updated is not None and (updated.weekday, updated.start_minute, updated.end_minute) == (2, 630, 720)
    sql = _sql(session)
    assert sql == (
        "UPDATE calendar_template_events SET weekday=%(weekday)s::SMALLINT, start_minute=%(start_minute)s::SMALLINT, "
        "end_minute=%(end_minute)s::SMALLINT, updated_at=%(updated_at)s::TIMESTAMP WITH TIME ZONE "
        f"WHERE calendar_template_events.id = %(id_1)s::UUID RETURNING {EVENT_COLUMNS}"
    )
    params = _params(session)
    assert (params["weekday"], params["start_minute"], params["end_minute"]) == (2, 630, 720)
    assert params["id_1"] == stored["id"] and params["updated_at"] is not None

    session.execute.return_value.mappings.return_value.first.return_value = None
    assert await repo.update_time(uuid4(), 2, 630, 720) is None
