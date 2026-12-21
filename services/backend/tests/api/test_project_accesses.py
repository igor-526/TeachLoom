import json
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.entities import ProjectAccess
from depends.repositories import get_project_access_repository
from main import app
from settings import auth_settings, project_access_settings, projects_settings, settings
from utils.security import hash_password

TEST_PASSWORD = "teacher-password-123"
TEST_SECRET = "project-access-api-test-secret-32b!"
TEST_HASH = hash_password(TEST_PASSWORD, rounds=1_000)
BASE_URL = "http://127.0.0.1:8480"


class InMemoryProjectAccessRepository:
    def __init__(self) -> None:
        self.items: dict[UUID, ProjectAccess] = {}

    async def create(self, entity: ProjectAccess) -> ProjectAccess:
        self.items[entity.id] = entity
        return entity

    async def get_by_id(self, id: UUID) -> ProjectAccess | None:
        return self.items.get(id)

    async def update(self, entity: ProjectAccess) -> ProjectAccess:
        self.items[entity.id] = entity
        return entity

    async def list_by_project_name(self, project_name: str) -> list[ProjectAccess]:
        found = [item for item in self.items.values() if item.project_name == project_name]
        return sorted(found, key=lambda item: item.created_at, reverse=True)

    async def list_active_by_project_name(self, project_name: str, now: datetime) -> list[ProjectAccess]:
        active = [
            item
            for item in self.items.values()
            if item.project_name == project_name and (item.expires_at is None or item.expires_at > now)
        ]
        return sorted(active, key=lambda item: item.created_at, reverse=True)

    async def get_by_token(self, token: str) -> ProjectAccess | None:
        return next((item for item in self.items.values() if item.token == token), None)


def _setup(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    *,
    auth_enabled: bool = True,
    cookie_secure: bool | None = False,
) -> tuple[TestClient, InMemoryProjectAccessRepository]:
    folder = tmp_path / "demo project"
    folder.mkdir()
    (folder / "meta.json").write_text(json.dumps({"name": "Demo"}), encoding="utf-8")

    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(project_access_settings, "presentations_base_url", BASE_URL)
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "cookie_secure", cookie_secure)
    if auth_enabled:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(TEST_HASH))
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    else:
        monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
        monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))

    repo = InMemoryProjectAccessRepository()
    app.dependency_overrides[get_project_access_repository] = lambda: repo
    return TestClient(app), repo


