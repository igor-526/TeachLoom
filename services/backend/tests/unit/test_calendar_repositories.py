from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from sqlalchemy import Column, MetaData, Table, Uuid
from sqlalchemy.dialects import postgresql

from core.entities import CalendarEvent, CalendarWorkspace, Entity, TeacherEntryTicket
from depends.repositories import get_calendar_event_repository, get_calendar_workspace_repository
from repositories import (
    AbstractRepository,
    CalendarEventRepository,
    CalendarWorkspaceRepository,
    TeacherEntryTicketRepository,
    acquire_seeding_lock,
)
from repositories.calendar_template_repository import CALENDAR_TEMPLATES_LOCK_KEY
from repositories.calendar_workspace_repository import CALENDAR_WORKSPACES_LOCK_KEY
from repositories.folder_repository import TREE_LOCK_KEY
from repositories.seeding_lock_repository import SEEDING_LOCK_KEY
from repositories.student_group_member_repository import STUDENTS_LOCK_KEY

NOW = datetime(2026, 12, 22, 7, 0, tzinfo=UTC)


def _sql(session: AsyncMock, *, literal: bool = False) -> str:
    stmt = session.execute.call_args.args[0]
    kwargs: dict[str, Any] = {"compile_kwargs": {"literal_binds": True}} if literal else {}
    return str(stmt.compile(dialect=postgresql.dialect(), **kwargs))


def _params(session: AsyncMock) -> dict[str, Any]:
    return session.execute.call_args.args[0].compile(dialect=postgresql.dialect()).params


def _make_session(rows: list[dict[str, object]] | None = None, scalar: object = None) -> AsyncMock:
    session = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows or []
    result.mappings.return_value.first.return_value = rows[0] if rows else None
    result.scalars.return_value.first.return_value = scalar
    session.execute.return_value = result
    return session


def _service(**values: object) -> dict[str, object]:
    return {"id": uuid4(), "is_deleted": False, "deleted_at": None, "created_at": NOW, "updated_at": None, **values}


def _event_row(**values: object) -> dict[str, object]:
    return _service(
        workspace_id=uuid4(),
        student_id=uuid4(),
        group_id=None,
        starts_at=NOW,
        ends_at=NOW + timedelta(hours=1),
        **values,
    )


def test_lock_keys_are_distinct() -> None:
    keys = {
        TREE_LOCK_KEY,
        STUDENTS_LOCK_KEY,
        CALENDAR_WORKSPACES_LOCK_KEY,
        SEEDING_LOCK_KEY,
        CALENDAR_TEMPLATES_LOCK_KEY,
    }
    assert len(keys) == 5
    assert (CALENDAR_WORKSPACES_LOCK_KEY, SEEDING_LOCK_KEY) == (7_310_014_216_513_020_013, 7_310_014_216_513_020_014)
    assert CALENDAR_TEMPLATES_LOCK_KEY == 7_310_014_216_513_020_015


async def test_workspace_reads_and_lock() -> None:
    stored = _service(name="Школа")
    session = _make_session([stored])
    repo = get_calendar_workspace_repository(session)
    assert isinstance(repo, CalendarWorkspaceRepository) and repo.entity is CalendarWorkspace

    items = await repo.list_active()
    assert [item.id for item in items] == [stored["id"]] and isinstance(items[0], CalendarWorkspace)
    assert _sql(session).endswith("FROM calendar_workspaces \nWHERE calendar_workspaces.is_deleted = false")

    found = await repo.get_active(stored["id"])  # type: ignore[arg-type]
    assert found is not None and found.name == "Школа"
    assert _sql(session).endswith(
        "WHERE calendar_workspaces.id = %(id_1)s::UUID AND calendar_workspaces.is_deleted = false"
    )
    session.execute.return_value.mappings.return_value.first.return_value = None
    assert await repo.get_active(uuid4()) is None

    await repo.lock()
    assert _sql(session, literal=True) == (
        f"SELECT pg_advisory_xact_lock({CALENDAR_WORKSPACES_LOCK_KEY}) AS pg_advisory_xact_lock_1"
    )


class IdOnlyRepository(AbstractRepository[Entity]):
    table = Table("id_only", MetaData(), Column("id", Uuid, primary_key=True))
    entity = Entity


async def test_upsert_many_empty_batch_without_query() -> None:
    session = _make_session()
    await CalendarWorkspaceRepository(session).upsert_many([])
    session.execute.assert_not_awaited()


