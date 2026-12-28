from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID, uuid4

import pytest
from sqlalchemy.dialects import postgresql

from core.entities import Student, StudentGroup, StudentGroupMember
from depends.repositories import (
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
)
from repositories import StudentGroupMemberRepository, StudentGroupRepository, StudentRepository
from repositories.folder_repository import TREE_LOCK_KEY
from repositories.student_group_member_repository import STUDENTS_LOCK_KEY

ACTIVE_LINK = (
    "WHERE student_group_members.is_deleted = false AND students.is_deleted = false "
    "AND student_groups.is_deleted = false"
)


def _sql(call: object) -> str:
    stmt = call.args[0]  # type: ignore[attr-defined]
    return str(stmt.compile(dialect=postgresql.dialect()))


def _make_session(rows: list[dict[str, object]] | None = None, scalars: list[object] | None = None) -> AsyncMock:
    session = AsyncMock()
    session.flush = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows or []
    result.mappings.return_value.first.return_value = rows[0] if rows else None
    result.scalars.return_value.all.return_value = scalars or []
    session.execute.return_value = result
    return session


def _service(**values: object) -> dict[str, object]:
    now = datetime.now(UTC)
    return {"id": uuid4(), "is_deleted": False, "deleted_at": None, "created_at": now, "updated_at": None, **values}


STUDENT_ROW = {"last_name": "Иванов", "first_name": "Иван", "middle_name": "", "comment": ""}
GROUP_ROW = {"name": "Английский", "comment": ""}


@pytest.mark.parametrize(
    ("factory", "repository_type", "entity", "table", "row"),
    [
        (get_student_repository, StudentRepository, Student, "students", STUDENT_ROW),
        (get_student_group_repository, StudentGroupRepository, StudentGroup, "student_groups", GROUP_ROW),
    ],
)
async def test_active_reads(
    factory: Any, repository_type: Any, entity: type, table: str, row: dict[str, object]
) -> None:
    stored = _service(**row)
    session = _make_session([stored])
    repo = factory(session)
    assert isinstance(repo, repository_type) and repo.entity is entity

    items = await repo.list_active()
    assert [item.id for item in items] == [stored["id"]] and isinstance(items[0], entity)
    assert _sql(session.execute.call_args).endswith(f"WHERE {table}.is_deleted = false")

    found = await repo.get_active(stored["id"])
    assert found is not None and found.id == stored["id"]
    assert f"WHERE {table}.id = %(id_1)s::UUID AND {table}.is_deleted = false" in _sql(session.execute.call_args)

    by_ids = await repo.get_active_by_ids([stored["id"]])
    assert list(by_ids) == [stored["id"]]
    assert f"WHERE {table}.id IN (__[POSTCOMPILE_id_1]) AND {table}.is_deleted = false" in _sql(
        session.execute.call_args
    )

    session.execute.reset_mock()
    assert await repo.get_active_by_ids([]) == {}
    session.execute.assert_not_awaited()
    session.execute.return_value.mappings.return_value.first.return_value = None
    assert await repo.get_active(uuid4()) is None


async def test_member_lock_and_reads() -> None:
    student_id, group_id = uuid4(), uuid4()
    session = _make_session([_service(student_id=student_id, group_id=group_id)], scalars=[group_id])
    repo = get_student_group_member_repository(session)
    assert isinstance(repo, StudentGroupMemberRepository) and repo.entity is StudentGroupMember

    await repo.lock()
    sql = str(
        session.execute.call_args[0][0].compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    )
    assert sql == f"SELECT pg_advisory_xact_lock({STUDENTS_LOCK_KEY}) AS pg_advisory_xact_lock_1"
    assert STUDENTS_LOCK_KEY != TREE_LOCK_KEY

    links = await repo.list_active()
    assert [(item.student_id, item.group_id) for item in links] == [(student_id, group_id)]
    sql = _sql(session.execute.call_args)
    assert "JOIN students ON students.id = student_group_members.student_id" in sql
    assert "JOIN student_groups ON student_groups.id = student_group_members.group_id" in sql
    assert sql.endswith(ACTIVE_LINK)

    assert await repo.list_group_ids(student_id) == [group_id]
    sql = _sql(session.execute.call_args)
    assert sql.startswith("SELECT student_group_members.group_id")
    assert sql.endswith(f"{ACTIVE_LINK} AND student_group_members.student_id = %(student_id_1)s::UUID")

    await repo.list_student_ids(group_id)
    sql = _sql(session.execute.call_args)
    assert sql.startswith("SELECT student_group_members.student_id")
    assert sql.endswith(f"{ACTIVE_LINK} AND student_group_members.group_id = %(group_id_1)s::UUID")


