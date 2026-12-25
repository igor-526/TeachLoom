import ast
import runpy
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy import CheckConstraint, DateTime, String, Table
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex

from core.entities import CalendarEvent, CalendarWorkspace
from core.exceptions import ClientError
from models import calendar_events_table, calendar_workspaces_table

SOURCE = Path(__file__).resolve().parents[2] / "src"
MIGRATION = SOURCE / "migration" / "versions" / "20261222_0006_calendar.py"
SERVICE_COLUMNS = {"is_deleted", "deleted_at", "created_at", "updated_at"}
MSK = timezone(timedelta(hours=3))
START = datetime(2026, 12, 22, 10, 0, tzinfo=MSK)


def _ddl(table: Table) -> dict[str, str]:
    return {str(index.name): str(CreateIndex(index).compile(dialect=postgresql.dialect())) for index in table.indexes}


def _assert_service_columns(table: Table) -> None:
    columns = table.c
    server_default = columns.is_deleted.server_default
    assert not columns.is_deleted.nullable and str(getattr(server_default, "arg", None)) == "false"
    assert columns.deleted_at.nullable and not columns.created_at.nullable and columns.updated_at.nullable


def test_calendar_workspaces_table_metadata() -> None:
    assert set(calendar_workspaces_table.c.keys()) == {"id", "name", *SERVICE_COLUMNS}
    name = calendar_workspaces_table.c.name
    assert isinstance(name.type, String) and name.type.length == 100 and not name.nullable
    _assert_service_columns(calendar_workspaces_table)
    assert _ddl(calendar_workspaces_table) == {
        "uq_calendar_workspaces_lower_name": (
            "CREATE UNIQUE INDEX uq_calendar_workspaces_lower_name ON calendar_workspaces (lower(name)) "
            "WHERE is_deleted = false"
        )
    }


def test_calendar_events_table_metadata() -> None:
    columns = calendar_events_table.c
    assert set(columns.keys()) == {
        "id",
        "workspace_id",
        "status_id",
        "comment",
        "student_id",
        "group_id",
        "starts_at",
        "ends_at",
        *SERVICE_COLUMNS,
    }
    _assert_service_columns(calendar_events_table)
    assert not columns.workspace_id.nullable and columns.student_id.nullable and columns.group_id.nullable
    for column in (columns.starts_at, columns.ends_at):
        assert isinstance(column.type, DateTime) and column.type.timezone and not column.nullable
    targets = {
        "workspace_id": "calendar_workspaces.id",
        "student_id": "students.id",
        "group_id": "student_groups.id",
    }
    for name, target in targets.items():
        [foreign_key] = columns[name].foreign_keys
        assert foreign_key.target_fullname == target and foreign_key.ondelete == "RESTRICT"
    assert columns.status_id.nullable
    assert isinstance(columns.comment.type, String) and columns.comment.type.length == 2047
    assert columns.comment.nullable
    assert _ddl(calendar_events_table) == {
        "ix_calendar_events_status_id": (
            "CREATE INDEX ix_calendar_events_status_id ON calendar_events (status_id) WHERE status_id IS NOT NULL"
        ),
        "ix_calendar_events_workspace_id_starts_at": (
            "CREATE INDEX ix_calendar_events_workspace_id_starts_at ON calendar_events (workspace_id, starts_at) "
            "WHERE is_deleted = false"
        ),
    }
    for table in (calendar_workspaces_table, calendar_events_table):
        assert not [item for item in table.constraints if isinstance(item, CheckConstraint)]


def test_calendar_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(MIGRATION))
    assert (migration["revision"], migration["down_revision"]) == ("20261222_0006", "20261221_0005")

    migration["upgrade"]()
    # Только схема: строку основного воркспейса создаёт сидирование при старте backend.
    assert {call[0] for call in op.method_calls} == {"create_table", "create_index"}
    tables = {call.args[0]: call.args[1:] for call in op.create_table.call_args_list}
    assert list(tables) == ["calendar_workspaces", "calendar_events"]
    for name, table in (
        ("calendar_workspaces", calendar_workspaces_table),
        ("calendar_events", calendar_events_table),
    ):
        migrated = {item.name: item for item in tables[name]}
        later_columns = {"status_id", "comment"}
        assert set(migrated) == set(table.c.keys()) - later_columns
        for column in table.c:
            if column.name in later_columns:
                continue
            assert migrated[column.name].nullable == column.nullable, f"{name}.{column.name}"
            if isinstance(column.type, String):
                assert migrated[column.name].type.length == column.type.length
            if isinstance(column.type, DateTime):
                assert migrated[column.name].type.timezone
            expected = {(fk.target_fullname, fk.ondelete, fk.name) for fk in column.foreign_keys}
            assert {
                (fk.target_fullname, fk.ondelete, fk.name) for fk in migrated[column.name].foreign_keys
            } == expected
        assert str(migrated["is_deleted"].server_default.arg) == "false"

    index_calls = {call.args[0]: call for call in op.create_index.call_args_list}
    assert list(index_calls) == ["uq_calendar_workspaces_lower_name", "ix_calendar_events_workspace_id_starts_at"]
    names = index_calls["uq_calendar_workspaces_lower_name"]
    assert names.args[1] == "calendar_workspaces" and str(names.args[2][0]) == "lower(name)"
    assert names.kwargs["unique"] is True and str(names.kwargs["postgresql_where"]) == "is_deleted = false"
    interval = index_calls["ix_calendar_events_workspace_id_starts_at"]
    assert interval.args[1:] == ("calendar_events", ["workspace_id", "starts_at"])
    assert interval.kwargs["unique"] is False and str(interval.kwargs["postgresql_where"]) == "is_deleted = false"

    op.reset_mock()
    migration["downgrade"]()
    assert [call.args[0] for call in op.drop_index.call_args_list] == [
        "ix_calendar_events_workspace_id_starts_at",
        "uq_calendar_workspaces_lower_name",
    ]
    assert [call.args[0] for call in op.drop_table.call_args_list] == ["calendar_events", "calendar_workspaces"]


