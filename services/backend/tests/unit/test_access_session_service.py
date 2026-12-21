from datetime import UTC, datetime, timedelta, timezone, tzinfo
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest

from core.entities import AccessSession, ProjectAccess
from core.exceptions import ClientError, UnauthorizedError
from core.schemas import AccessSessionCookieGrant
from core.services import AccessSessionService
from core.services import access_session_service as service_module

FIXED_NOW = datetime(2026, 12, 21, 12, 0, 0, tzinfo=UTC)
TTL_MINUTES = 30
PING_URI = "/demo/_tl/ping"


class _FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz: tzinfo | None = None) -> _FrozenDatetime:
        return cls.fromtimestamp(FIXED_NOW.timestamp(), tz=tz)


@pytest.fixture(autouse=True)
def frozen_now(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service_module, "datetime", _FrozenDatetime)


def _make_service() -> tuple[AccessSessionService, AsyncMock, AsyncMock]:
    sessions = AsyncMock()
    accesses = AsyncMock()
    sessions.touch_active.return_value = False
    sessions.create.side_effect = lambda entity: entity
    service = AccessSessionService(
        session_repository=sessions, access_repository=accesses, session_ttl_minutes=TTL_MINUTES
    )
    return service, sessions, accesses


def _access(
    project_name: str = "demo",
    expires_at: datetime | None = None,
    name: str | None = None,
    created_at: datetime = FIXED_NOW,
) -> ProjectAccess:
    return ProjectAccess(
        project_name=project_name, token="tok", expires_at=expires_at, name=name, created_at=created_at
    )


async def _ping(
    service: AccessSessionService,
    *,
    original_uri: str | None = PING_URI,
    is_teacher: bool = False,
    access_cookie: str | None = "tok",
    session_cookie: str | None = None,
    client_ip: str | None = "10.0.0.1",
    user_agent: str | None = "Mozilla/5.0",
) -> AccessSessionCookieGrant | None:
    return await service.ping(
        original_uri=original_uri,
        is_teacher=is_teacher,
        access_cookie=access_cookie,
        session_cookie=session_cookie,
        client_ip=client_ip,
        user_agent=user_agent,
    )


@pytest.mark.parametrize(
    "bad_uri",
    [
        None,
        "",
        "/",
        "/demo/",
        "/demo/_tl",
        "/demo/_tl/ping/",
        "/demo/_tl/ping/extra",
        "/demo/sub/_tl/ping",
        "/demo/_TL/ping",
        "demo/_tl/ping",
        "https://evil.com/demo/_tl/ping",
        "//evil.com/demo/_tl/ping",
        "//_tl/ping",
        "/_tl/_tl/ping",
        "/%5Ftl/_tl/ping",
        "/.env/_tl/ping",
        "/../_tl/ping",
        "/%2e%2e/_tl/ping",
        "/a%2fb/_tl/ping",
        "/a%5cb/_tl/ping",
        "/a%00b/_tl/ping",
    ],
)
async def test_ping_rejects_bad_uri_even_for_teacher(bad_uri: str | None) -> None:
    service, sessions, accesses = _make_service()
    with pytest.raises(UnauthorizedError, match="Доступ запрещён"):
        await _ping(service, original_uri=bad_uri, is_teacher=True)
    accesses.get_by_token.assert_not_awaited()
    sessions.create.assert_not_awaited()


async def test_ping_teacher_is_not_recorded() -> None:
    service, sessions, accesses = _make_service()
    cyrillic_uri = "/%D1%83%D1%80%D0%BE%D0%BA/_tl/ping"
    assert await _ping(service, is_teacher=True, access_cookie=None, original_uri=cyrillic_uri) is None
    accesses.get_by_token.assert_not_awaited()
    sessions.touch_active.assert_not_awaited()
    sessions.create.assert_not_awaited()


@pytest.mark.parametrize(
    "access",
    [
        None,
        _access(project_name="other"),
        _access(expires_at=FIXED_NOW),
        _access(expires_at=FIXED_NOW - timedelta(minutes=1)),
    ],
)
async def test_ping_rejects_unknown_foreign_or_expired_access(access: ProjectAccess | None) -> None:
    service, sessions, accesses = _make_service()
    accesses.get_by_token.return_value = access
    with pytest.raises(UnauthorizedError):
        await _ping(service, session_cookie=str(uuid4()))
    sessions.touch_active.assert_not_awaited()
    sessions.create.assert_not_awaited()