async def test_upsert_many_workspaces() -> None:
    session = _make_session()
    repo = CalendarWorkspaceRepository(session)
    seeded = CalendarWorkspace(name="Основной")
    await repo.upsert_many([seeded])
    sql = _sql(session)
    assert sql.startswith(
        "INSERT INTO calendar_workspaces (id, name, is_deleted, deleted_at, created_at, updated_at) VALUES "
    )
    assert sql.endswith(
        "ON CONFLICT (id) DO UPDATE SET name = excluded.name, is_deleted = false, deleted_at = NULL, "
        "updated_at = excluded.updated_at "
        "WHERE calendar_workspaces.name IS DISTINCT FROM excluded.name OR calendar_workspaces.is_deleted = true"
    )
    params = _params(session)
    assert (params["id_m0"], params["name_m0"], params["is_deleted_m0"]) == (seeded.id, "Основной", False)
    assert params["deleted_at_m0"] is None and params["created_at_m0"] == seeded.created_at
    assert params["updated_at_m0"] is not None


async def test_upsert_many_batch_keeps_created_at_out_of_update() -> None:
    session = _make_session()
    first, second = CalendarWorkspace(name="Один"), CalendarWorkspace(name="Два")
    await CalendarWorkspaceRepository(session).upsert_many([first, second])
    sql = _sql(session)
    assert sql.count("%(id_m") == 2
    assert "created_at = excluded" not in sql and "id = excluded" not in sql
    params = _params(session)
    assert (params["id_m0"], params["id_m1"]) == (first.id, second.id)
    assert params["updated_at_m0"] == params["updated_at_m1"]


async def test_upsert_many_compares_every_data_column_with_nulls() -> None:
    session = _make_session()
    event = CalendarEvent(workspace_id=uuid4(), student_id=uuid4(), starts_at=NOW, ends_at=NOW + timedelta(hours=1))
    await CalendarEventRepository(session).upsert_many([event])
    sql = _sql(session)
    for name in ("workspace_id", "student_id", "group_id", "starts_at", "ends_at"):
        assert f"calendar_events.{name} IS DISTINCT FROM excluded.{name}" in sql
        assert f"{name} = excluded.{name}" in sql
    assert "calendar_events.is_deleted = true" in sql
    assert _params(session)["group_id_m0"] is None


async def test_upsert_many_without_soft_delete_columns() -> None:
    session = _make_session()
    ticket = TeacherEntryTicket(ticket_hash="hash", project_name="demo", expires_at=NOW)
    await TeacherEntryTicketRepository(session).upsert_many([ticket])
    sql = _sql(session)
    assert "is_deleted" not in sql and "deleted_at" not in sql
    assert "updated_at = excluded.updated_at" in sql
    assert "teacher_entry_tickets.ticket_hash IS DISTINCT FROM excluded.ticket_hash" in sql


async def test_upsert_many_without_data_columns_does_nothing_on_conflict() -> None:
    session = _make_session()
    await IdOnlyRepository(session).upsert_many([Entity()])
    assert _sql(session).endswith("ON CONFLICT (id) DO NOTHING")


async def test_event_list_active_in_range() -> None:
    stored = _event_row()
    session = _make_session([stored])
    repo = get_calendar_event_repository(session)
    assert isinstance(repo, CalendarEventRepository) and repo.entity is CalendarEvent

    workspace_id, range_end = uuid4(), NOW + timedelta(days=7)
    items = await repo.list_active_in_range(workspace_id, NOW, range_end)
    assert [item.id for item in items] == [stored["id"]] and isinstance(items[0], CalendarEvent)
    assert _sql(session).endswith(
        "WHERE calendar_events.workspace_id = %(workspace_id_1)s::UUID AND calendar_events.is_deleted = false "
        "AND calendar_events.starts_at < %(starts_at_1)s::TIMESTAMP WITH TIME ZONE "
        "AND calendar_events.ends_at > %(ends_at_1)s::TIMESTAMP WITH TIME ZONE "
        "ORDER BY calendar_events.starts_at, calendar_events.id"
    )
    params = _params(session)
    assert (params["workspace_id_1"], params["starts_at_1"], params["ends_at_1"]) == (workspace_id, range_end, NOW)


