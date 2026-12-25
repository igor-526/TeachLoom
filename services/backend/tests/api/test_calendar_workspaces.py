import re
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import SecretStr

from api.calendar_events import router as calendar_events_router
from api.calendar_workspaces import router as calendar_workspaces_router
from api.user_settings import router as user_settings_router
from core.entities import CALENDAR_EVENT_STATUSES_KEY, UserSetting
from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreateRequest,
    CalendarEventDeleteResponse,
    CalendarEventDetailsRequest,
    CalendarEventStatusRequest,
    CalendarEventTimeRequest,
    CalendarStatus,
    CalendarStatusColor,
    CalendarStatusRemoveRequest,
    CalendarStatusSettings,
    CalendarStatusWriteRequest,
    CalendarWorkspaceCard,
    CalendarWorkspaceDeleteResponse,
    CalendarWorkspaceWriteRequest,
)
from core.services.calendar_workspace_service import MAIN_WORKSPACE_ID
from depends.repositories import (
    get_calendar_event_repository,
    get_calendar_workspace_repository,
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
    get_user_setting_repository,
)
from depends.services import (
    get_calendar_event_create_service,
    get_calendar_event_list_service,
    get_calendar_event_service,
    get_calendar_event_status_service,
    get_calendar_event_time_service,
    get_calendar_status_remove_service,
    get_calendar_status_settings_service,
    get_calendar_workspace_delete_service,
    get_calendar_workspace_service,
)
from main import app
from settings import auth_settings, settings
from tests.api.test_folders import _dependency_calls
from tests.api.test_students import ERROR_SCHEMA, TEST_PASSWORD, _failing_session_override
from tests.calendar_fakes import CalendarStore, calendar_event_repository, calendar_workspace_repository
from tests.student_fakes import student_group_member_repository, student_group_repository, student_repository
from utils.database import get_session
from utils.security import hash_password

TEST_SECRET = "calendar-api-test-secret-value-32b!"
REPOSITORY_FACTORIES = (
    get_calendar_workspace_repository,
    get_calendar_event_repository,
    get_user_setting_repository,
    get_student_repository,
    get_student_group_repository,
    get_student_group_member_repository,
)
START = datetime(2026, 12, 22, 7, 0, tzinfo=UTC)
MAIN_CARD = {"id": str(MAIN_WORKSPACE_ID), "name": "Основной", "is_main": True}


def override_calendar_repositories(monkeypatch: pytest.MonkeyPatch) -> CalendarStore:
    """Подменяет репозитории расписания и учеников фейками; основной воркспейс уже «сидирован»."""
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))
    calendar = CalendarStore()
    calendar.add_main()
    students = calendar.students
    app.dependency_overrides[get_calendar_workspace_repository] = lambda: calendar_workspace_repository(calendar)
    settings_repo = AsyncMock()
    settings_repo.get_by_key.return_value = UserSetting(key=CALENDAR_EVENT_STATUSES_KEY, value=[])
    app.dependency_overrides[get_user_setting_repository] = lambda: settings_repo
    app.dependency_overrides[get_calendar_event_repository] = lambda: calendar_event_repository(calendar)
    app.dependency_overrides[get_student_repository] = lambda: student_repository(students)
    app.dependency_overrides[get_student_group_repository] = lambda: student_group_repository(students)
    app.dependency_overrides[get_student_group_member_repository] = lambda: student_group_member_repository(students)
    return calendar


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> CalendarStore:
    return override_calendar_repositories(monkeypatch)


@pytest.fixture
def client(store: CalendarStore) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


def assert_error(response: Any, status: int, detail: str | None = None) -> None:
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body) == {"detail"} and isinstance(body["detail"], str) and body["detail"]
    if detail is not None:
        assert body["detail"] == detail