def test_accesses_require_auth_when_enabled(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, _ = _setup(monkeypatch, tmp_path, auth_enabled=True)
    assert client.get("/projects/demo%20project/accesses").status_code == 401
    assert client.post("/projects/demo%20project/accesses", json={}).status_code == 401
    assert client.delete(f"/project-accesses/{uuid4()}").status_code == 401


def test_accesses_crud_and_expired_filtered(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, repo = _setup(monkeypatch, tmp_path, auth_enabled=True)
    assert client.post("/auth/login", json={"password": TEST_PASSWORD}).status_code == 200

    now = datetime.now(UTC)
    expired = ProjectAccess(
        project_name="demo project",
        name="Старый",
        token="expired-tok",
        created_at=now - timedelta(hours=5),
        expires_at=now - timedelta(minutes=1),
    )
    repo.items[expired.id] = expired

    created_temp = client.post(
        "/projects/demo%20project/accesses",
        json={"name": "Группа 1", "duration_hours": 24},
    )
    assert created_temp.status_code == 200
    assert created_temp.headers.get("cache-control") == "no-store"
    body_temp = created_temp.json()
    assert "token" not in body_temp
    assert body_temp["name"] == "Группа 1"
    assert body_temp["url"].startswith(f"{BASE_URL}/demo%20project/?token=")

    created_perm = client.post("/projects/demo%20project/accesses", json={"name": "  ", "duration_hours": None})
    assert created_perm.status_code == 200
    assert created_perm.json()["name"] is None
    assert created_perm.json()["expires_at"] is None

    listing = client.get("/projects/demo%20project/accesses")
    assert listing.status_code == 200
    assert listing.headers.get("cache-control") == "no-store"
    ids = [item["id"] for item in listing.json()]
    assert ids == [created_perm.json()["id"], body_temp["id"]]
    # Истёкший доступ остался в хранилище для истории.
    assert expired.id in repo.items

    # Ошибки валидации и 404.
    assert client.post("/projects/demo%20project/accesses", json={"duration_hours": 0}).status_code == 400
    assert client.post("/projects/missing/accesses", json={}).status_code == 404
    assert client.delete("/project-accesses/not-a-uuid").status_code == 400
    assert client.delete(f"/project-accesses/{uuid4()}").status_code == 404

    revoked = client.delete(f"/project-accesses/{body_temp['id']}")
    assert revoked.status_code == 200
    assert revoked.json() == {"status": "ok"}
    assert revoked.headers.get("cache-control") == "no-store"
    assert [item["id"] for item in client.get("/projects/demo%20project/accesses").json()] == [
        created_perm.json()["id"]
    ]
    # Запись остаётся в хранилище с expires_at ≈ моменту отзыва.
    revoked_entity = repo.items[UUID(body_temp["id"])]
    assert revoked_entity.expires_at is not None
    assert abs(revoked_entity.expires_at - datetime.now(UTC)) < timedelta(seconds=5)
    revoked_at = revoked_entity.expires_at

    # Прямая проверка отозванного токена — 401.
    revoked_token = parse_qs(urlsplit(body_temp["url"]).query)["token"][0]
    denied = TestClient(app, cookies={"tl_project_access": revoked_token}).get(
        "/project-accesses/verify",
        headers={"X-Original-URI": "/demo%20project/index.html"},
    )
    assert denied.status_code == 401
    assert "x-accel-expires" not in denied.headers

    # Повторный отзыв и отзыв истёкшей записи — 404 без изменения expires_at.
    again = client.delete(f"/project-accesses/{body_temp['id']}")
    assert again.status_code == 404
    assert again.json() == {"detail": "Доступ не найден"}
    assert repo.items[UUID(body_temp["id"])].expires_at == revoked_at
    assert client.delete(f"/project-accesses/{expired.id}").status_code == 404
    assert repo.items[expired.id].expires_at == expired.expires_at


def test_verify_endpoint_student_and_teacher_cookie(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, _ = _setup(monkeypatch, tmp_path, auth_enabled=True, cookie_secure=False)
    assert client.post("/auth/login", json={"password": TEST_PASSWORD}).status_code == 200
    created = client.post("/projects/demo%20project/accesses", json={"name": "Ученик", "duration_hours": 2}).json()
    token = parse_qs(urlsplit(created["url"]).query)["token"][0]

    anon = TestClient(app)
    denied = anon.get("/project-accesses/verify", headers={"X-Original-URI": "/demo%20project/"})
    assert denied.status_code == 401
    assert denied.headers.get("cache-control") == "no-store"
    assert "set-cookie" not in denied.headers
    assert "x-accel-expires" not in denied.headers

    ok_query = anon.get("/project-accesses/verify", headers={"X-Original-URI": f"/demo%20project/?token={token}"})
    assert ok_query.status_code == 200
    assert ok_query.json() == {"status": "ok"}
    assert ok_query.headers.get("cache-control") == "no-store"
    set_cookie = ok_query.headers["set-cookie"]
    assert f"tl_project_access={token}" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie
    assert "Path=/demo%20project/" in set_cookie
    assert "Domain=" not in set_cookie
    assert ok_query.headers.get("x-accel-expires") == "0"

    ok_asset = TestClient(app, cookies={"tl_project_access": token}).get(
        "/project-accesses/verify",
        headers={"X-Original-URI": "/demo%20project/assets/img.png"},
    )
    assert ok_asset.status_code == 200
    assert "set-cookie" not in ok_asset.headers
    # Ссылка на 2 часа: кэш решения ограничен 5 минутами.
    assert ok_asset.headers.get("x-accel-expires") == "300"

    # Доступ по cookie преподавателя (без выдачи tl_project_access).
    from utils.security import JwtSecurity

    teacher_jwt = JwtSecurity(TEST_SECRET).create_presentations_token("teacher")
    ok_teacher = TestClient(app, cookies={"tl_teacher_session": teacher_jwt}).get(
        "/project-accesses/verify",
        headers={"X-Original-URI": "/demo%20project/"},
    )
    assert ok_teacher.status_code == 200
    assert "set-cookie" not in ok_teacher.headers
    assert ok_teacher.headers.get("x-accel-expires") == "300"

    # Запрещённый URI даже для преподавателя.
    blocked_meta = TestClient(app, cookies={"tl_teacher_session": teacher_jwt}).get(
        "/project-accesses/verify",
        headers={"X-Original-URI": "/demo%20project/meta.json"},
    )
    assert blocked_meta.status_code == 401
    blocked_reserved = TestClient(app, cookies={"tl_teacher_session": teacher_jwt}).get(
        "/project-accesses/verify",
        headers={"X-Original-URI": "/_tl/index.html"},
    )
    assert blocked_reserved.status_code == 401
    assert "x-accel-expires" not in blocked_reserved.headers


def test_verify_endpoint_auth_disabled(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, _ = _setup(monkeypatch, tmp_path, auth_enabled=False)
    ok = client.get("/project-accesses/verify", headers={"X-Original-URI": "/demo%20project/"})
    assert ok.status_code == 200
    assert "set-cookie" not in ok.headers
    assert ok.headers.get("x-accel-expires") == "300"


def test_openapi_project_accesses_contract(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, _ = _setup(monkeypatch, tmp_path, auth_enabled=True)
    schema = client.get("/openapi.json").json()
    assert "ProjectAccessCookieGrant" not in schema["components"]["schemas"]
    assert "ProjectAccessVerification" not in schema["components"]["schemas"]

    for route, methods in (
        ("/projects/{project_name}/accesses", ("get", "post")),
        ("/project-accesses/{access_id}", ("delete",)),
        ("/project-accesses/verify", ("get",)),
    ):
        for method in methods:
            responses = schema["paths"][route][method]["responses"]
            assert set(responses) == {"200", "400", "401", "404", "500"}
            assert "422" not in responses


def test_access_dates_serialized_as_utc_z(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client, repo = _setup(monkeypatch, tmp_path, auth_enabled=False)
    msk = timezone(timedelta(hours=3))
    access_with_exp = ProjectAccess(
        project_name="demo project",
        name="Временный",
        token="tok-z-1",
        created_at=datetime(2026, 12, 18, 13, 0, 0, tzinfo=msk),
        expires_at=datetime(2099, 12, 18, 13, 0, 0, tzinfo=msk),
    )
    access_perm = ProjectAccess(
        project_name="demo project",
        name="Бессрочный",
        token="tok-z-2",
        created_at=datetime(2026, 12, 18, 14, 0, 0, tzinfo=msk),
        expires_at=None,
    )
    repo.items[access_with_exp.id] = access_with_exp
    repo.items[access_perm.id] = access_perm

    response = client.get("/projects/demo%20project/accesses")
    assert response.status_code == 200
    by_name = {item["name"]: item for item in response.json()}
    assert by_name["Временный"]["created_at"] == "2026-12-18T10:00:00Z"
    assert by_name["Временный"]["expires_at"] == "2099-12-18T10:00:00Z"
    assert by_name["Бессрочный"]["created_at"] == "2026-12-18T11:00:00Z"
    assert by_name["Бессрочный"]["expires_at"] is None
