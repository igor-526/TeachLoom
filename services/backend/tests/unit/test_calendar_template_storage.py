import ast
import runpy
from pathlib import Path
from typing import Any
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy import CheckConstraint, DateTime, Integer, SmallInteger, String, Table, UniqueConstraint
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

from core.entities import CalendarTemplate, CalendarTemplateEvent, CalendarTemplateWeek, SoftDeleteMixin
from core.exceptions import ClientError
from models import calendar_template_events_table, calendar_template_weeks_table, calendar_templates_table

SOURCE = Path(__file__).resolve().parents[2] / "src"
MIGRATION = SOURCE / "migration" / "versions" / "20261222_0007_calendar_templates.py"
TIMESTAMPS = {"created_at", "updated_at"}
TABLES = (
    ("calendar_templates", calendar_templates_table),
    ("calendar_template_weeks", calendar_template_weeks_table),
    ("calendar_template_events", calendar_template_events_table),
)


def _ddl(table: Table) -> dict[str, str]:
    return {str(index.name): str(CreateIndex(index).compile(dialect=postgresql.dialect())) for index in table.indexes}


def test_calendar_templates_table_metadata() -> None:
    columns = calendar_templates_table.c
    assert set(columns.keys()) == {"id", "name", *TIMESTAMPS}
    assert isinstance(columns.name.type, String) and columns.name.type.length == 100 and not columns.name.nullable
    assert not columns.created_at.nullable and columns.updated_at.nullable
    assert _ddl(calendar_templates_table) == {
        "uq_calendar_templates_lower_name": (
            "CREATE UNIQUE INDEX uq_calendar_templates_lower_name ON calendar_templates (lower(name))"
        )
    }


def test_calendar_template_weeks_table_metadata() -> None:
    columns = calendar_template_weeks_table.c
    assert set(columns.keys()) == {"id", "template_id", "position", *TIMESTAMPS}
    assert isinstance(columns.position.type, Integer) and not columns.position.nullable
    [foreign_key] = columns.template_id.foreign_keys
    assert (foreign_key.target_fullname, foreign_key.ondelete) == ("calendar_templates.id", "CASCADE")
    [unique] = [item for item in calendar_template_weeks_table.constraints if isinstance(item, UniqueConstraint)]
    assert unique.name == "uq_calendar_template_weeks_template_id_position"
    assert [column.name for column in unique.columns] == ["template_id", "position"]
    ddl = str(CreateTable(calendar_template_weeks_table).compile(dialect=postgresql.dialect()))
    assert (
        "CONSTRAINT uq_calendar_template_weeks_template_id_position UNIQUE (template_id, position) "
        "DEFERRABLE INITIALLY IMMEDIATE"
    ) in ddl


def test_calendar_template_events_table_metadata() -> None:
    columns = calendar_template_events_table.c
    assert set(columns.keys()) == {
        "id",
        "week_id",
        "student_id",
        "group_id",
        "weekday",
        "start_minute",
        "end_minute",
        *TIMESTAMPS,
    }
    assert not columns.week_id.nullable and columns.student_id.nullable and columns.group_id.nullable
    for column in (columns.weekday, columns.start_minute, columns.end_minute):
        assert isinstance(column.type, SmallInteger) and not column.nullable
    targets = {
        "week_id": ("calendar_template_weeks.id", "CASCADE"),
        "student_id": ("students.id", "RESTRICT"),
        "group_id": ("student_groups.id", "RESTRICT"),
    }
    for name, target in targets.items():
        [foreign_key] = columns[name].foreign_keys
        assert (foreign_key.target_fullname, foreign_key.ondelete) == target
    assert _ddl(calendar_template_events_table) == {
        "ix_calendar_template_events_week_id": (
            "CREATE INDEX ix_calendar_template_events_week_id ON calendar_template_events (week_id)"
        )
    }


def test_calendar_template_tables_have_no_soft_delete_or_checks() -> None:
    for _, table in TABLES:
        assert not {"is_deleted", "deleted_at"} & set(table.c.keys())
        assert not [item for item in table.constraints if isinstance(item, CheckConstraint)]
        assert all(column.type.length for column in table.c if isinstance(column.type, String))
    for entity in (CalendarTemplate, CalendarTemplateWeek, CalendarTemplateEvent):
        assert not issubclass(entity, SoftDeleteMixin)