def test_workspace_lifecycle(client: TestClient, store: CalendarStore) -> None:
    assert client.get("/calendar-workspaces").json() == [MAIN_CARD]

    created = client.post("/calendar-workspaces", json={"name": " Школа "})
    assert created.status_code == 200, created.text
    card = created.json()
    assert set(card) == {"id", "name", "is_main"} and (card["name"], card["is_main"]) == ("Школа", False)
    client.post("/calendar-workspaces", json={"name": "Ёлка"})
    assert [item["name"] for item in client.get("/calendar-workspaces").json()] == ["Основной", "Ёлка", "Школа"]

    renamed = client.post(f"/calendar-workspaces/{card['id']}", json={"name": "ШКОЛА"})
    assert renamed.status_code == 200 and renamed.json() == {**card, "name": "ШКОЛА"}

    student_id = store.students.add_student("Иванов", "Иван").id
    workspace = store.workspaces[UUID(card["id"])]
    own = [
        store.add_event(
            workspace, START + timedelta(days=day), START + timedelta(days=day, hours=1), student_id=student_id
        )
        for day in range(3)
    ]
    main = store.add_event(
        store.workspaces[MAIN_WORKSPACE_ID], START, START + timedelta(hours=1), student_id=student_id
    )

    deleted = client.delete(f"/calendar-workspaces/{card['id']}")
    assert deleted.status_code == 200 and deleted.json() == {"status": "ok"}
    assert store.workspaces[workspace.id].is_deleted and store.workspaces[workspace.id].deleted_at is not None
    assert all(store.events[event.id].is_deleted for event in own) and not store.events[main.id].is_deleted
    assert [item["name"] for item in client.get("/calendar-workspaces").json()] == ["Основной", "Ёлка"]

    assert_error(client.delete(f"/calendar-workspaces/{card['id']}"), 404, "Воркспейс не найден")
    assert_error(client.post(f"/calendar-workspaces/{card['id']}", json={"name": "Новая"}), 404, "Воркспейс не найден")
    assert client.post("/calendar-workspaces", json={"name": "Школа"}).status_code == 200


def test_workspace_errors(client: TestClient, store: CalendarStore) -> None:
    existing = client.post("/calendar-workspaces", json={"name": "Школа"}).json()
    assert_error(
        client.post("/calendar-workspaces", json={"name": "школа"}), 400, "Воркспейс с таким наименованием уже есть"
    )
    assert_error(
        client.post("/calendar-workspaces", json={"name": "основной"}), 400, "Воркспейс с таким наименованием уже есть"
    )
    assert_error(
        client.post(f"/calendar-workspaces/{existing['id']}", json={"name": "Основной"}),
        400,
        "Воркспейс с таким наименованием уже есть",
    )
    for name in ("   ", "я" * 101):
        assert_error(
            client.post("/calendar-workspaces", json={"name": name}),
            400,
            "Наименование воркспейса должно содержать от 1 до 100 символов без пробелов по краям",
        )
    assert_error(client.post("/calendar-workspaces", json={}), 400, "Проверьте параметры запроса")
    assert_error(client.post(f"/calendar-workspaces/{uuid4()}", json={"name": "Г"}), 404, "Воркспейс не найден")
    assert_error(client.delete(f"/calendar-workspaces/{uuid4()}"), 404, "Воркспейс не найден")
    assert_error(client.delete("/calendar-workspaces/not-a-uuid"), 400, "Проверьте параметры запроса")
    for method in ("put", "patch"):
        assert_error(client.request(method, f"/calendar-workspaces/{existing['id']}", json={"name": "Г"}), 400)
    assert sorted(workspace.name for workspace in store.workspaces.values()) == ["Основной", "Школа"]