@pytest.mark.parametrize("cookie", [None, ""])
async def test_ping_without_access_cookie(cookie: str | None) -> None:
    service, sessions, accesses = _make_service()
    with pytest.raises(UnauthorizedError):
        await _ping(service, access_cookie=cookie)
    accesses.get_by_token.assert_not_awaited()
    sessions.create.assert_not_awaited()


async def test_ping_extends_active_session() -> None:
    service, sessions, accesses = _make_service()
    access = _access(expires_at=FIXED_NOW + timedelta(hours=1))
    accesses.get_by_token.return_value = access
    sessions.touch_active.return_value = True
    session_id = uuid4()

    assert await _ping(service, session_cookie=str(session_id), client_ip=" 10.0.0.2 ") is None
    sessions.touch_active.assert_awaited_once_with(
        session_id,
        access.id,
        active_since=FIXED_NOW - timedelta(minutes=TTL_MINUTES),
        now=FIXED_NOW,
        ip="10.0.0.2",
    )
    sessions.create.assert_not_awaited()


@pytest.mark.parametrize(
    ("session_cookie", "touch_called"),
    [(None, False), ("not-a-uuid", False), (str(uuid4()), True)],
)
async def test_ping_creates_new_session(session_cookie: str | None, touch_called: bool) -> None:
    service, sessions, accesses = _make_service()
    access = _access(project_name="demo project")
    accesses.get_by_token.return_value = access

    grant = await _ping(service, original_uri="/demo%20project/_tl/ping", session_cookie=session_cookie)
    assert sessions.touch_active.await_count == (1 if touch_called else 0)
    created: AccessSession = sessions.create.await_args.args[0]
    assert grant == AccessSessionCookieGrant(session_id=created.id, project_name="demo project")
    assert created.project_access_id == access.id
    assert created.started_at == created.last_seen_at == FIXED_NOW
    assert created.first_ip == created.last_ip == "10.0.0.1"
    assert created.user_agent == "Mozilla/5.0"
    assert created.ping_count == 1
    if session_cookie is not None and touch_called:
        assert created.id != UUID(session_cookie)


@pytest.mark.parametrize(
    ("client_ip", "expected"),
    [
        (None, None),
        ("", None),
        ("bad", None),
        ("10.0.0.256", None),
        ("::FFFF:A00:1", "::ffff:10.0.0.1"),
        (" 192.168.1.5 ", "192.168.1.5"),
    ],
)
async def test_ping_normalizes_ip(client_ip: str | None, expected: str | None) -> None:
    service, sessions, accesses = _make_service()
    accesses.get_by_token.return_value = _access()
    await _ping(service, client_ip=client_ip)
    created: AccessSession = sessions.create.await_args.args[0]
    assert created.first_ip == expected
    assert created.last_ip == expected


@pytest.mark.parametrize(("user_agent", "expected"), [(None, None), ("", None), ("x" * 600, "x" * 512)])
async def test_ping_user_agent_trimmed(user_agent: str | None, expected: str | None) -> None:
    service, sessions, accesses = _make_service()
    accesses.get_by_token.return_value = _access()
    await _ping(service, user_agent=user_agent)
    assert sessions.create.await_args.args[0].user_agent == expected


PERIOD_FROM = datetime(2026, 12, 15, tzinfo=UTC)
PERIOD_TO = datetime(2026, 12, 22, tzinfo=UTC)


@pytest.mark.parametrize(
    ("date_from", "date_to", "detail"),
    [
        (datetime(2026, 12, 15), PERIOD_TO, "Укажите даты периода с часовым поясом"),
        (PERIOD_FROM, datetime(2026, 12, 22), "Укажите даты периода с часовым поясом"),
        (PERIOD_TO, PERIOD_FROM, "Начало периода должно быть раньше конца"),
        (PERIOD_FROM, PERIOD_FROM, "Начало периода должно быть раньше конца"),
        (PERIOD_FROM, PERIOD_FROM + timedelta(days=400), "Период не должен превышать 366 дней"),
    ],
)
async def test_list_rejects_bad_period(date_from: datetime, date_to: datetime, detail: str) -> None:
    service, sessions, accesses = _make_service()
    with pytest.raises(ClientError, match=detail):
        await service.list_project_sessions("demo", date_from, date_to)
    accesses.list_by_project_name.assert_not_awaited()


