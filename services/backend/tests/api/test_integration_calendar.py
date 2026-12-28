from hashlib import sha256
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.entities import CALENDAR_EVENT_STATUSES_KEY, UserSetting
from depends.repositories import get_integration_token_repository, get_user_setting_repository
from main import app
from settings import auth_settings
from tests.api.test_calendar_workspaces import MAIN_CARD, assert_error, override_calendar_repositories
from tests.api.test_integration_token import HEADER, PASSWORD, TokenStore
from tests.calendar_fakes import CalendarStore
from utils.security import hash_password

PREFIX = "/api/integrations"
WORKSPACES = f"{PREFIX}/calendar-workspaces"
STATUSES = f"{PREFIX}/calendar-statuses"
EVENTS = f"{PREFIX}/calendar-events"
TOKEN = "calendar-integration-test-token"
PERIOD = {"from": "2026-12-21T00:00:00+03:00", "to": "2026-12-28T00:00:00+03:00"}
CROSSING_TIME = {"starts_at": "2026-12-20T23:30:00+03:00", "ends_at": "2026-12-21T00:30:00+03:00"}


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> CalendarStore:
    calendar = override_calendar_repositories(monkeypatch)
    tokens = TokenStore()
    tokens.token_hash = sha256(TOKEN.encode()).hexdigest()
    app.dependency_overrides[get_integration_token_repository] = lambda: tokens
    return calendar


@pytest.fixture
def client(store: CalendarStore) -> TestClient:
    return TestClient(app, headers={HEADER: TOKEN})


def _set_statuses(*statuses: dict[str, str]) -> None:
    settings = AsyncMock()
    settings.get_by_key.return_value = UserSetting(
        key=CALENDAR_EVENT_STATUSES_KEY, value=[{**status} for status in statuses]
    )
    app.dependency_overrides[get_user_setting_repository] = lambda: settings


def test_lifecycle(client: TestClient, store: CalendarStore) -> None:
    workspace, target = store.add_workspace("Школа"), store.add_workspace("Дом")
    workspaces = client.get(WORKSPACES)
    assert workspaces.status_code == 200 and workspaces.headers["cache-control"] == "no-store"
    assert workspaces.json() == [
        MAIN_CARD,
        {"id": str(target.id), "name": "Дом", "is_main": False},
        {"id": str(workspace.id), "name": "Школа", "is_main": False},
    ]
    statuses = [
        {"id": str(uuid4()), "name": "Явка", "color": "green"},
        {"id": str(uuid4()), "name": "Отмена", "color": "red"},
    ]
    _set_statuses(*statuses)
    assert client.get(STATUSES).json() == statuses

    student_id = str(store.students.add_student("Иванов", "Иван").id)
    group_id = str(store.students.add_group("Английский").id)
    source = f"{WORKSPACES}/{workspace.id}/events"
    destination = f"{WORKSPACES}/{target.id}/events"
    details = {"status_id": statuses[0]["id"], "comment": "первая строка\nвторая строка"}
    created = client.post(source, json={"student_id": student_id, **CROSSING_TIME, **details})
    assert created.status_code == 200
    card = created.json()
    assert card == {
        "id": card["id"],
        "workspace_id": str(workspace.id),
        "student_id": student_id,
        "group_id": None,
        "starts_at": "2026-12-20T20:30:00Z",
        "ends_at": "2026-12-20T21:30:00Z",
        **details,
    }
    url = f"{EVENTS}/{card['id']}"
    for start, end in (
        ("2026-12-20T23:00:00+03:00", PERIOD["from"]),
        (PERIOD["to"], "2026-12-28T01:00:00+03:00"),
    ):
        assert (
            client.post(source, json={"student_id": student_id, "starts_at": start, "ends_at": end}).status_code == 200
        )
    assert client.get(source, params=PERIOD).json() == [card]
    assert client.get(url).json() == card

    moved = client.post(
        url,
        json={
            "workspace_id": str(target.id),
            "group_id": group_id,
            "starts_at": "2026-12-24T10:00:00+03:00",
            "ends_at": "2026-12-25T07:00:00Z",
        },
    )
    assert moved.status_code == 200
    card.update(
        workspace_id=str(target.id),
        student_id=None,
        group_id=group_id,
        starts_at="2026-12-24T07:00:00Z",
        ends_at="2026-12-25T07:00:00Z",
    )
    assert moved.json() == client.get(url).json() == card
    assert client.get(source, params=PERIOD).json() == []
    assert client.get(destination, params=PERIOD).json() == [card]
    assert client.get(f"/calendar-workspaces/{target.id}/events", params=PERIOD).json() == [card]
    card.update(student_id=student_id, group_id=None)
    assert client.post(url, json={"student_id": student_id}).json() == card

    long_comment = "😀" * 2046 + "\n"
    assert client.post(url, json={"comment": long_comment}).json()["comment"] == long_comment
    assert client.post(url, json={"status_id": None}).json() == {**card, "status_id": None, "comment": long_comment}
    for clear in ("", None):
        assert client.post(url, json={"comment": "заметка"}).status_code == 200
        assert client.post(url, json={"comment": clear}).json() == {**card, "status_id": None, "comment": None}

    assert client.delete(url).json() == {"status": "ok"}
    assert client.get(destination, params=PERIOD).json() == []
    for method in ("GET", "POST", "DELETE"):
        assert_error(client.request(method, url, json={}), 404, "Занятие не найдено")


