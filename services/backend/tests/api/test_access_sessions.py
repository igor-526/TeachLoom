import json
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from pydantic import SecretStr

from core.entities import AccessSession, ProjectAccess
from depends.repositories import get_access_session_repository, get_project_access_repository
from main import app
from settings import auth_settings, project_access_settings, projects_settings, settings
from utils.security import JwtSecurity, hash_password

TEST_PASSWORD = "teacher-password-123"
TEST_SECRET = "access-sessions-api-test-secret-32b!"
TEST_HASH = hash_password(TEST_PASSWORD, rounds=1_000)
PROJECT = "demo project"
PING_URI = "/demo%20project/_tl/ping"


class InMemoryProjectAccessRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, ProjectAccess] = {}

    async def get_by_token(self, token: str) -> ProjectAccess | None:
        return next((item for item in self.items.values() if item.token == token), None)

    async def list_by_project_name(self, project_name: str) -> list[ProjectAccess]:
        found = [item for item in self.items.values() if item.project_name == project_name]
        return sorted(found, key=lambda item: item.created_at, reverse=True)


class InMemoryAccessSessionRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, AccessSession] = {}

    async def create(self, entity: AccessSession) -> AccessSession:
        self.items[entity.id] = entity
        return entity

    async def touch_active(
        self,
        session_id: UUID,
        project_access_id: UUID,
        *,
        active_since: datetime,
        now: datetime,
        ip: str | None,
    ) -> bool:
        item = self.items.get(session_id)
        if item is None or item.project_access_id != project_access_id or item.last_seen_at <= active_since:
            return False
        item.last_seen_at = now
        item.last_ip = ip or item.last_ip
        item.ping_count += 1
        return True

    async def list_by_access_ids_in_period(
        self, access_ids: Sequence[UUID], date_from: datetime, date_to: datetime
    ) -> list[AccessSession]:
        found = [
            item
            for item in self.items.values()
            if item.project_access_id in access_ids and item.started_at < date_to and item.last_seen_at >= date_from
        ]
        return sorted(found, key=lambda item: (item.started_at, item.id))


def _setup(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    *,
    auth_enabled: bool = True,
) -> tuple[InMemoryProjectAccessRepository, InMemoryAccessSessionRepository]:
    folder = tmp_path / PROJECT
    folder.mkdir()
    (folder / "meta.json").write_text(json.dumps({"name": "Demo"}), encoding="utf-8")
    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "cookie_secure", False)
    monkeypatch.setattr(project_access_settings, "access_session_ttl_minutes", 30)
    if auth_enabled:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(TEST_HASH))
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    else:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))
    accesses = InMemoryProjectAccessRepository()
    sessions = InMemoryAccessSessionRepository()
    app.dependency_overrides[get_project_access_repository] = lambda: accesses
    app.dependency_overrides[get_access_session_repository] = lambda: sessions
    return accesses, sessions


def _add_access(
    repo: InMemoryProjectAccessRepository,
    token: str,
    *,
    name: str | None = "Группа А",
    expires_at: datetime | None = None,
    created_at: datetime | None = None,
) -> ProjectAccess:
    access = ProjectAccess(
        project_name=PROJECT,
        name=name,
        token=token,
        expires_at=expires_at,
        created_at=created_at or datetime.now(UTC),
    )
    repo.items[access.id] = access
    return access


def _ping(cookie: str = "", **headers: str) -> Response:
    request_headers = {"X-Original-URI": PING_URI, "X-Real-IP": "10.0.0.1", "User-Agent": "Mozilla/5.0 test"}
    request_headers.update(headers)
    if cookie:
        request_headers["Cookie"] = cookie
    return TestClient(app).post("/access-sessions/ping", headers=request_headers)


