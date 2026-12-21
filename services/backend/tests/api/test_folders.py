import json
import re
from collections.abc import AsyncGenerator, Callable
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import SecretStr

from api.folders import router as folders_router
from api.projects import router as projects_router
from core.schemas.api import (
    FolderActionsFoldersBlock,
    FolderActionsProjectsBlock,
    FolderActionsRequest,
    FolderActionsResponse,
    FolderCard,
    FolderCreateRequest,
    FolderDetail,
    FolderUpdateRequest,
)
from core.services import ProjectsService
from depends.repositories import get_folder_repository, get_project_placement_repository
from main import app
from settings import auth_settings, project_access_settings, projects_settings, settings
from tests.folder_fakes import TreeStore, folder_repository, placement_repository
from utils.database import get_session
from utils.security import hash_password

TEST_PASSWORD = "teacher-password-123"
TEST_SECRET = "folders-api-test-secret-value-32b!"
ERROR_SCHEMA = {
    "type": "object",
    "properties": {"detail": {"type": "string"}},
    "required": ["detail"],
    "additionalProperties": False,
}
META = {"description": "", "created_at": "2026-01-01T10:00:00Z", "updated_at": "2026-01-02T10:00:00Z"}
ISO_Z = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$")


def write_project(root: Path, name: str) -> None:
    (root / name).mkdir()
    (root / name / "meta.json").write_text(json.dumps({**META, "name": name}), encoding="utf-8")


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> TreeStore:
    for name in ("P", "P1", "P2", "P3"):
        write_project(tmp_path, name)
    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(project_access_settings, "presentations_base_url", "http://127.0.0.1:8480")
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))
    tree = TreeStore()
    app.dependency_overrides[get_folder_repository] = lambda: folder_repository(tree)
    app.dependency_overrides[get_project_placement_repository] = lambda: placement_repository(tree)
    return tree


@pytest.fixture
def client(store: TreeStore) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


def assert_error(response: Any, status: int, detail: str | None = None) -> None:
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body) == {"detail"} and isinstance(body["detail"], str) and body["detail"]
    if detail is not None:
        assert detail in body["detail"]


def test_create_list_detail_update(client: TestClient, store: TreeStore) -> None:
    created = client.post("/folders", json={"name": "  Грамматика  ", "description": "  A1  "})
    assert created.status_code == 200
    card = created.json()
    assert set(card) == {"id", "name", "description", "parent_id", "created_at", "updated_at"}
    assert (card["name"], card["description"], card["parent_id"]) == ("Грамматика", "A1", None)
    assert ISO_Z.match(card["created_at"]) and ISO_Z.match(card["updated_at"])

    nested = client.post("/folders", json={"name": "Лексика", "parent_id": card["id"]}).json()
    assert nested["parent_id"] == card["id"] and nested["description"] == ""
    deeper = client.post("/folders", json={"name": "Глубже", "parent_id": nested["id"]}).json()
    assert [item["id"] for item in client.get("/folders", params={"parent_id": card["id"]}).json()] == [nested["id"]]
    assert [item["name"] for item in client.get("/folders").json()] == ["Грамматика"]

    detail = client.get(f"/folders/{deeper['id']}")
    assert detail.status_code == 200
    assert [item["name"] for item in detail.json()["path"]] == ["Грамматика", "Лексика"]
    assert client.get(f"/folders/{card['id']}").json()["path"] == []

    updated = client.post(f"/folders/{nested['id']}", json={"name": "лексика", "description": "Новое"})
    assert updated.status_code == 200
    assert (updated.json()["name"], updated.json()["parent_id"]) == ("лексика", card["id"])
    assert updated.json()["updated_at"] > nested["updated_at"]


def test_folder_errors(client: TestClient, store: TreeStore) -> None:
    existing = client.post("/folders", json={"name": "Грамматика"}).json()
    assert_error(client.post("/folders", json={"name": "грамматика"}), 400, "«грамматика»")
    assert_error(client.post("/folders", json={"name": "   "}), 400, "от 1 до 100")
    assert_error(client.post("/folders", json={"name": "x" * 101}), 400, "от 1 до 100")
    assert_error(client.post("/folders", json={"name": "Ок", "description": "d" * 501}), 400, "500")
    assert_error(client.post("/folders", json={"description": "без имени"}), 400, "Проверьте параметры запроса")
    assert_error(client.post("/folders", json={"name": "X", "parent_id": str(uuid4())}), 404, "Папка не найдена")
    assert_error(client.post(f"/folders/{uuid4()}", json={"name": "X", "description": ""}), 404, "Папка не найдена")
    assert_error(client.post(f"/folders/{existing['id']}", json={"name": ""}), 400)
    assert_error(client.get(f"/folders/{uuid4()}"), 404, "Папка не найдена")
    assert_error(client.get("/folders/not-a-uuid"), 400, "Проверьте параметры запроса")
    for query in ("name=[abc", f"description={'b' * 201}", "sort_dir=desc", "sort_by=language", "parent_id=abc"):
        assert_error(client.get(f"/folders?{query}"), 400)
    assert_error(client.get("/folders", params={"parent_id": str(uuid4())}), 404, "Папка не найдена")
    for method in ("put", "patch"):
        assert_error(client.request(method, f"/folders/{existing['id']}", json={}), 400)
    assert len(store.folders) == 1


