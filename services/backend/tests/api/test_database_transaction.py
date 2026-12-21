import inspect
import json
from collections.abc import Callable
from pathlib import Path
from typing import Annotated, get_args, get_origin, get_type_hints

import pytest
from fastapi.params import Depends
from fastapi.testclient import TestClient
from pydantic import SecretStr
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from depends import repositories
from main import app
from settings import auth_settings, projects_settings, settings
from utils import database
from utils.database import get_session
from utils.security import hash_password

TEST_PASSWORD = "teacher-password-123"
TEST_SECRET = "database-transaction-test-secret-32b!"
TEST_HASH = hash_password(TEST_PASSWORD, rounds=1_000)
PROJECT = "demo project"
RESPONSE_START = "http.response.start"
REPOSITORY_FACTORIES: list[Callable[..., object]] = [
    repositories.get_access_session_repository,
    repositories.get_project_access_repository,
    repositories.get_teacher_entry_ticket_repository,
]


class FakeSession:
    def __init__(self, journal: list[str], *, fail_commit: bool) -> None:
        self._journal = journal
        self._fail_commit = fail_commit

    async def commit(self) -> None:
        self._journal.append("commit")
        if self._fail_commit:
            raise RuntimeError("commit failed")

    async def rollback(self) -> None:
        self._journal.append("rollback")


class FakeSessionFactory:
    def __init__(self, session: FakeSession) -> None:
        self._session = session
        self.created = 0

    def __call__(self) -> FakeSessionFactory:
        self.created += 1
        return self

    async def __aenter__(self) -> FakeSession:
        return self._session

    async def __aexit__(self, *args: object) -> None:
        return None


def _recording_app(journal: list[str]) -> ASGIApp:
    # Порядок фиксации и начала ответа виден только на уровне ASGI send, поэтому событие пишется в тот же журнал.
    async def asgi(scope: Scope, receive: Receive, send: Send) -> None:
        async def recording_send(message: Message) -> None:
            if message["type"] == RESPONSE_START:
                journal.append(RESPONSE_START)
            await send(message)

        await app(scope, receive, recording_send)

    return asgi


def _setup(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    *,
    auth_enabled: bool,
    fail_commit: bool = False,
) -> tuple[TestClient, list[str], FakeSessionFactory]:
    folder = tmp_path / PROJECT
    folder.mkdir()
    (folder / "meta.json").write_text(json.dumps({"name": "Demo"}), encoding="utf-8")
    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "cookie_secure", False)
    if auth_enabled:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(TEST_HASH))
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    else:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))
    journal: list[str] = []
    factory = FakeSessionFactory(FakeSession(journal, fail_commit=fail_commit))
    monkeypatch.setattr(database, "SessionFactory", factory)
    # ServerErrorMiddleware после ответа 500 повторно поднимает исключение — иначе TestClient не вернёт ответ.
    client = TestClient(_recording_app(journal), raise_server_exceptions=False)
    return client, journal, factory


def test_verify_commits_before_response_start(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, journal, factory = _setup(monkeypatch, tmp_path, auth_enabled=False)

    response = client.get("/project-accesses/verify", headers={"X-Original-URI": "/demo%20project/"})

    assert response.status_code == 200
    assert journal == ["commit", RESPONSE_START]
    assert factory.created == 1


def test_ping_uses_one_session_and_commits_before_response_start(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    client, journal, factory = _setup(monkeypatch, tmp_path, auth_enabled=False)

    response = client.post("/access-sessions/ping", headers={"X-Original-URI": "/demo%20project/_tl/ping"})

    assert response.status_code == 200
    assert journal == ["commit", RESPONSE_START]
    assert factory.created == 1


def test_route_error_rolls_back_before_response_start(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, journal, factory = _setup(monkeypatch, tmp_path, auth_enabled=True)

    response = client.get("/project-accesses/verify", headers={"X-Original-URI": "/demo%20project/"})

    assert response.status_code == 401
    assert journal == ["rollback", RESPONSE_START]
    assert factory.created == 1


def test_commit_failure_returns_500(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, journal, _ = _setup(monkeypatch, tmp_path, auth_enabled=False, fail_commit=True)

    response = client.get("/project-accesses/verify", headers={"X-Original-URI": "/demo%20project/"})

    assert response.status_code == 500
    assert response.json() == {"detail": "На сервере произошла ошибка"}
    assert journal == ["commit", "rollback", RESPONSE_START]


@pytest.mark.parametrize("factory", REPOSITORY_FACTORIES, ids=lambda factory: factory.__name__)
def test_repository_factories_use_function_scoped_session(factory: Callable[..., object]) -> None:
    hints = get_type_hints(factory, include_extras=True)
    session_parameters = [
        name
        for name in inspect.signature(factory).parameters
        if get_origin(hints[name]) is Annotated
        and any(isinstance(meta, Depends) and meta.dependency is get_session for meta in get_args(hints[name])[1:])
    ]
    assert session_parameters == ["session"]

    marker = next(meta for meta in get_args(hints["session"])[1:] if isinstance(meta, Depends))
    # Scope входит в ключ кэша зависимостей: при разных scope один маршрут получил бы две сессии.
    assert marker.scope == "function"