async def test_list_accepts_exactly_366_days() -> None:
    service, _, accesses = _make_service()
    accesses.list_by_project_name.return_value = []
    assert await service.list_project_sessions("demo", PERIOD_FROM, PERIOD_FROM + timedelta(days=366)) == []


@pytest.mark.parametrize("bad_name", ["", ".", "..", "a/b", "a\\b", "a\0b"])
async def test_list_rejects_bad_project_name(bad_name: str) -> None:
    service, _, accesses = _make_service()
    with pytest.raises(ClientError, match="Недопустимое имя проекта"):
        await service.list_project_sessions(bad_name, PERIOD_FROM, PERIOD_TO)
    accesses.list_by_project_name.assert_not_awaited()


async def test_list_without_accesses_skips_sessions_query() -> None:
    service, sessions, accesses = _make_service()
    accesses.list_by_project_name.return_value = []
    assert await service.list_project_sessions("demo", PERIOD_FROM, PERIOD_TO) == []
    sessions.list_by_access_ids_in_period.assert_not_awaited()


async def test_list_groups_sessions_by_access_in_access_order() -> None:
    service, sessions, accesses = _make_service()
    msk = timezone(timedelta(hours=3))
    active = _access(name="Группа А", created_at=datetime(2026, 12, 20, 12, 0, tzinfo=msk))
    revoked = _access(name=None, created_at=datetime(2026, 12, 10, tzinfo=UTC), expires_at=FIXED_NOW)
    unused = _access(name="Без сессий", created_at=datetime(2026, 12, 5, tzinfo=UTC))
    accesses.list_by_project_name.return_value = [active, revoked, unused]

    def make(access: ProjectAccess, start: datetime, minutes: float, pings: int) -> AccessSession:
        return AccessSession(
            project_access_id=access.id,
            started_at=start,
            last_seen_at=start + timedelta(minutes=minutes),
            first_ip="10.0.0.1",
            last_ip="10.0.0.2",
            user_agent="UA",
            ping_count=pings,
        )

    first = make(revoked, datetime(2026, 12, 14, 23, 50, tzinfo=UTC), 20, 21)
    second = make(active, datetime(2026, 12, 20, 15, 0, tzinfo=msk), 65, 66)
    third = make(active, datetime(2026, 12, 21, 10, 0, tzinfo=UTC), 0, 1)
    sessions.list_by_access_ids_in_period.return_value = [first, second, third]

    result = await service.list_project_sessions("demo", PERIOD_FROM.astimezone(msk), PERIOD_TO)
    sessions.list_by_access_ids_in_period.assert_awaited_once_with(
        [active.id, revoked.id, unused.id], PERIOD_FROM, PERIOD_TO
    )
    assert [row.access_id for row in result] == [active.id, revoked.id]
    assert result[0].access_name == "Группа А"
    assert result[0].access_created_at == datetime(2026, 12, 20, 9, 0, tzinfo=UTC)
    assert result[0].access_created_at.tzinfo is UTC
    assert result[1].access_name is None
    assert [item.id for item in result[0].sessions] == [second.id, third.id]
    assert result[0].sessions[0].started_at == datetime(2026, 12, 20, 12, 0, tzinfo=UTC)
    assert result[0].sessions[0].started_at.tzinfo is UTC
    assert result[0].sessions[0].last_seen_at.tzinfo is UTC
    assert result[0].sessions[0].duration_seconds == 3900
    assert result[0].sessions[1].duration_seconds == 0
    assert result[1].sessions[0].duration_seconds == 1200
    assert result[1].sessions[0].ping_count == 21
    assert result[1].sessions[0].first_ip == "10.0.0.1"
    assert result[1].sessions[0].last_ip == "10.0.0.2"