def test_list_filters_and_sort(client: TestClient) -> None:
    parent = client.post("/folders", json={"name": "A"}).json()["id"]
    for name, description in (("урок б", "same"), ("Урок а", "SAME"), ("Урок в", "zzz"), ("Другое", "aaa")):
        client.post("/folders", json={"name": name, "description": description, "parent_id": parent})
    names = [
        item["name"]
        for item in client.get(
            "/folders", params={"parent_id": parent, "name": "урок", "sort_by": "description", "sort_dir": "desc"}
        ).json()
    ]
    assert names == ["Урок в", "Урок а", "урок б"]
    default = [item["name"] for item in client.get("/folders", params={"parent_id": parent}).json()]
    assert default == ["Другое", "Урок а", "урок б", "Урок в"]


def test_actions_route_is_not_shadowed(client: TestClient, store: TreeStore) -> None:
    folder = client.post("/folders", json={"name": "A"}).json()
    response = client.post(
        "/folders/actions",
        json={
            "source_folder_id": None,
            "projects": {"action": "copy", "source_ids": ["P1"], "target_id": folder["id"]},
        },
    )
    assert response.status_code == 200 and response.json() == {"status": "ok"}
    assert [item.project_name for item in store.placements.values()] == ["P1"]
    assert [item["project_name"] for item in client.get("/projects", params={"folder_id": folder["id"]}).json()] == [
        "P1"
    ]
    assert len(client.get("/projects").json()) == 4


def test_actions_errors(client: TestClient, store: TreeStore) -> None:
    folder = client.post("/folders", json={"name": "A"}).json()["id"]
    cases: list[tuple[dict[str, Any], int, str]] = [
        ({"source_folder_id": None, "folders": {"action": "rename", "source_ids": [folder]}}, 400, "Проверьте"),
        ({"source_folder_id": None, "folders": {"action": "delete", "source_ids": ["not-uuid"]}}, 400, "Проверьте"),
        ({"source_folder_id": None}, 400, "хотя бы один блок"),
        (
            {"source_folder_id": None, "projects": {"action": "move", "source_ids": ["P1"], "target_id": folder}},
            400,
            "только скопировать",
        ),
        ({"source_folder_id": None, "projects": {"action": "delete", "source_ids": ["P1"]}}, 400, "из корня"),
        ({"source_folder_id": None, "projects": {"action": "copy", "source_ids": ["P1"]}}, 400, "только в папку"),
        (
            {
                "source_folder_id": None,
                "folders": {"action": "move", "source_ids": [folder], "target_id": str(uuid4())},
            },
            404,
            "Папка не найдена",
        ),
        (
            {"source_folder_id": None, "projects": {"action": "copy", "source_ids": ["нет"], "target_id": folder}},
            404,
            "Проект не найден",
        ),
    ]
    for body, status, detail in cases:
        assert_error(client.post("/folders/actions", json=body), status, detail)
    assert store.placements == {}


def test_projects_of_folder(client: TestClient, store: TreeStore, tmp_path: Path) -> None:
    first = client.post("/folders", json={"name": "A"}).json()["id"]
    second = client.post("/folders", json={"name": "B"}).json()["id"]
    folders = {str(folder.id): folder for folder in store.folders.values()}
    for name, target in (("P2", first), ("P3", first), ("P3", second), ("исчез", first)):
        store.place(name, folders[target])
    listed = client.get("/projects", params={"folder_id": first, "sort_by": "name", "sort_dir": "asc"})
    assert listed.status_code == 200
    assert [item["project_name"] for item in listed.json()] == ["P2", "P3"]
    assert set(listed.json()[0]) == {
        "project_name",
        "presentation_url",
        "language",
        "name",
        "description",
        "created_at",
        "updated_at",
    }
    assert [item["project_name"] for item in client.get("/projects").json()] == ["P", "P1", "P2", "P3"]
    assert_error(client.get("/projects", params={"folder_id": "abc"}), 400)
    assert_error(client.get("/projects", params={"folder_id": str(uuid4())}), 404, "Папка не найдена")

    write_project(tmp_path, "исчез")
    assert "исчез" in [item["project_name"] for item in client.get("/projects", params={"folder_id": first}).json()]


