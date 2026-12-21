import asyncio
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
    "created_at": "2026-01-01T10:00:00Z",
    "updated_at": "2026-01-02T10:00:00Z",
    "extra": {"sources": ["nested", {"k": 1}], "changes": [1, None]},
}
CARD = {
    **BASE_CARD,
    "sources": [{"material": str(index), "source": "教材", "page": index} for index in range(10)],
}
HISTORY = [
    {"dt": "2026-01-02T10:00:00Z", "description": "Правка", "number": 2},
    {"dt": "2026-01-01T10:00:00Z", "description": "Начало"},
]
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
        dict(CARD, project_name="wrong", presentation_url="https://evil.invalid/", language="CN", changes=HISTORY),
        "utf-8-sig",
    )

    expected_cards = [
        dict(
            BASE_CARD, project_name=name, presentation_url=f"{PRESENTATIONS_BASE}/{quote(name, safe='')}/", language=""
        )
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
            "language": "",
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
        dict(BASE_CARD, project_name="good", presentation_url=f"{PRESENTATIONS_BASE}/good/", language="")
    ]
    for name in ("missing", "link", "file", "empty", "linked", "fifo", "directory"):
        response = client.get(f"/projects/{name}")
        assert response.status_code == 404 and response.json() == {"detail": "Проект не найден"}


def test_invalid_names(client: TestClient) -> None:
    reader = Mock()
    for name in (".", "..", "a/b", "a\\b", "a\0b", ""):
        with pytest.raises(ClientError):
            asyncio.run(ProjectsService(reader, PRESENTATIONS_BASE).get_project(name))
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
        (
            [],
            {},
            dict(CARD, changes=None),
            dict(CARD, changes=[{}]),
            dict(CARD, changes=["not-dict"]),
            dict(CARD, changes="invalid"),
            {k: v for k, v in CARD.items() if k != "created_at"},
            {k: v for k, v in CARD.items() if k != "updated_at"},
            dict(CARD, created_at="2026-12-18T10:00:00"),
            dict(CARD, created_at="2026-12-18"),
            dict(CARD, created_at="01.01"),
            dict(CARD, created_at="1700000000"),
            dict(CARD, created_at=1700000000),
            dict(CARD, created_at=None),
            dict(CARD, updated_at="2026-12-18T10:00:00"),
            dict(CARD, changes=[{"dt": "2026-12-18T10:00:00", "description": "Без зоны"}]),
            dict(CARD, changes=[{"dt": "01.01", "description": "Числовая строка"}]),
        )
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
            dict(BASE_CARD, project_name="good", presentation_url=f"{PRESENTATIONS_BASE}/good/", language="")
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
        "/projects/{project_name}/access-sessions",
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

    list_params = {
        param["name"]: param
        for param in schema["paths"]["/projects"]["get"]["parameters"]
        if param.get("in") == "query"
    }
    assert set(list_params) == {"folder_id", "language", "name", "description", "sort_by", "sort_dir"}
    assert list_params["folder_id"]["schema"]["anyOf"][0] == {"type": "string", "format": "uuid"}
    for param in list_params.values():
        assert re.search("[А-Яа-яЁё]", param.get("description", "")), param["name"]

    assert components["ProjectCard"]["properties"]["created_at"]["format"] == "date-time"
    assert components["ProjectCard"]["properties"]["updated_at"]["format"] == "date-time"
    assert components["ProjectChange"]["properties"]["dt"]["format"] == "date-time"
    assert set(components["ProjectLanguage"]["enum"]) == {"", "EN", "CN"}
    assert set(components["ProjectSortBy"]["enum"]) == {"language", "name", "description"}
    assert set(components["SortDir"]["enum"]) == {"asc", "desc"}


def test_dates_normalized_to_utc_z(client: TestClient, tmp_path: Path) -> None:
    write_project(
        tmp_path / "tz_project",
        dict(
            BASE_CARD,
            created_at="2026-12-18T13:00:00+03:00",
            updated_at="2026-12-18T05:30:00-05:00",
            changes=[
                {"dt": "2026-12-18T15:45:00+03:00", "description": "Позже"},
                {"dt": "2026-12-18T08:00:00Z", "description": "Раньше"},
            ],
        ),
    )
    listing = client.get("/projects")
    assert listing.status_code == 200
    card = listing.json()[0]
    assert card["created_at"] == "2026-12-18T10:00:00Z"
    assert card["updated_at"] == "2026-12-18T10:30:00Z"

    detail = client.get("/projects/tz_project")
    assert detail.status_code == 200
    body = detail.json()
    assert body["created_at"] == "2026-12-18T10:00:00Z"
    assert body["updated_at"] == "2026-12-18T10:30:00Z"
    assert [c["dt"] for c in body["changes"]] == ["2026-12-18T12:45:00Z", "2026-12-18T08:00:00Z"]