def test_invalid_change_keeps_whole_card(client: TestClient, store: CalendarStore) -> None:
    source = store.add_workspace("Исходный")
    target = store.add_workspace("Целевой")
    student = store.students.add_student("И", "И")
    group = store.students.add_group("Удалённая группа")
    card = client.post(
        f"{WORKSPACES}/{source.id}/events", json={"student_id": str(student.id), **CROSSING_TIME}
    ).json()
    url = f"{EVENTS}/{card['id']}"
    assert client.delete(f"/student-groups/{group.id}").status_code == 200
    for invalid in (
        {"status_id": str(uuid4())},
        {"student_id": str(student.id), "group_id": str(group.id)},
        {"group_id": str(group.id)},
        {"student_id": None, "group_id": None},
        {"comment": "😀" * 2048},
        {"comment": "\x00"},
        {"starts_at": "2026-12-20T20:00:00"},
        {"starts_at": 1797798600},
        {"ends_at": "2026-12-22T00:30:00+03:00"},
        {"ends_at": None},
        {"workspace_id": None},
    ):
        assert_error(client.post(url, json={"workspace_id": str(target.id), **invalid}), 400)
        assert client.get(url).json() == card
    assert_error(client.post(url, json={"workspace_id": str(uuid4())}), 404, "Воркспейс не найден")
    assert client.post(url, json={}).json() == card
    assert client.delete(f"/students/{student.id}").status_code == 200
    assert client.post(url, json={"comment": "Историческая запись"}).json() == {
        **card,
        "comment": "Историческая запись",
    }
    assert_error(client.post(url, json={"student_id": str(student.id)}), 400, "Указан несуществующий ученик")

    for interval_end in ("2027-02-01T00:00:01+03:00", "2026-12-28T00:00:00", "1798405200"):
        assert_error(client.get(f"{WORKSPACES}/{source.id}/events", params={**PERIOD, "to": interval_end}), 400)


def test_calendar_routes_openapi_and_token(monkeypatch: pytest.MonkeyPatch, store: CalendarStore) -> None:
    paths = {
        WORKSPACES: {"get"},
        STATUSES: {"get"},
        f"{WORKSPACES}/{{workspace_id}}/events": {"get", "post"},
        f"{EVENTS}/{{event_id}}": {"get", "post", "delete"},
    }
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr("integration-calendar-test-secret-key"))
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(PASSWORD, rounds=1000)))
    client = TestClient(app, base_url="https://testserver")
    assert client.post("/auth/login", json={"password": PASSWORD}).status_code == 200
    assert client.cookies.get("access_token")
    schema = client.get("/openapi.json").json()
    assert {
        path: set(operations) for path, operations in schema["paths"].items() if path.startswith(f"{PREFIX}/calendar-")
    } == paths
    for path, methods in paths.items():
        for method in methods:
            operation = schema["paths"][path][method]
            assert set(operation["responses"]) == {"200", "400", "401", "404", "500"}
            assert [parameter["name"] for parameter in operation["parameters"] if parameter["in"] == "header"] == [
                HEADER
            ]
            url = path.format(workspace_id=uuid4(), event_id=uuid4())
            for headers in ({}, {HEADER: "wrong"}):
                response = client.request(method, url, headers=headers)
                assert_error(response, 401, "Недействительный токен интеграции")
                assert response.headers["cache-control"] == "no-store"
    assert store.calls == []


def test_calendar_datetime_preserves_ui_formats_and_rejects_invalid_separator(
    client: TestClient, store: CalendarStore
) -> None:
    workspace = store.add_workspace("Школа")
    student = store.students.add_student("Иванов", "Иван")
    ui_events = f"/calendar-workspaces/{workspace.id}/events"
    integration_events = f"{PREFIX}{ui_events}"
    invalid = "2026-12-28X10:00:00Z"
    bounds = {"from": "2026-12-28t10:00:00z", "to": "2026-12-28 14:00:00+0300"}
    for url in (ui_events, integration_events):
        for start in (invalid, "1798452000"):
            assert_error(client.get(url, params={**bounds, "from": start}), 400)
        assert client.get(url, params=bounds).status_code == 200

    payload = {"student_id": str(student.id), "starts_at": bounds["from"], "ends_at": bounds["to"]}
    assert_error(client.post(ui_events, json={**payload, "starts_at": invalid}), 400)
    created = client.post(ui_events, json=payload)
    assert created.status_code == 200
    card = created.json()
    assert (card["starts_at"], card["ends_at"]) == ("2026-12-28T10:00:00Z", "2026-12-28T11:00:00Z")

    interval = {"starts_at": invalid, "ends_at": bounds["to"]}
    event_url = f"{EVENTS}/{card['id']}"
    assert_error(client.post(f"/calendar-events/{card['id']}/time", json=interval), 400)
    assert_error(client.post(event_url, json=interval), 400)
    assert client.get(event_url).json() == card