async def test_event_update_time_active() -> None:
    stored = _event_row()
    session = _make_session([stored])
    repo = CalendarEventRepository(session)
    starts_at, ends_at = NOW + timedelta(hours=2), NOW + timedelta(hours=3)

    updated = await repo.update_time_active(stored["id"], starts_at, ends_at)  # type: ignore[arg-type]
    assert updated is not None and updated.id == stored["id"]
    sql = _sql(session)
    assert sql.startswith(
        "UPDATE calendar_events SET starts_at=%(starts_at)s::TIMESTAMP WITH TIME ZONE, "
        "ends_at=%(ends_at)s::TIMESTAMP WITH TIME ZONE, updated_at=%(updated_at)s::TIMESTAMP WITH TIME ZONE "
        "WHERE calendar_events.id = %(id_1)s::UUID AND calendar_events.is_deleted = false RETURNING calendar_events.id"
    )
    assert "is_deleted=" not in sql and "workspace_id=" not in sql and "student_id=" not in sql
    params = _params(session)
    assert (params["starts_at"], params["ends_at"], params["id_1"]) == (starts_at, ends_at, stored["id"])

    session.execute.return_value.mappings.return_value.first.return_value = None
    assert await repo.update_time_active(uuid4(), starts_at, ends_at) is None


@pytest.mark.parametrize(("scalar", "expected"), [(uuid4(), True), (None, False)])
async def test_event_soft_delete_active(scalar: object, expected: bool) -> None:
    session = _make_session(scalar=scalar)
    event_id = uuid4()
    assert await CalendarEventRepository(session).soft_delete_active(event_id) is expected
    sql = _sql(session)
    assert sql.startswith("UPDATE calendar_events SET is_deleted=%(is_deleted)s, deleted_at=")
    assert sql.endswith(
        "WHERE calendar_events.id = %(id_1)s::UUID AND calendar_events.is_deleted = false RETURNING calendar_events.id"
    )
    params = _params(session)
    assert params["id_1"] == event_id and params["is_deleted"] is True and params["deleted_at"] is not None


async def test_event_soft_delete_for_workspace() -> None:
    session = _make_session()
    workspace_id = uuid4()
    await CalendarEventRepository(session).soft_delete_for_workspace(workspace_id)
    sql = _sql(session)
    assert sql.startswith("UPDATE calendar_events SET is_deleted=%(is_deleted)s, deleted_at=")
    assert sql.endswith(
        "WHERE calendar_events.workspace_id = %(workspace_id_1)s::UUID AND calendar_events.is_deleted = false"
    )
    params = _params(session)
    assert params["workspace_id_1"] == workspace_id and params["is_deleted"] is True


async def test_acquire_seeding_lock() -> None:
    session = _make_session()
    await acquire_seeding_lock(session)
    assert (
        _sql(session, literal=True) == f"SELECT pg_advisory_xact_lock({SEEDING_LOCK_KEY}) AS pg_advisory_xact_lock_1"
    )


async def test_setting_lock_and_conditional_event_update() -> None:
    from depends.repositories import get_user_setting_repository

    session = _make_session([{"key": "calendar.event_statuses", "id": uuid4(), "value": []}])
    repo = get_user_setting_repository(session)
    assert await repo.get_by_key("calendar.event_statuses") is not None
    assert "FOR UPDATE" not in _sql(session)
    await repo.get_by_key("calendar.event_statuses", for_update=True)
    assert "FOR UPDATE" in _sql(session)
    status_id = uuid4()
    session = _make_session([_event_row(status_id=status_id)])
    events = get_calendar_event_repository(session)
    event = await events.update_status_active(uuid4(), status_id)
    assert event and event.status_id == status_id
    assert "is_deleted = false" in _sql(session) and "starts_at=" not in _sql(session)
    await events.clear_status(status_id)
    assert "WHERE calendar_events.status_id =" in _sql(session) and "is_deleted" not in _sql(session)
    assert _params(session)["status_id"] is None


async def test_update_event_details_writes_both_fields_in_one_statement() -> None:
    status_id = uuid4()
    event_id = uuid4()
    comment = "Строка\n😀"
    session = _make_session([_event_row(id=event_id, status_id=status_id, comment=comment)])
    events = get_calendar_event_repository(session)
    event = await events.update_details_active(event_id, status_id, comment)
    assert event and (event.id, event.status_id, event.comment) == (event_id, status_id, comment)
    assert "is_deleted = false" in _sql(session)
    params = _params(session)
    assert (params["status_id"], params["comment"]) == (status_id, comment)

    events = get_calendar_event_repository(_make_session())
    assert await events.update_details_active(event_id, None, None) is None