def test_language_detection_and_override(client: TestClient, tmp_path: Path) -> None:
    cases = {
        "eng_lower": "EN",
        "ENG_upper": "EN",
        "cn_lower": "CN",
        "Cn_mixed": "CN",
        "en_short": "",
        "other": "",
    }
    for folder, expected_lang in cases.items():
        write_project(tmp_path / folder, dict(BASE_CARD, language="RU" if expected_lang else "EN"))

    listing = client.get("/projects")
    assert listing.status_code == 200
    by_name = {item["project_name"]: item["language"] for item in listing.json()}
    assert by_name == cases

    for folder, expected_lang in cases.items():
        detail = client.get(f"/projects/{folder}")
        assert detail.status_code == 200
        assert detail.json()["language"] == expected_lang


def test_filter_and_sort(client: TestClient, tmp_path: Path) -> None:
    items = [
        ("eng_02", "Beta Kitchen", "Игры с детьми"),
        ("eng_01", "alpha kitchen", "Диалоги"),
        ("cn_02", "Alpha tea", "игровая практика"),
        ("cn_01", "Gamma", "Разбор текста"),
        ("misc_02", "Alpha room", "Пустое"),
        ("misc_01", "Delta", "Игры и тесты"),
    ]
    for folder, title, desc in items:
        write_project(tmp_path / folder, dict(BASE_CARD, name=title, description=desc))

    # Без параметров — project_name ASC.
    default_names = [p["project_name"] for p in client.get("/projects").json()]
    assert default_names == sorted(folder for folder, _, _ in items)

    # Повторяемый language (логика ИЛИ), включая пустую строку.
    lang_filtered = [p["project_name"] for p in client.get("/projects?language=&language=EN").json()]
    assert lang_filtered == ["eng_01", "eng_02", "misc_01", "misc_02"]

    only_undefined = [p["project_name"] for p in client.get("/projects?language=").json()]
    assert only_undefined == ["misc_01", "misc_02"]

    # Регулярки name и description (логика И, регистронезависимо).
    regex_filtered = [p["project_name"] for p in client.get("/projects?name=kitchen$&description=игр").json()]
    assert regex_filtered == ["eng_02"]

    # Пустые и пробельные фильтры игнорируются.
    blank_filtered = [p["project_name"] for p in client.get("/projects?name=%20%20&description=").json()]
    assert blank_filtered == default_names

    # Сортировка по языку: EN (Английский), CN (Китайский), "" (Не определено), tie-breaker project_name ASC.
    lang_asc = [p["project_name"] for p in client.get("/projects?sort_by=language&sort_dir=asc").json()]
    assert lang_asc == ["eng_01", "eng_02", "cn_01", "cn_02", "misc_01", "misc_02"]

    lang_desc = [p["project_name"] for p in client.get("/projects?sort_by=language&sort_dir=desc").json()]
    assert lang_desc == ["misc_01", "misc_02", "cn_01", "cn_02", "eng_01", "eng_02"]

    # Сортировка по name без учёта регистра; sort_by без sort_dir -> asc.
    name_asc = [p["project_name"] for p in client.get("/projects?sort_by=name").json()]
    assert name_asc == ["eng_01", "misc_02", "cn_02", "eng_02", "misc_01", "cn_01"]

    name_desc = [p["project_name"] for p in client.get("/projects?sort_by=name&sort_dir=desc").json()]
    assert name_desc == ["cn_01", "misc_01", "eng_02", "cn_02", "misc_02", "eng_01"]

    # Сортировка по description с tie-breaker project_name ASC при совпадении casefold.
    write_project(tmp_path / "z_tie", dict(BASE_CARD, name="Tie", description="same"))
    write_project(tmp_path / "a_tie", dict(BASE_CARD, name="Tie", description="SAME"))
    desc_sorted = [
        p["project_name"] for p in client.get("/projects?description=^same$&sort_by=description&sort_dir=desc").json()
    ]
    assert desc_sorted == ["a_tie", "z_tie"]


@pytest.mark.parametrize(
    "query",
    [
        "language=RU",
        "language=en",
        "name=[abc",
        "description=(unclosed",
        f"name={'a' * 201}",
        f"description={'b' * 201}",
        "sort_by=created_at",
        "sort_dir=up",
        "sort_dir=desc",
    ],
)
def test_invalid_query_params_return_400_without_reading(client: TestClient, query: str) -> None:
    with patch.object(FileProjectsReader, "names", side_effect=AssertionError("не должен вызываться")):
        response = client.get(f"/projects?{query}")
    assert response.status_code == 400
    body = response.json()
    assert set(body) == {"detail"}
    assert isinstance(body["detail"], str) and body["detail"]
