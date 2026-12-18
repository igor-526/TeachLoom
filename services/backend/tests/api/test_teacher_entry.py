import json
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.entities import TeacherEntryTicket
from depends.repositories import get_teacher_entry_ticket_repository
from main import app
from settings import auth_settings, project_access_settings, projects_settings, settings
from utils.security import hash_password

TEST_PASSWORD = "teacher-password-456"
TEST_SECRET = "teacher-entry-api-test-secret-32b"
TEST_HASH = hash_password(TEST_PASSWORD, rounds=1_000)
BASE_URL = "https://slides.example.com"


class InMemoryTicketRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, TeacherEntryTicket] = {}

    async def create(self, entity: TeacherEntryTicket) -> TeacherEntryTicket:
        self.items[entity.id] = entity
        return entity

    async def delete_expired(self, now: datetime) -> None:
        self.items = {key: item for key, item in self.items.items() if item.expires_at > now}

    async def consume_by_hash(self, ticket_hash: str, now: datetime) -> str | None:
        for item in self.items.values():
            if item.ticket_hash == ticket_hash and item.used_at is None and item.expires_at > now:
                item.used_at = now
                return item.project_name
        return None


def _setup(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    *,
    auth_enabled: bool = True,
    cookie_secure: bool | None = True,
) -> tuple[TestClient, InMemoryTicketRepository]:
    folder = tmp_path / "lesson 1"
    folder.mkdir()
    (folder / "meta.json").write_text(json.dumps({"name": "Lesson"}), encoding="utf-8")

    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(project_access_settings, "presentations_base_url", BASE_URL)
    monkeypatch.setattr(project_access_settings, "teacher_ticket_ttl_seconds", 60)
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "cookie_secure", cookie_secure)
    if auth_enabled:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(TEST_HASH))
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    else:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))

    repo = InMemoryTicketRepository()
    app.dependency_overrides[get_teacher_entry_ticket_repository] = lambda: repo
    return TestClient(app, base_url="https://testserver"), repo


def test_teacher_entry_disabled_auth(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, repo = _setup(monkeypatch, tmp_path, auth_enabled=False)
    res = client.post("/projects/lesson%201/teacher-entry")
    assert res.status_code == 200
    assert res.headers.get("cache-control") == "no-store"
    assert res.json() == {"url": f"{BASE_URL}/lesson%201/"}
    assert not repo.items


def test_teacher_entry_full_exchange_and_replay_rejected(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, repo = _setup(monkeypatch, tmp_path, auth_enabled=True, cookie_secure=True)
    assert client.post("/projects/lesson%201/teacher-entry").status_code == 401

    assert client.post("/auth/login", json={"password": TEST_PASSWORD}).status_code == 200
    assert client.post("/projects/missing/teacher-entry").status_code == 404

    created = client.post("/projects/lesson%201/teacher-entry")
    assert created.status_code == 200
    assert created.headers.get("cache-control") == "no-store"
    entry_url = created.json()["url"]
    assert entry_url.startswith(f"{BASE_URL}/_auth/teacher?ticket=")
    raw_ticket = parse_qs(urlsplit(entry_url).query)["ticket"][0]
    assert len(repo.items) == 1

    # Обмен тикета (без следования за редиректом).
    exchange = TestClient(app, base_url="https://slides.example.com").get(
        f"/teacher-entry/exchange?ticket={raw_ticket}",
        follow_redirects=False,
    )
    assert exchange.status_code == 302
    assert exchange.headers["location"] == "/lesson%201/"
    assert exchange.headers.get("cache-control") == "no-store"
    set_cookie = exchange.headers["set-cookie"]
    assert set_cookie.startswith("tl_teacher_session=")
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie
    assert "Secure" in set_cookie
    assert "Path=/" in set_cookie
    assert "Domain=" not in set_cookie
    assert f"Max-Age={7 * 24 * 60 * 60}" in set_cookie

    # Повторный обмен и пустой/неверный тикет → 401 без cookie.
    for query in (f"?ticket={raw_ticket}", "?ticket=wrong", ""):
        replay = TestClient(app, base_url="https://slides.example.com").get(
            f"/teacher-entry/exchange{query}",
            follow_redirects=False,
        )
        assert replay.status_code == 401
        assert "set-cookie" not in replay.headers


def test_openapi_teacher_entry_contract(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, _ = _setup(monkeypatch, tmp_path, auth_enabled=True)
    schema = client.get("/openapi.json").json()
    post_responses = schema["paths"]["/projects/{project_name}/teacher-entry"]["post"]["responses"]
    assert set(post_responses) == {"200", "400", "401", "404", "500"}
    assert "422" not in post_responses

    get_responses = schema["paths"]["/teacher-entry/exchange"]["get"]["responses"]
    assert set(get_responses) == {"302", "400", "401", "404", "500"}
    assert "422" not in get_responses