def _updates(session: AsyncMock) -> list[tuple[str, dict[str, Any]]]:
    result = []
    for call in session.execute.call_args_list:
        compiled = call.args[0].compile(dialect=postgresql.dialect())
        if str(compiled).startswith("UPDATE"):
            result.append((str(compiled), compiled.params))
    return result


def _inserted(session: AsyncMock) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for call in session.execute.call_args_list:
        if str(call.args[0].compile(dialect=postgresql.dialect())).startswith("INSERT") and len(call.args) > 1:
            rows.extend(call.args[1])
    return rows


async def test_member_replace_for_student() -> None:
    student_id, kept, removed, added = uuid4(), uuid4(), uuid4(), uuid4()
    session = _make_session(scalars=[kept, removed])
    await StudentGroupMemberRepository(session).replace_for_student(student_id, [kept, added])

    current_sql = _sql(session.execute.call_args_list[0])
    assert current_sql == (
        "SELECT student_group_members.group_id \nFROM student_group_members \n"
        "WHERE student_group_members.student_id = %(student_id_1)s::UUID AND student_group_members.is_deleted = false"
    )
    [(sql, params)] = _updates(session)
    assert sql.startswith("UPDATE student_group_members SET is_deleted=%(is_deleted)s, deleted_at=")
    assert "created_at" not in sql
    assert sql.endswith(
        "WHERE student_group_members.student_id = %(student_id_1)s::UUID "
        "AND student_group_members.group_id IN (__[POSTCOMPILE_group_id_1]) "
        "AND student_group_members.is_deleted = false"
    )
    assert params["student_id_1"] == student_id and list(params["group_id_1"]) == [removed]
    assert params["is_deleted"] is True
    inserted = _inserted(session)
    assert [(row["student_id"], row["group_id"], row["is_deleted"]) for row in inserted] == [
        (student_id, added, False)
    ]


async def test_member_replace_for_group_without_changes() -> None:
    group_id, student_id = uuid4(), uuid4()
    session = _make_session(scalars=[student_id])
    await StudentGroupMemberRepository(session).replace_for_group(group_id, [student_id])
    assert _updates(session) == [] and _inserted(session) == []
    assert "WHERE student_group_members.group_id = %(group_id_1)s::UUID" in _sql(session.execute.call_args_list[0])


async def test_member_replace_for_group_clears_and_adds() -> None:
    group_id, old, new = uuid4(), uuid4(), uuid4()
    session = _make_session(scalars=[old])
    await StudentGroupMemberRepository(session).replace_for_group(group_id, [new])
    [(sql, params)] = _updates(session)
    assert "student_group_members.student_id IN (__[POSTCOMPILE_student_id_1])" in sql
    assert params["group_id_1"] == group_id and list(params["student_id_1"]) == [old]
    assert [(row["student_id"], row["group_id"]) for row in _inserted(session)] == [(new, group_id)]


@pytest.mark.parametrize("owner", ["student_id", "group_id"])
async def test_member_soft_delete_for_owner(owner: str) -> None:
    owner_id: UUID = uuid4()
    session = _make_session()
    repo = StudentGroupMemberRepository(session)
    if owner == "student_id":
        await repo.soft_delete_for_student(owner_id)
    else:
        await repo.soft_delete_for_group(owner_id)
    [(sql, params)] = _updates(session)
    assert sql.endswith(
        f"WHERE student_group_members.{owner} = %({owner}_1)s::UUID AND student_group_members.is_deleted = false"
    )
    assert params[f"{owner}_1"] == owner_id and params["is_deleted"] is True and params["deleted_at"] is not None
    session.flush.assert_awaited()


async def test_member_soft_delete_pair() -> None:
    group_id, student_id = uuid4(), uuid4()
    session = _make_session()
    await StudentGroupMemberRepository(session).soft_delete_pair(group_id, student_id)
    [(sql, params)] = _updates(session)
    assert sql.endswith(
        "WHERE student_group_members.group_id = %(group_id_1)s::UUID "
        "AND student_group_members.student_id = %(student_id_1)s::UUID AND student_group_members.is_deleted = false"
    )
    assert params["group_id_1"] == group_id and params["student_id_1"] == student_id
    assert params["is_deleted"] is True and params["deleted_at"] is not None
