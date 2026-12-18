import json
import os
import re
import runpy
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from core.exceptions import ClientError
from core.schemas.api import ProjectCard, ProjectChange, ProjectDetail
from core.services import ProjectsService
from settings import project_access_settings, projects_settings, settings
from utils.projects import FileProjectsReader

BASE_CARD = {
    "name": "Урок",
    "description": "Описание",
    "created_at": "01.01",
    "updated_at": "02.01",
    "extra": {"sources": ["nested", {"k": 1}], "changes": [1, None]},
}
CARD = {
    **BASE_CARD,
    "sources": [{"material": str(index), "source": "教材", "page": index} for index in range(10)],
}
HISTORY = [{"dt": "02.01", "description": "Правка", "number": 2}, {"dt": "01.01", "description": "Начало"}]
ERROR = {"detail": "На сервере произошла ошибка"}
PRESENTATIONS_BASE = "http://127.0.0.1:8480"
NOT_FOUND_ROUTE = {"detail": "Ресурс не найден"}


@pytest.fixture(params=[False, True])
def client(request: pytest.FixtureRequest, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(settings, "debug", request.param)
    monkeypatch.setattr(projects_settings, "path", tmp_path)
    monkeypatch.setattr(project_access_settings, "presentations_base_url", PRESENTATIONS_BASE)
    application = runpy.run_module("main")["app"]
    return TestClient(application, raise_server_exceptions=False)


def write_project(folder: Path, metadata: object, encoding: str = "utf-8") -> None:
    folder.mkdir(exist_ok=True)
    (folder / "meta.json").write_text(json.dumps(metadata, ensure_ascii=False), encoding=encoding)


def test_catalog(client: TestClient, tmp_path: Path) -> None:
    (tmp_path / "index.html").touch()
    (tmp_path / "other").mkdir()
    empty = client.get("/projects")
    assert empty.status_code == 200 and empty.json() == []

    names = ["Z 教材 #1", "a"]
    write_project(tmp_path / names[1], CARD)
    write_project(
        tmp_path / names[0],
        dict(CARD, project_name="wrong", presentation_url="https://evil.invalid/", changes=HISTORY),
        "utf-8-sig",
    )

    expected_cards = [
        dict(BASE_CARD, project_name=name, presentation_url=f"{PRESENTATIONS_BASE}/{quote(name, safe='')}/")
        for name in names
    ]
    catalog = client.get("/projects")
    assert catalog.status_code == 200 and catalog.json() == expected_cards
    for item in catalog.json():
        assert "sources" not in item
        assert "changes" not in item

    for index, card in enumerate(expected_cards):
        route = "/projects/" + quote(str(card["project_name"]))
        response = client.get(route)
        expected_changes = HISTORY if index == 0 else []
        assert response.status_code == 200
        assert response.json() == {**card, "changes": expected_changes}
        assert "sources" not in response.json()

        removed_changes = client.get(route + "/changes")
        assert removed_changes.status_code == 404 and removed_changes.json() == NOT_FOUND_ROUTE

    write_project(tmp_path / "a", dict(CARD, name="Новое", changes=[]))
    with (
        patch.object(FileProjectsReader, "names", side_effect=AssertionError),
        patch.object(FileProjectsReader, "read", wraps=FileProjectsReader(tmp_path).read) as read,
    ):
        updated = client.get("/projects/a")
        assert updated.status_code == 200
        assert updated.json() == {
            **BASE_CARD,
            "project_name": "a",
            "presentation_url": f"{PRESENTATIONS_BASE}/a/",
            "name": "Новое",
            "changes": [],
        }
        read.assert_called_once_with("a")


def test_sources_excluded_without_validation(client: TestClient, tmp_path: Path) -> None:
    variants: list[tuple[str, dict[str, object]]] = [
        ("array_valid", dict(CARD)),
        ("array_invalid", dict(BASE_CARD, sources=[{}, "bad", 42])),
        ("null", dict(BASE_CARD, sources=None)),
        ("number", dict(BASE_CARD, sources=123)),
        ("object", dict(BASE_CARD, sources={"unexpected": True})),
        ("string", dict(BASE_CARD, sources="not-a-list")),
        ("missing", dict(BASE_CARD)),
    ]
    for name, payload in variants:
        write_project(tmp_path / name, payload)

    catalog = client.get("/projects")
    assert catalog.status_code == 200
    items = catalog.json()
    assert [item["project_name"] for item in items] == sorted(name for name, _ in variants)
    for item in items:
        assert "sources" not in item
        assert "changes" not in item
        assert item["extra"] == BASE_CARD["extra"]

    for name, _ in variants:
        detail = client.get(f"/projects/{name}")
        assert detail.status_code == 200
        body = detail.json()
        assert "sources" not in body
        assert body["changes"] == []
        assert body["extra"] == BASE_CARD["extra"]


def test_missing_and_special_files(client: TestClient, tmp_path: Path) -> None:
    write_project(tmp_path / "good", CARD)
    (tmp_path / "link").symlink_to(tmp_path / "good")
    (tmp_path / "file").touch()
    for name in ("empty", "linked", "fifo", "directory"):
        (tmp_path / name).mkdir()
    (tmp_path / "linked/meta.json").symlink_to(tmp_path / "good/meta.json")
    os.mkfifo(tmp_path / "fifo/meta.json")
    (tmp_path / "directory/meta.json").mkdir()
    assert client.get("/projects").json() == [
        dict(BASE_CARD, project_name="good", presentation_url=f"{PRESENTATIONS_BASE}/good/")
    ]
    for name in ("missing", "link", "file", "empty", "linked", "fifo", "directory"):
        response = client.get(f"/projects/{name}")
        assert response.status_code == 404 and response.json() == {"detail": "Проект не найден"}


def test_invalid_names(client: TestClient) -> None:
    reader = Mock()
    for name in (".", "..", "a/b", "a\\b", "a\0b", ""):
        with pytest.raises(ClientError):
            ProjectsService(reader, PRESENTATIONS_BASE).get_project(name)
    assert not reader.mock_calls
    for name in ("%2E", "%2E%2E", "a%5Cb", "a%00b"):
        response = client.get(f"/projects/{name}")
        assert response.status_code == 400 and response.json() == {"detail": "Недопустимое имя проекта"}
    for extra_path in ("/projects/a/b", "/projects/a/changes"):
        extra_segment = client.get(extra_path)
        assert extra_segment.status_code == 404 and extra_segment.json() == NOT_FOUND_ROUTE


def test_corrupt_projects(client: TestClient, tmp_path: Path) -> None:
    write_project(tmp_path / "good", CARD)
    for index, data in enumerate(
        ([], {}, dict(CARD, changes=None), dict(CARD, changes=[{}]), dict(CARD, changes="invalid"))
    ):
        write_project(tmp_path / str(index), data)
    for name, raw in (
        ("json", b"{secret"),
        ("bytes", b"\xff"),
        ("nan", b'{"name": NaN}'),
        ("inf", b'{"name": Infinity}'),
    ):
        (tmp_path / name).mkdir()
        (tmp_path / name / "meta.json").write_bytes(raw)
    write_project(tmp_path / "denied", CARD)
    original = os.open

    def guarded(path, flags, **kwargs):
        if path == "denied":
            raise PermissionError("secret")
        return original(path, flags, **kwargs)

    with patch("os.open", guarded):
        assert client.get("/projects").json() == [
            dict(BASE_CARD, project_name="good", presentation_url=f"{PRESENTATIONS_BASE}/good/")
        ]
        for folder in tmp_path.iterdir():
            if folder.name != "good":
                response = client.get(f"/projects/{folder.name}")
                assert response.status_code == 500 and response.json() == ERROR


def test_root_failure(client: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    root = tmp_path / "missing"
    monkeypatch.setattr(projects_settings, "path", root)
    for route in ("/projects", "/projects/a"):
        response = client.get(route)
        assert response.status_code == 500 and response.json() == ERROR
    assert not root.exists()
    root.touch()
    assert client.get("/projects/a").status_code == 500
    original = os.open

    def deny_traverse(path, flags, **kwargs):
        if path == "." and kwargs.get("dir_fd") is not None:
            raise PermissionError("no-exec")
        return original(path, flags, **kwargs)

    monkeypatch.setattr(projects_settings, "path", tmp_path)
    with patch("os.open", deny_traverse):
        for route in ("/projects", "/projects/a"):
            response = client.get(route)
            assert response.status_code == 500 and response.json() == ERROR
    assert client.get("/health").json() == {"status": "ok"}


def test_contract(client: TestClient) -> None:
    assert not hasattr(ProjectsService, "get_changes")
    schema = client.get("/openapi.json").json()
    project_paths = {path for path in schema["paths"] if path.startswith("/projects")}
    assert project_paths == {
        "/projects",
        "/projects/{project_name}",
        "/projects/{project_name}/accesses",
        "/projects/{project_name}/teacher-entry",
    }
    assert "/projects/{project_name}/changes" not in schema["paths"]

    for path_item in schema["paths"].values():
        for operation in path_item.values():
            assert "422" not in operation.get("responses", {})

    for route, model in (("/projects", "ProjectCard"), ("/projects/{project_name}", "ProjectDetail")):
        assert set(schema["paths"][route]) == {"get"}
        responses = schema["paths"][route]["get"]["responses"]
        assert set(responses) == {"200", "400", "401", "404", "500"}
        for code in ("400", "401", "404", "500"):
            err_schema = responses[code]["content"]["application/json"]["schema"]
            assert err_schema == {
                "type": "object",
                "properties": {"detail": {"type": "string"}},
                "required": ["detail"],
                "additionalProperties": False,
            }
        success = responses["200"]["content"]["application/json"]["schema"]
        if route == "/projects":
            assert success["type"] == "array"
            success = success["items"]
        assert success["$ref"] == f"#/components/schemas/{model}"

    components = schema["components"]["schemas"]
    assert "ProjectSource" not in components
    assert "sources" not in components["ProjectCard"]["properties"]
    assert "changes" not in components["ProjectCard"]["properties"]
    assert "sources" not in components["ProjectDetail"]["properties"]
    assert "changes" in components["ProjectDetail"]["required"]

    for dto in (ProjectCard, ProjectDetail, ProjectChange):
        assert re.search("[А-Яа-яЁё]", dto.__dict__.get("__doc__") or ""), dto.__name__
        public = components[dto.__name__]
        assert public["additionalProperties"] is True
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in dto.model_json_schema()["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"
            assert public["properties"][name]["description"] == field["description"]
