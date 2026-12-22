from datetime import timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from core.entities import UserSetting
from depends.repositories import get_user_setting_repository
from main import app
from tests.api.test_calendar_events import TIMES
from tests.api.test_calendar_workspaces import START, assert_error, override_calendar_repositories
from tests.calendar_fakes import CalendarStore

GET = "/user-settings/calendar-statuses"
SETTING_ID = uuid4()
WRITE = f"/user-settings/{SETTING_ID}/calendar-statuses"
REMOVE = WRITE + "/remove"
ORDER = WRITE + "/order"
NEW = {"name": " Готово ", "color": "green"}


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> CalendarStore:
    return override_calendar_repositories(monkeypatch)


@pytest.fixture
def repository(store: CalendarStore) -> AsyncMock:
    repo = AsyncMock()
    repo.get_by_key.return_value = UserSetting(id=SETTING_ID, key="calendar.event_statuses", name=None, value=[])
    app.dependency_overrides[get_user_setting_repository] = lambda: repo
    return repo


@pytest.fixture
def client(repository: AsyncMock) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


def test_palette_and_crud(client: TestClient, repository: AsyncMock) -> None:
    card = client.get(GET).json()
    assert card["statuses"] == [] and card["name"] is None
    assert [item["code"] for item in card["palette"]] == ["blue", "green", "red", "orange"]
    assert card["no_status_color"]["code"] == "gray"
    repository.get_by_key.assert_awaited_once_with("calendar.event_statuses", for_update=False)
    [first] = client.post(WRITE, json=NEW).json()["statuses"]
    assert first["name"] == "Готово"
    repository.get_by_key.assert_awaited_with("calendar.event_statuses", for_update=True)
    [_, second] = client.post(WRITE, json={**NEW, "name": "Второй"}).json()["statuses"]
    edit = {**first, "name": "Третий", "color": "red"}
    assert client.post(WRITE, json=edit).json()["statuses"] == [edit, second]
    assert client.get(GET).json()["statuses"] == [edit, second]
    assert client.post(REMOVE, json={"id": first["id"]}).json()["statuses"] == [second]
    assert_error(client.post(REMOVE, json={"id": first["id"]}), 404)
    assert_error(client.post(WRITE, json=edit), 404)
    assert_error(client.post(f"/user-settings/{uuid4()}/calendar-statuses", json=NEW), 404)
    repository.get_by_key.return_value = None
    assert_error(client.get(GET), 404)


@pytest.mark.parametrize(
    "patch", [{"name": " "}, {"name": "x" * 51}, {"name": " Без Статуса "}, {"color": "gray"}, {"color": "#123456"}]
)
def test_validation(client: TestClient, patch: dict[str, str]) -> None:
    [first] = client.post(WRITE, json=NEW).json()["statuses"]
    for payload in (NEW, first):
        assert_error(client.post(WRITE, json={**payload, **patch}), 400)
    assert_error(client.post(WRITE, json={**NEW, "name": "готово"}), 400)
    assert client.get(GET).json()["statuses"] == [first]


def test_assign_move_and_remove(client: TestClient, store: CalendarStore) -> None:
    student = store.students.add_student("Иванов", "Иван")
    events = [
        store.add_event(store.add_workspace(name), START, START + timedelta(hours=1), student_id=student.id)
        for name in ("Первый", "Второй", "Третий")
    ]
    [first] = client.post(WRITE, json=NEW).json()["statuses"]
    body = {"status_id": first["id"]}
    for event in events:
        url = f"/calendar-events/{event.id}/status"
        assert_error(client.post(url, json={}), 400)
        assert_error(client.post(url, json={"status_id": str(uuid4())}), 400)
        for status in (body, {"status_id": None}, body, body):
            assert client.post(url, json=status).json()["status_id"] == status["status_id"]
        assert client.post(f"/calendar-events/{event.id}/time", json=TIMES).json()["status_id"] == first["id"]
    assert client.delete(f"/calendar-events/{events[-1].id}").status_code == 200
    assert_error(client.post(f"/calendar-events/{events[-1].id}/status", json=body), 404)
    assert client.post(REMOVE, json={"id": first["id"]}).json()["statuses"] == []
    assert all(event.status_id is None for event in store.events.values())
    assert store.events[events[-1].id].is_deleted


def test_storage_error(client: TestClient, repository: AsyncMock) -> None:
    repository.update.side_effect = RuntimeError("internal")
    response = client.post(WRITE, json=NEW)
    assert_error(response, 500)
    assert "internal" not in response.text


def test_reorder(client: TestClient, repository: AsyncMock) -> None:
    assert client.post(ORDER, json={"ids": []}).json()["statuses"] == []
    for name in ("Первый", "Второй", "Третий"):
        statuses = client.post(WRITE, json={**NEW, "name": name}).json()["statuses"]
    first, second, third = statuses
    reordered = client.post(ORDER, json={"ids": [third["id"], first["id"], second["id"]]}).json()["statuses"]
    assert reordered == [third, first, second]
    repository.get_by_key.assert_awaited_with("calendar.event_statuses", for_update=True)
    assert client.get(GET).json()["statuses"] == [third, first, second]
    renamed = {**first, "name": "Переименован"}
    added = client.post(WRITE, json=renamed).json()["statuses"]
    assert added == [third, renamed, second]
    fourth = client.post(WRITE, json={**NEW, "name": "Четвёртый"}).json()["statuses"][-1]
    assert client.post(REMOVE, json={"id": renamed["id"]}).json()["statuses"] == [third, second, fourth]

    current = [third["id"], second["id"], fourth["id"]]
    for ids in (current[:2], [*current, str(uuid4())], [*current[:2], str(uuid4())], [*current[:2], current[0]], []):
        assert_error(client.post(ORDER, json={"ids": ids}), 400)
    assert_error(client.post(f"/user-settings/{uuid4()}/calendar-statuses/order", json={"ids": current}), 404)
    assert_error(client.post(ORDER, json={}), 400)
    assert client.get(GET).json()["statuses"] == [third, second, fourth]


def test_former_settings_path_is_gone(client: TestClient) -> None:
    assert_error(client.get("/settings/calendar-statuses"), 404)
    assert_error(client.post(f"/settings/{SETTING_ID}/calendar-statuses", json=NEW), 404)
