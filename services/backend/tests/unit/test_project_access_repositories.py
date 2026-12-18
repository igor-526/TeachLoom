from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from sqlalchemy.dialects import postgresql

from core.entities import ProjectAccess, TeacherEntryTicket
from depends.repositories import get_project_access_repository, get_teacher_entry_ticket_repository
from repositories import ProjectAccessRepository, TeacherEntryTicketRepository


def _compile_sql(stmt: object) -> str:
    return str(stmt.compile(dialect=postgresql.dialect()))  # type: ignore[attr-defined]


def _make_session() -> AsyncMock:
    session = AsyncMock()
    session.flush = AsyncMock()
    return session


async def test_project_access_repository_list_active_and_get_by_token() -> None:
    session = _make_session()
    now = datetime.now(UTC)
    row_id = uuid4()
    row = {
        "id": row_id,
        "project_name": "lesson_1",
        "name": "Группа А",
        "token": "tok_abc",
        "expires_at": now + timedelta(hours=2),
        "created_at": now,
        "updated_at": None,
    }
    list_result = MagicMock()
    list_result.mappings.return_value.all.return_value = [row]
    session.execute.return_value = list_result

    repo = ProjectAccessRepository(session)
    assert isinstance(get_project_access_repository(session), ProjectAccessRepository)

    items = await repo.list_active_by_project_name("lesson_1", now)
    assert len(items) == 1
    assert isinstance(items[0], ProjectAccess)
    assert items[0].id == row_id
    stmt = session.execute.call_args[0][0]
    sql = _compile_sql(stmt)
    assert "expires_at IS NULL" in sql
    assert "expires_at >" in sql
    assert "ORDER BY project_accesses.created_at DESC" in sql

    hit_result = MagicMock()
    hit_result.mappings.return_value.first.return_value = row
    session.execute.return_value = hit_result
    found = await repo.get_by_token("tok_abc")
    assert found is not None and found.token == "tok_abc"

    miss_result = MagicMock()
    miss_result.mappings.return_value.first.return_value = None
    session.execute.return_value = miss_result
    assert await repo.get_by_token("missing") is None


async def test_teacher_entry_ticket_repository_consume_and_delete_expired() -> None:
    session = _make_session()
    now = datetime.now(UTC)
    ticket_hash = "a" * 64

    hit = MagicMock()
    hit.scalar_one_or_none.return_value = "lesson_1"
    session.execute.return_value = hit

    repo = TeacherEntryTicketRepository(session)
    assert isinstance(get_teacher_entry_ticket_repository(session), TeacherEntryTicketRepository)
    assert repo.entity is TeacherEntryTicket

    project_name = await repo.consume_by_hash(ticket_hash, now)
    assert project_name == "lesson_1"
    session.flush.assert_awaited_once()
    sql = _compile_sql(session.execute.call_args[0][0])
    assert "UPDATE teacher_entry_tickets" in sql
    assert "used_at IS NULL" in sql
    assert "expires_at >" in sql
    assert "RETURNING teacher_entry_tickets.project_name" in sql

    miss = MagicMock()
    miss.scalar_one_or_none.return_value = None
    session.execute.return_value = miss
    assert await repo.consume_by_hash(ticket_hash, now) is None

    await repo.delete_expired(now)
    del_sql = _compile_sql(session.execute.call_args[0][0])
    assert "DELETE FROM teacher_entry_tickets" in del_sql
    assert "expires_at <=" in del_sql