def test_ping_creates_and_extends_session(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    accesses, sessions = _setup(monkeypatch, tmp_path)
    _add_access(accesses, "tok-active")

    first = _ping("tl_project_access=tok-active")
    assert first.status_code == 200
    assert first.json() == {"status": "ok"}
    assert first.headers.get("cache-control") == "no-store"
    set_cookie = first.headers["set-cookie"]
    session_id = UUID(set_cookie.split(";", 1)[0].removeprefix("tl_session="))
    assert "Path=/demo%20project/" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie
    assert "Max-Age" not in set_cookie
    assert "Domain=" not in set_cookie
    created = sessions.items[session_id]
    assert created.first_ip == created.last_ip == "10.0.0.1"
    assert created.user_agent == "Mozilla/5.0 test"
    assert created.ping_count == 1

    second = _ping(f"tl_project_access=tok-active; tl_session={session_id}", **{"X-Real-IP": "10.0.0.2"})
    assert second.status_code == 200
    assert "set-cookie" not in second.headers
    assert second.headers.get("cache-control") == "no-store"
    assert len(sessions.items) == 1
    assert sessions.items[session_id].ping_count == 2
    assert sessions.items[session_id].first_ip == "10.0.0.1"
    assert sessions.items[session_id].last_ip == "10.0.0.2"

    # Сессия старше TTL продолжается новой записью и новой cookie.
    sessions.items[session_id].last_seen_at = datetime.now(UTC) - timedelta(minutes=31)
    third = _ping(f"tl_project_access=tok-active; tl_session={session_id}")
    assert "tl_session=" in third.headers["set-cookie"]
    assert len(sessions.items) == 2


def test_ping_rejections_and_teacher(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    accesses, sessions = _setup(monkeypatch, tmp_path)
    _add_access(accesses, "tok-revoked", expires_at=datetime.now(UTC) - timedelta(seconds=1))

    for cookie in ("", "tl_project_access=unknown", "tl_project_access=tok-revoked"):
        denied = _ping(cookie)
        assert denied.status_code == 401
        assert denied.json() == {"detail": "Доступ запрещён"}
        assert denied.headers.get("cache-control") == "no-store"
        assert "set-cookie" not in denied.headers
    assert _ping("tl_project_access=unknown", **{"X-Original-URI": "/_tl/_tl/ping"}).status_code == 401

    teacher_jwt = JwtSecurity(TEST_SECRET).create_presentations_token("teacher")
    teacher = _ping(f"tl_teacher_session={teacher_jwt}")
    assert teacher.status_code == 200
    assert "set-cookie" not in teacher.headers
    assert sessions.items == {}


def test_ping_not_recorded_when_auth_disabled(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _, sessions = _setup(monkeypatch, tmp_path, auth_enabled=False)
    response = _ping()
    assert response.status_code == 200
    assert "set-cookie" not in response.headers
    assert sessions.items == {}


def test_list_project_sessions(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    accesses, sessions = _setup(monkeypatch, tmp_path)
    active = _add_access(accesses, "tok-a", name="Активная", created_at=datetime(2026, 12, 20, tzinfo=UTC))
    revoked = _add_access(
        accesses,
        "tok-r",
        name=None,
        created_at=datetime(2026, 12, 10, tzinfo=UTC),
        expires_at=datetime(2026, 12, 18, tzinfo=UTC),
    )
    _add_access(accesses, "tok-unused", name="Без сессий", created_at=datetime(2026, 12, 1, tzinfo=UTC))
    for access, start, minutes in (
        (active, datetime(2026, 12, 20, 10, 0, tzinfo=UTC), 65),
        (active, datetime(2026, 12, 21, 9, 0, tzinfo=UTC), 0),
        (revoked, datetime(2026, 12, 14, 23, 30, tzinfo=UTC), 40),
        (revoked, datetime(2026, 12, 1, 10, 0, tzinfo=UTC), 10),
    ):
        session = AccessSession(
            project_access_id=access.id,
            started_at=start,
            last_seen_at=start + timedelta(minutes=minutes),
            first_ip="10.0.0.1",
            last_ip="10.0.0.1",
            user_agent="UA",
            ping_count=minutes + 1,
        )
        sessions.items[session.id] = session

    client = TestClient(app)
    assert client.post("/auth/login", json={"password": TEST_PASSWORD}).status_code == 200
    response = client.get(
        "/projects/demo%20project/access-sessions",
        params={"from": "2026-12-15T00:00:00+03:00", "to": "2026-12-22T00:00:00Z"},
    )
    assert response.status_code == 200
    assert response.headers.get("cache-control") == "no-store"
    body = response.json()
    assert [row["access_id"] for row in body] == [str(active.id), str(revoked.id)]
    assert body[0]["access_name"] == "Активная"
    assert body[0]["access_created_at"] == "2026-12-20T00:00:00Z"
    assert body[1]["access_name"] is None
    assert [item["duration_seconds"] for item in body[0]["sessions"]] == [3900, 0]
    first = body[0]["sessions"][0]
    assert set(first) == {
        "id",
        "started_at",
        "last_seen_at",
        "duration_seconds",
        "first_ip",
        "last_ip",
        "user_agent",
        "ping_count",
    }
    assert first["started_at"] == "2026-12-20T10:00:00Z"
    assert first["last_seen_at"] == "2026-12-20T11:05:00Z"
    # Сессия, начавшаяся до from, попадает в период по последнему пингу.
    assert body[1]["sessions"][0]["started_at"] == "2026-12-14T23:30:00Z"
    assert len(body[1]["sessions"]) == 1

    empty = client.get(
        "/projects/unknown/access-sessions", params={"from": "2026-12-15T00:00:00Z", "to": "2026-12-22T00:00:00Z"}
    )
    assert empty.status_code == 200
    assert empty.json() == []


@pytest.mark.parametrize(
    "params",
    [
        {"from": "2026-12-15T00:00:00", "to": "2026-12-22T00:00:00Z"},
        {"from": "2026-12-22T00:00:00Z", "to": "2026-12-15T00:00:00Z"},
        {"from": "2026-01-01T00:00:00Z", "to": "2027-02-05T00:00:00Z"},
        {"from": "not-a-date", "to": "2026-12-22T00:00:00Z"},
        {"to": "2026-12-22T00:00:00Z"},
        {},
    ],
)
def test_list_project_sessions_bad_period(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, params: dict[str, str]
) -> None:
    _setup(monkeypatch, tmp_path)
    client = TestClient(app)
    assert client.post("/auth/login", json={"password": TEST_PASSWORD}).status_code == 200
    response = client.get("/projects/demo%20project/access-sessions", params=params)
    assert response.status_code == 400
    assert isinstance(response.json()["detail"], str)


def test_list_project_sessions_requires_auth(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _setup(monkeypatch, tmp_path)
    response = TestClient(app).get(
        "/projects/demo%20project/access-sessions",
        params={"from": "2026-12-15T00:00:00Z", "to": "2026-12-22T00:00:00Z"},
    )
    assert response.status_code == 401
    assert isinstance(response.json()["detail"], str)


def test_openapi_access_sessions_contract(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    _setup(monkeypatch, tmp_path)
    schema = TestClient(app).get("/openapi.json").json()
    components = schema["components"]["schemas"]
    assert "AccessSessionCookieGrant" not in components
    assert "ProjectAccessVerification" not in components
    assert "ProjectAccessSessionsResponse" in components
    for route, method in (
        ("/access-sessions/ping", "post"),
        ("/projects/{project_name}/access-sessions", "get"),
    ):
        responses = schema["paths"][route][method]["responses"]
        assert set(responses) == {"200", "400", "401", "404", "500"}
    parameters = {
        item["name"]: item for item in schema["paths"]["/projects/{project_name}/access-sessions"]["get"]["parameters"]
    }
    assert parameters["from"]["required"] is True
    assert parameters["to"]["required"] is True
    assert "date_from" not in parameters