def test_calendar_comment_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(MIGRATION.with_name("20261225_0009_calendar_event_comment.py")))
    assert (migration["revision"], migration["down_revision"]) == ("20261225_0009", "20261222_0008")
    migration["upgrade"]()
    table, column = op.add_column.call_args.args
    assert table == "calendar_events"
    assert column.name == "comment" and column.nullable and column.type.length == 2047
    migration["downgrade"]()
    op.drop_column.assert_called_once_with("calendar_events", "comment")


def test_calendar_migration_does_not_import_application_code() -> None:
    tree = ast.parse(MIGRATION.read_text())
    modules = {
        alias.name if isinstance(node, ast.Import) else str(node.module)
        for node in ast.walk(tree)
        if isinstance(node, ast.Import | ast.ImportFrom)
        for alias in node.names
    }
    assert {module.split(".")[0] for module in modules} == {"sqlalchemy", "alembic"}


@pytest.mark.parametrize(("raw", "expected"), [("Ш", "Ш"), ("  Школа  ", "Школа"), ("я" * 100, "я" * 100)])
def test_calendar_workspace_name_is_trimmed(raw: str, expected: str) -> None:
    assert CalendarWorkspace(name=raw).name == expected


@pytest.mark.parametrize("raw", ["", "   ", "я" * 101])
def test_calendar_workspace_name_length(raw: str) -> None:
    with pytest.raises(ClientError, match="от 1 до 100 символов"):
        CalendarWorkspace(name=raw)


def _event(**values: Any) -> CalendarEvent:
    data: dict[str, Any] = {
        "workspace_id": uuid4(),
        "student_id": uuid4(),
        "starts_at": START,
        "ends_at": START + timedelta(hours=1),
        **values,
    }
    return CalendarEvent(**data)


def test_calendar_event_normalizes_to_utc() -> None:
    event = _event()
    assert event.starts_at == datetime(2026, 12, 22, 7, 0, tzinfo=UTC) and event.starts_at.tzinfo is UTC
    assert event.ends_at == datetime(2026, 12, 22, 8, 0, tzinfo=UTC) and event.ends_at.tzinfo is UTC
    assert _event(student_id=None, group_id=uuid4()).student_id is None


@pytest.mark.parametrize("participants", [{"student_id": None}, {"group_id": uuid4()}])
def test_calendar_event_requires_exactly_one_participant(participants: dict[str, Any]) -> None:
    with pytest.raises(ClientError, match="^Укажите ученика или группу$"):
        _event(**participants)


@pytest.mark.parametrize("field", ["starts_at", "ends_at"])
def test_calendar_event_requires_timezone(field: str) -> None:
    with pytest.raises(ClientError, match="^Укажите время с часовым поясом$"):
        _event(**{field: datetime(2026, 12, 22, 10, 0)})


@pytest.mark.parametrize(
    ("duration", "detail"),
    [
        (timedelta(0), "Окончание занятия должно быть позже начала"),
        (timedelta(minutes=-30), "Окончание занятия должно быть позже начала"),
        (timedelta(hours=24, minutes=1), "Занятие не может длиться больше 24 часов"),
    ],
)
def test_calendar_event_interval_errors(duration: timedelta, detail: str) -> None:
    with pytest.raises(ClientError, match=f"^{detail}$"):
        _event(ends_at=START + duration)
    with pytest.raises(ClientError, match=f"^{detail}$"):
        CalendarEvent.normalize_time(START, START + duration)


def test_calendar_event_allows_24_hours() -> None:
    assert _event(ends_at=START + timedelta(hours=24)).ends_at - START == timedelta(hours=24)
    starts_at, ends_at = CalendarEvent.normalize_time(START, START + timedelta(hours=24))
    assert (starts_at, ends_at) == (datetime(2026, 12, 22, 7, tzinfo=UTC), datetime(2026, 12, 23, 7, tzinfo=UTC))
    with pytest.raises(ClientError, match="^Укажите время с часовым поясом$"):
        CalendarEvent.normalize_time(START, datetime(2026, 12, 22, 12, 0))
