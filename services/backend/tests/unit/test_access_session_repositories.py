from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from sqlalchemy.dialects import postgresql

from core.entities import AccessSession, ProjectAccess
from depends.repositories import get_access_session_repository
from repositories import AccessSessionRepository, ProjectAccessRepository


def _compile_sql(stmt: object) -> str:
    return str(stmt.compile(dialect=postgresql.dialect()))  # type: ignore[attr-defined]


def _make_session() -> AsyncMock:
    session = AsyncMock()
    session.flush = AsyncMock()
    return session


async def test_touch_active_is_atomic_update_returning() -> None:
    session = _make_session()
    hit = MagicMock()
    hit.scalar_one_or_none.return_value = uuid4()
    session.execute.return_value = hit
    now = datetime.now(UTC)

    repo = AccessSessionRepository(session)
    assert isinstance(get_access_session_repository(session), AccessSessionRepository)
    assert repo.entity is AccessSession

    active_since = now - timedelta(minutes=30)
    touched = await repo.touch_active(uuid4(), uuid4(), active_since=active_since, now=now, ip="10.0.0.1")
    assert touched is True
    session.flush.assert_awaited_once()
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("UPDATE access_sessions SET")
    assert "WHERE access_sessions.id = %(id_1)s" in sql
    assert "access_sessions.project_access_id = %(project_access_id_1)s" in sql
    assert "access_sessions.last_seen_at > %(last_seen_at_1)s" in sql
    assert "ping_count=(access_sessions.ping_count + %(ping_count_1)s" in sql
    assert "last_ip=coalesce(%(coalesce_1)s" in sql
    assert ", access_sessions.last_ip)" in sql
    assert "RETURNING access_sessions.id" in sql

    miss = MagicMock()
    miss.scalar_one_or_none.return_value = None
    session.execute.return_value = miss
    assert await repo.touch_active(uuid4(), uuid4(), active_since=now, now=now, ip=None) is False


async def test_list_by_access_ids_in_period_overlap_and_order() -> None:
    session = _make_session()
    now = datetime.now(UTC)
    access_id = uuid4()
    row = {
        "id": uuid4(),
        "project_access_id": access_id,
        "started_at": now - timedelta(minutes=10),
        "last_seen_at": now,
        "first_ip": "10.0.0.1",
        "last_ip": "10.0.0.2",
        "user_agent": "UA",
        "ping_count": 3,
    }
    result = MagicMock()
    result.mappings.return_value.all.return_value = [row]
    session.execute.return_value = result
    repo = AccessSessionRepository(session)

    assert await repo.list_by_access_ids_in_period([], now - timedelta(days=1), now) == []
    session.execute.assert_not_awaited()

    items = await repo.list_by_access_ids_in_period([access_id], now - timedelta(days=1), now)
    assert len(items) == 1 and isinstance(items[0], AccessSession)
    assert items[0].ping_count == 3
    sql = _compile_sql(session.execute.call_args[0][0])
    assert "access_sessions.project_access_id IN" in sql
    assert "access_sessions.started_at < %(started_at_1)s" in sql
    assert "access_sessions.last_seen_at >= %(last_seen_at_1)s" in sql
    assert "ORDER BY access_sessions.started_at, access_sessions.id" in sql


async def test_project_access_list_by_project_name_all_statuses() -> None:
    session = _make_session()
    now = datetime.now(UTC)
    row = {
        "id": uuid4(),
        "project_name": "lesson_1",
        "name": None,
        "token": "tok",
        "expires_at": now - timedelta(days=1),
        "created_at": now - timedelta(days=2),
        "updated_at": None,
    }
    result = MagicMock()
    result.mappings.return_value.all.return_value = [row]
    session.execute.return_value = result

    items = await ProjectAccessRepository(session).list_by_project_name("lesson_1")
    assert len(items) == 1 and isinstance(items[0], ProjectAccess)
    sql = _compile_sql(session.execute.call_args[0][0])
    assert "WHERE project_accesses.project_name = %(project_name_1)s" in sql
    assert "expires_at" not in sql.split("WHERE", 1)[1]
    assert "ORDER BY project_accesses.created_at DESC" in sql