def test_calendar_templates_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(MIGRATION))
    assert (migration["revision"], migration["down_revision"]) == ("20261222_0007", "20261222_0006")

    migration["upgrade"]()
    assert {call[0] for call in op.method_calls} == {"create_table", "create_index"}
    tables = {call.args[0]: call.args[1:] for call in op.create_table.call_args_list}
    assert list(tables) == [name for name, _ in TABLES]
    for name, table in TABLES:
        migrated = {item.name: item for item in tables[name] if not isinstance(item, UniqueConstraint)}
        assert set(migrated) == set(table.c.keys())
        for column in table.c:
            assert migrated[column.name].nullable == column.nullable, f"{name}.{column.name}"
            assert type(migrated[column.name].type) is type(column.type) or column.name in {"id", "template_id"}
            if isinstance(column.type, String):
                assert migrated[column.name].type.length == column.type.length
            if isinstance(column.type, DateTime):
                assert migrated[column.name].type.timezone
            expected = {(fk.target_fullname, fk.ondelete, fk.name) for fk in column.foreign_keys}
            assert {
                (fk.target_fullname, fk.ondelete, fk.name) for fk in migrated[column.name].foreign_keys
            } == expected
        assert str(migrated["created_at"].server_default.arg) == "now()"
    [unique] = [item for item in tables["calendar_template_weeks"] if isinstance(item, UniqueConstraint)]
    assert unique.name == "uq_calendar_template_weeks_template_id_position"
    assert (unique.deferrable, unique.initially) == (True, "IMMEDIATE")
    pending = unique._pending_colargs  # type: ignore[attr-defined]
    assert [str(column) for column in pending] == ["template_id", "position"]

    index_calls = {call.args[0]: call for call in op.create_index.call_args_list}
    assert list(index_calls) == ["uq_calendar_templates_lower_name", "ix_calendar_template_events_week_id"]
    names = index_calls["uq_calendar_templates_lower_name"]
    assert names.args[1] == "calendar_templates" and str(names.args[2][0]) == "lower(name)"
    assert names.kwargs == {"unique": True}
    weeks = index_calls["ix_calendar_template_events_week_id"]
    assert weeks.args[1:] == ("calendar_template_events", ["week_id"]) and weeks.kwargs == {"unique": False}

    op.reset_mock()
    migration["downgrade"]()
    assert [call[0] for call in op.method_calls] == [
        "drop_index",
        "drop_table",
        "drop_table",
        "drop_index",
        "drop_table",
    ]
    assert [call.args[0] for call in op.drop_table.call_args_list] == [
        "calendar_template_events",
        "calendar_template_weeks",
        "calendar_templates",
    ]
    assert [call.args[0] for call in op.drop_index.call_args_list] == [
        "ix_calendar_template_events_week_id",
        "uq_calendar_templates_lower_name",
    ]


def test_calendar_templates_migration_does_not_import_application_code() -> None:
    tree = ast.parse(MIGRATION.read_text())
    modules = {
        alias.name if isinstance(node, ast.Import) else str(node.module)
        for node in ast.walk(tree)
        if isinstance(node, ast.Import | ast.ImportFrom)
        for alias in node.names
    }
    assert {module.split(".")[0] for module in modules} == {"sqlalchemy", "alembic"}


@pytest.mark.parametrize(("raw", "expected"), [("Ш", "Ш"), ("  Четверть  ", "Четверть"), ("я" * 100, "я" * 100)])
def test_calendar_template_name_is_trimmed(raw: str, expected: str) -> None:
    assert CalendarTemplate(name=raw).name == expected


@pytest.mark.parametrize("raw", ["", "   ", "я" * 101])
def test_calendar_template_name_length(raw: str) -> None:
    with pytest.raises(ClientError, match="^Наименование шаблона должно содержать от 1 до 100 символов"):
        CalendarTemplate(name=raw)


def test_calendar_template_weeks_count() -> None:
    for count in (1, 52):
        CalendarTemplate.check_weeks_count(count)
    for count in (0, 53):
        with pytest.raises(ClientError, match="^Число недель шаблона должно быть от 1 до 52$"):
            CalendarTemplate.check_weeks_count(count)


def _event(**values: Any) -> CalendarTemplateEvent:
    data: dict[str, Any] = {
        "week_id": uuid4(),
        "student_id": uuid4(),
        "weekday": 1,
        "start_minute": 600,
        "end_minute": 660,
        **values,
    }
    return CalendarTemplateEvent(**data)


def test_calendar_template_event_bounds() -> None:
    assert _event(start_minute=0, end_minute=1440).end_minute == 1440
    assert _event(weekday=7, student_id=None, group_id=uuid4()).student_id is None


@pytest.mark.parametrize("participants", [{"student_id": None}, {"group_id": uuid4()}])
def test_calendar_template_event_requires_one_participant(participants: dict[str, Any]) -> None:
    with pytest.raises(ClientError, match="^Укажите ученика или группу$"):
        _event(**participants)


@pytest.mark.parametrize(
    ("values", "detail"),
    [
        ({"weekday": 0}, r"Укажите день недели от 1 \(понедельник\) до 7 \(воскресенье\)"),
        ({"weekday": 8}, r"Укажите день недели от 1 \(понедельник\) до 7 \(воскресенье\)"),
        ({"start_minute": -1}, "Время занятия шаблона должно быть в пределах суток"),
        ({"end_minute": 1441}, "Время занятия шаблона должно быть в пределах суток"),
        ({"end_minute": 600}, "Окончание занятия должно быть позже начала"),
    ],
)
def test_calendar_template_event_time_errors(values: dict[str, Any], detail: str) -> None:
    with pytest.raises(ClientError, match=f"^{detail}$"):
        _event(**values)