def _failing_session_override() -> Callable[[], AsyncGenerator[Any]]:
    session = MagicMock()
    session.execute = AsyncMock(side_effect=AssertionError("БД не должна запрашиваться"))
    session.commit = AsyncMock()
    session.rollback = AsyncMock()

    async def override() -> AsyncGenerator[Any]:
        yield session

    return override


def test_projects_without_folder_do_not_query_database(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    write_project(tmp_path, "P1")
    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)

    response = client.get("/projects", params={"sort_by": "name", "name": "P"})
    assert response.status_code == 200 and [item["project_name"] for item in response.json()] == ["P1"]
    for query in ("name=[abc", f"description={'x' * 201}", "sort_dir=asc"):
        assert_error(client.get(f"/projects?folder_id={uuid4()}&{query}"), 400)
    assert_error(client.get("/projects", params={"folder_id": str(uuid4())}), 500)


def _dependency_calls(dependant: Dependant) -> set[Any]:
    calls: set[Any] = set()
    for item in dependant.dependencies:
        calls.add(item.call)
        calls |= _dependency_calls(item)
    return calls


def test_route_dependencies_are_per_operation() -> None:
    routes = {
        (route.path, method): route
        for route in [*projects_router.routes, *folders_router.routes]
        if isinstance(route, APIRoute)
        for method in route.methods or set()
    }
    assert get_session not in _dependency_calls(routes[("/projects/{project_name}", "GET")].dependant)
    assert get_session in _dependency_calls(routes[("/projects", "GET")].dependant)
    folder_calls = _dependency_calls(routes[("/folders/{folder_id}", "GET")].dependant)
    assert get_project_placement_repository not in folder_calls and get_folder_repository in folder_calls
    actions_calls = _dependency_calls(routes[("/folders/actions", "POST")].dependant)
    assert {get_folder_repository, get_project_placement_repository} <= actions_calls


async def test_projects_service_requires_repositories_for_folder() -> None:
    service = ProjectsService(MagicMock(), "http://x")
    with pytest.raises(RuntimeError, match="без репозиториев"):
        await service.list_projects(folder_id=uuid4())


def test_folders_require_auth_without_database(monkeypatch: pytest.MonkeyPatch, store: TreeStore) -> None:
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(TEST_PASSWORD, rounds=1_000)))
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    app.dependency_overrides.pop(get_folder_repository)
    app.dependency_overrides.pop(get_project_placement_repository)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)
    folder_id = str(uuid4())
    for method, path, body in (
        ("get", "/folders", None),
        ("post", "/folders", {"name": "A"}),
        (
            "post",
            "/folders/actions",
            {"source_folder_id": None, "folders": {"action": "delete", "source_ids": [folder_id]}},
        ),
        ("get", f"/folders/{folder_id}", None),
        ("post", f"/folders/{folder_id}", {"name": "A", "description": ""}),
    ):
        assert_error(client.request(method, path, json=body), 401)


def test_folders_openapi_contract() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    folder_paths = {path: item for path, item in schema["paths"].items() if path.startswith("/folders")}
    assert {path: set(item) for path, item in folder_paths.items()} == {
        "/folders": {"get", "post"},
        "/folders/actions": {"post"},
        "/folders/{folder_id}": {"get", "post"},
    }
    for item in folder_paths.values():
        for operation in item.values():
            responses = operation["responses"]
            assert set(responses) == {"200", "400", "401", "404", "500"}
            for code in ("400", "401", "404", "500"):
                assert responses[code]["content"]["application/json"]["schema"] == ERROR_SCHEMA
            for param in operation.get("parameters", []):
                if param["in"] == "cookie":
                    continue
                assert re.search("[А-Яа-яЁё]", param.get("description", "")), param["name"]

    paths = [route.path for route in folders_router.routes if isinstance(route, APIRoute)]
    assert paths.index("/folders/actions") < paths.index("/folders/{folder_id}")
    components = schema["components"]["schemas"]
    assert set(components["FolderSortBy"]["enum"]) == {"name", "description"}
    assert set(components["FolderAction"]["enum"]) == {"move", "copy", "delete"}
    for dto in (
        FolderCard,
        FolderDetail,
        FolderCreateRequest,
        FolderUpdateRequest,
        FolderActionsFoldersBlock,
        FolderActionsProjectsBlock,
        FolderActionsRequest,
        FolderActionsResponse,
    ):
        public = components[dto.__name__]
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in public["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"