@pytest.mark.parametrize("name", ["Основной", "Главный", " "])
def test_main_workspace_is_protected(client: TestClient, store: CalendarStore, name: str) -> None:
    student_id = store.students.add_student("Иванов", "Иван").id
    event = store.add_event(
        store.workspaces[MAIN_WORKSPACE_ID], START, START + timedelta(hours=1), student_id=student_id
    )
    assert_error(
        client.post(f"/calendar-workspaces/{MAIN_WORKSPACE_ID}", json={"name": name}),
        400,
        "Основной воркспейс нельзя переименовать",
    )
    assert_error(client.delete(f"/calendar-workspaces/{MAIN_WORKSPACE_ID}"), 400, "Основной воркспейс нельзя удалить")
    assert client.get("/calendar-workspaces").json() == [MAIN_CARD]
    assert not store.events[event.id].is_deleted and store.calls == ["workspaces.list_active"]


def test_calendar_routes_require_auth(monkeypatch: pytest.MonkeyPatch, store: CalendarStore) -> None:
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(TEST_PASSWORD, rounds=1_000)))
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    for factory in REPOSITORY_FACTORIES:
        app.dependency_overrides.pop(factory, None)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)
    workspace_id, event_id = uuid4(), uuid4()
    times = {"starts_at": "2026-12-22T10:00:00+03:00", "ends_at": "2026-12-22T11:00:00+03:00"}
    for method, path, payload in (
        ("get", "/calendar-workspaces", None),
        ("post", "/calendar-workspaces", {"name": "Г"}),
        ("post", f"/calendar-workspaces/{workspace_id}", {"name": "Г"}),
        ("delete", f"/calendar-workspaces/{workspace_id}", None),
        ("get", f"/calendar-workspaces/{workspace_id}/events?from=2026-12-21T00:00:00Z&to=2026-12-28T00:00:00Z", None),
        ("post", f"/calendar-workspaces/{workspace_id}/events", {"student_id": str(uuid4()), **times}),
        ("post", f"/calendar-events/{event_id}/time", times),
        ("get", "/user-settings/calendar-statuses", None),
        ("post", f"/user-settings/{uuid4()}/calendar-statuses", {"name": "test", "color": "red"}),
        ("post", f"/user-settings/{uuid4()}/calendar-statuses/order", {"ids": []}),
        ("post", f"/user-settings/{uuid4()}/calendar-statuses/remove", {"id": str(uuid4())}),
        ("post", f"/calendar-events/{event_id}/status", {"status_id": None}),
        ("post", f"/calendar-events/{event_id}/details", {"status_id": None, "comment": None}),
        ("delete", f"/calendar-events/{event_id}", None),
    ):
        response = client.request(method, path, json=payload)
        assert_error(response, 401)
        assert response.headers["cache-control"] == "no-store"


