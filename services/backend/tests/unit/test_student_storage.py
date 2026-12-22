import runpy
from pathlib import Path
from typing import Any
from unittest.mock import Mock

import pytest
from pydantic import ValidationError
from sqlalchemy import Column, String, Table
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex

from core.entities import SoftDeleteMixin, Student, StudentGroup, StudentGroupMember
from core.exceptions import ClientError
from models import student_group_members_table, student_groups_table, students_table

SOURCE = Path(__file__).resolve().parents[2] / "src"
SERVICE_COLUMNS = {"is_deleted", "deleted_at", "created_at", "updated_at"}


def _ddl(table: Table) -> dict[str, str]:
    return {str(index.name): str(CreateIndex(index).compile(dialect=postgresql.dialect())) for index in table.indexes}


def _server_default(column: Column[Any]) -> str | None:
    default = getattr(column.server_default, "arg", None)
    return None if default is None else str(default)


def _assert_soft_delete(table: Table) -> None:
    columns = table.c
    assert not columns.is_deleted.nullable and _server_default(columns.is_deleted) == "false"
    assert columns.deleted_at.nullable


def _assert_text(table: Table, name: str, length: int, *, empty_default: bool) -> None:
    column = table.c[name]
    assert isinstance(column.type, String) and column.type.length == length and not column.nullable
    if empty_default:
        assert _server_default(column) == "''"
    else:
        assert column.server_default is None


def test_students_table_metadata() -> None:
    names = {"id", "last_name", "first_name", "middle_name", "comment", *SERVICE_COLUMNS}
    assert set(students_table.c.keys()) == names
    _assert_text(students_table, "last_name", 100, empty_default=False)
    _assert_text(students_table, "first_name", 100, empty_default=False)
    _assert_text(students_table, "middle_name", 100, empty_default=True)
    _assert_text(students_table, "comment", 1000, empty_default=True)
    _assert_soft_delete(students_table)
    assert not students_table.indexes


def test_student_groups_table_metadata() -> None:
    assert set(student_groups_table.c.keys()) == {"id", "name", "comment", *SERVICE_COLUMNS}
    _assert_text(student_groups_table, "name", 100, empty_default=False)
    _assert_text(student_groups_table, "comment", 1000, empty_default=True)
    _assert_soft_delete(student_groups_table)
    assert _ddl(student_groups_table) == {
        "uq_student_groups_lower_name": (
            "CREATE UNIQUE INDEX uq_student_groups_lower_name ON student_groups (lower(name)) WHERE is_deleted = false"
        )
    }


def test_student_group_members_table_metadata() -> None:
    columns = student_group_members_table.c
    assert set(columns.keys()) == {"id", "student_id", "group_id", *SERVICE_COLUMNS}
    _assert_soft_delete(student_group_members_table)
    for column, target in ((columns.student_id, "students.id"), (columns.group_id, "student_groups.id")):
        assert not column.nullable
        foreign_key = next(iter(column.foreign_keys))
        assert foreign_key.target_fullname == target and foreign_key.ondelete == "RESTRICT"
    assert _ddl(student_group_members_table) == {
        "ix_student_group_members_student_id": (
            "CREATE INDEX ix_student_group_members_student_id ON student_group_members (student_id)"
        ),
        "uq_student_group_members_group_id_student_id": (
            "CREATE UNIQUE INDEX uq_student_group_members_group_id_student_id "
            "ON student_group_members (group_id, student_id) WHERE is_deleted = false"
        ),
    }