def test_calendar_openapi_contract() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    paths = {
        path: item
        for path, item in schema["paths"].items()
        if path.startswith(("/calendar-workspaces", "/calendar-events", "/user-settings"))
    }
    assert {path: set(item) for path, item in paths.items()} == {
        "/calendar-workspaces": {"get", "post"},
        "/calendar-workspaces/{workspace_id}": {"post", "delete"},
        "/calendar-workspaces/{workspace_id}/events": {"get", "post"},
        "/calendar-events/{event_id}/time": {"post"},
        "/user-settings/calendar-statuses": {"get"},
        "/user-settings/{setting_id}/calendar-statuses": {"post"},
        "/user-settings/{setting_id}/calendar-statuses/order": {"post"},
        "/user-settings/{setting_id}/calendar-statuses/remove": {"post"},
        "/calendar-events/{event_id}/status": {"post"},
        "/calendar-events/{event_id}/details": {"post"},
        "/calendar-events/{event_id}": {"delete"},
    }
    for item in paths.values():
        for operation in item.values():
            responses = operation["responses"]
            assert set(responses) == {"200", "400", "401", "404", "500"}
            for code in ("400", "401", "404", "500"):
                assert responses[code]["content"]["application/json"]["schema"] == ERROR_SCHEMA
            for param in operation.get("parameters", []):
                if param["in"] == "cookie":
                    continue
                assert re.search("[А-Яа-яЁё]", param.get("description", "")), param["name"]
    query = {
        param["name"]: param
        for param in paths["/calendar-workspaces/{workspace_id}/events"]["get"]["parameters"]
        if param["in"] == "query"
    }
    assert set(query) == {"from", "to"} and all(param["required"] for param in query.values())
    components = schema["components"]["schemas"]
    for dto in (
        CalendarWorkspaceCard,
        CalendarWorkspaceWriteRequest,
        CalendarWorkspaceDeleteResponse,
        CalendarEventCard,
        CalendarEventCreateRequest,
        CalendarEventTimeRequest,
        CalendarEventStatusRequest,
        CalendarEventDetailsRequest,
        CalendarStatus,
        CalendarStatusColor,
        CalendarStatusSettings,
        CalendarStatusWriteRequest,
        CalendarStatusRemoveRequest,
        CalendarEventDeleteResponse,
    ):
        public = components[dto.__name__]
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in public["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"


def test_calendar_route_dependencies_are_per_operation() -> None:
    routes = {
        (route.path, method): _dependency_calls(route.dependant)
        for route in [*calendar_workspaces_router.routes, *calendar_events_router.routes, *user_settings_router.routes]
        if isinstance(route, APIRoute)
        for method in route.methods or set()
    }
    expected = {
        ("/calendar-workspaces", "GET"): (get_calendar_workspace_service, {get_calendar_workspace_repository}),
        ("/calendar-workspaces", "POST"): (get_calendar_workspace_service, {get_calendar_workspace_repository}),
        ("/calendar-workspaces/{workspace_id}", "POST"): (
            get_calendar_workspace_service,
            {get_calendar_workspace_repository},
        ),
        ("/calendar-workspaces/{workspace_id}", "DELETE"): (
            get_calendar_workspace_delete_service,
            {get_calendar_workspace_repository, get_calendar_event_repository},
        ),
        ("/calendar-workspaces/{workspace_id}/events", "GET"): (
            get_calendar_event_list_service,
            {get_calendar_event_repository, get_calendar_workspace_repository},
        ),
        ("/calendar-workspaces/{workspace_id}/events", "POST"): (
            get_calendar_event_create_service,
            {
                get_calendar_event_repository,
                get_calendar_workspace_repository,
                get_student_repository,
                get_student_group_repository,
                get_user_setting_repository,
            },
        ),
        ("/calendar-events/{event_id}/time", "POST"): (
            get_calendar_event_time_service,
            {get_calendar_event_repository, get_calendar_workspace_repository},
        ),
        ("/user-settings/calendar-statuses", "GET"): (
            get_calendar_status_settings_service,
            {get_user_setting_repository},
        ),
        ("/user-settings/{setting_id}/calendar-statuses", "POST"): (
            get_calendar_status_settings_service,
            {get_user_setting_repository},
        ),
        ("/user-settings/{setting_id}/calendar-statuses/order", "POST"): (
            get_calendar_status_settings_service,
            {get_user_setting_repository},
        ),
        ("/user-settings/{setting_id}/calendar-statuses/remove", "POST"): (
            get_calendar_status_remove_service,
            {get_user_setting_repository, get_calendar_event_repository},
        ),
        ("/calendar-events/{event_id}/status", "POST"): (
            get_calendar_event_status_service,
            {get_calendar_event_repository, get_calendar_workspace_repository, get_user_setting_repository},
        ),
        ("/calendar-events/{event_id}/details", "POST"): (
            get_calendar_event_status_service,
            {get_calendar_event_repository, get_calendar_workspace_repository, get_user_setting_repository},
        ),
        ("/calendar-events/{event_id}", "DELETE"): (get_calendar_event_service, {get_calendar_event_repository}),
    }
    assert set(routes) == set(expected)
    for key, (service_factory, repositories) in expected.items():
        calls = routes[key]
        assert service_factory in calls, key
        assert {call for call in calls if call in REPOSITORY_FACTORIES} == repositories, key