def test_students_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(SOURCE / "migration" / "versions" / "20261221_0005_students.py"))
    assert migration["revision"] == "20261221_0005"
    assert migration["down_revision"] == "20261221_0004"

    migration["upgrade"]()
    tables = {call.args[0]: call.args[1:] for call in op.create_table.call_args_list}
    assert list(tables) == ["students", "student_groups", "student_group_members"]
    columns = {name: {item.name: item for item in items} for name, items in tables.items()}
    for name, table in (
        ("students", students_table),
        ("student_groups", student_groups_table),
        ("student_group_members", student_group_members_table),
    ):
        assert set(columns[name]) == set(table.c.keys())
        for column in table.c:
            migrated = columns[name][column.name]
            assert migrated.nullable == column.nullable, f"{name}.{column.name}"
            if isinstance(column.type, String):
                assert migrated.type.length == column.type.length
        assert str(columns[name]["is_deleted"].server_default.arg) == "false"
    assert str(columns["students"]["middle_name"].server_default.arg) == "''"
    members = columns["student_group_members"]
    assert next(iter(members["student_id"].foreign_keys)).ondelete == "RESTRICT"
    assert next(iter(members["group_id"].foreign_keys)).ondelete == "RESTRICT"

    index_calls = {call.args[0]: call for call in op.create_index.call_args_list}
    assert list(index_calls) == [
        "uq_student_groups_lower_name",
        "ix_student_group_members_student_id",
        "uq_student_group_members_group_id_student_id",
    ]
    names = index_calls["uq_student_groups_lower_name"]
    assert str(names.args[2][0]) == "lower(name)" and names.kwargs["unique"] is True
    assert str(names.kwargs["postgresql_where"]) == "is_deleted = false"
    pair = index_calls["uq_student_group_members_group_id_student_id"]
    assert pair.args[2] == ["group_id", "student_id"] and pair.kwargs["unique"] is True
    assert str(pair.kwargs["postgresql_where"]) == "is_deleted = false"

    migration["downgrade"]()
    assert [call.args[0] for call in op.drop_index.call_args_list] == [
        "uq_student_group_members_group_id_student_id",
        "ix_student_group_members_student_id",
        "uq_student_groups_lower_name",
    ]
    assert [call.args[0] for call in op.drop_table.call_args_list] == [
        "student_group_members",
        "student_groups",
        "students",
    ]


def test_single_alembic_head() -> None:
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config()
    config.set_main_option("script_location", str(SOURCE / "migration"))
    assert ScriptDirectory.from_config(config).get_heads() == ["20261222_0006"]


def test_student_entity_validation() -> None:
    student = Student(last_name="  Иванов ", first_name=" Иван ", middle_name="  ", comment="  ок  ")
    fields = (student.last_name, student.first_name, student.middle_name, student.comment)
    assert fields == ("Иванов", "Иван", "", "ок")
    assert isinstance(student, SoftDeleteMixin) and student.is_deleted is False and student.deleted_at is None
    assert Student(last_name="ф" * 100, first_name="и" * 100, middle_name="о" * 100, comment="к" * 1000).comment
    assert Student(last_name="Ф", first_name="И").middle_name == ""
    assert Student(first_name="Мария").last_name == ""
    assert Student(last_name="  ", first_name="Мария").last_name == ""
    for kwargs, detail in (
        ({"last_name": "ф" * 101, "first_name": "И"}, "Фамилия не должна превышать 100"),
        ({"first_name": "  "}, "Имя должно содержать от 1 до 100"),
        ({"last_name": "Ф", "first_name": ""}, "Имя должно содержать от 1 до 100"),
        ({"last_name": "Ф", "first_name": "и" * 101}, "Имя должно содержать от 1 до 100"),
        ({"last_name": "Ф", "first_name": "И", "middle_name": "о" * 101}, "Отчество не должно превышать 100"),
        ({"last_name": "Ф", "first_name": "И", "comment": "к" * 1001}, "Комментарий ученика не должен превышать 1000"),
    ):
        with pytest.raises(ClientError, match=detail) as error:
            Student.model_validate(kwargs)
        assert "ффф" not in str(error.value)
    with pytest.raises(ValidationError):
        Student.model_validate({"last_name": 5, "first_name": "И"})


def test_student_group_entity_validation() -> None:
    group = StudentGroup(name="  Английский A1 ", comment=" вечер ")
    assert (group.name, group.comment, group.is_deleted) == ("Английский A1", "вечер", False)
    assert StudentGroup(name="г" * 100, comment="к" * 1000).name == "г" * 100
    for kwargs, detail in (
        ({"name": " "}, "Наименование группы должно содержать от 1 до 100"),
        ({"name": "г" * 101}, "Наименование группы должно содержать от 1 до 100"),
        ({"name": "Г", "comment": "к" * 1001}, "Комментарий группы не должен превышать 1000"),
    ):
        with pytest.raises(ClientError, match=detail):
            StudentGroup.model_validate(kwargs)
    with pytest.raises(ValidationError):
        StudentGroup.model_validate({"name": "Г", "comment": None})


def test_student_group_member_entity() -> None:
    student, group = Student(last_name="Ф", first_name="И"), StudentGroup(name="Г")
    member = StudentGroupMember(student_id=student.id, group_id=group.id)
    assert member.is_deleted is False
    with pytest.raises(ValidationError):
        StudentGroupMember.model_validate({"student_id": None, "group_id": member.group_id})
