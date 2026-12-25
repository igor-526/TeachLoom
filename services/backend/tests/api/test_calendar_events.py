from typing import Any
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from core.entities import CALENDAR_EVENT_STATUSES_KEY, CalendarWorkspace, UserSetting
from depends.repositories import get_calendar_event_repository, get_user_setting_repository
from main import app
from tests.api.test_calendar_workspaces import assert_error, override_calendar_repositories
from tests.calendar_fakes import CalendarStore, FakeCalendarEventRepository

WEEK = {"from": "2026-12-21T00:00:00+03:00", "to": "2026-12-28T00:00:00+03:00"}
TIMES = {"starts_at": "2026-12-22T10:00:00+03:00", "ends_at": "2026-12-22T11:00:00+03:00"}


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> CalendarStore:
    return override_calendar_repositories(monkeypatch)


@pytest.fixture
def client(store: CalendarStore) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def workspace(store: CalendarStore) -> CalendarWorkspace:
    return store.add_workspace("Школа")


def _events_url(workspace_id: UUID | str) -> str:
    return f"/calendar-workspaces/{workspace_id}/events"


def _create(client: TestClient, workspace_id: UUID | str, **body: Any) -> Any:
    return client.post(_events_url(workspace_id), json={**TIMES, **body})


def test_event_lifecycle(client: TestClient, store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    created = _create(client, workspace.id, student_id=student_id)
    assert created.status_code == 200, created.text
    card = created.json()
    assert card == {
        "id": card["id"],
        "workspace_id": str(workspace.id),
        "student_id": student_id,
        "group_id": None,
        "status_id": None,
        "comment": None,
        "starts_at": "2026-12-22T07:00:00Z",
        "ends_at": "2026-12-22T08:00:00Z",
    }
    assert client.get(_events_url(workspace.id), params=WEEK).json() == [card]

    moved = client.post(
        f"/calendar-events/{card['id']}/time",
        json={"starts_at": "2026-12-24T12:30:00+03:00", "ends_at": "2026-12-24T13:30:00+03:00"},
    )
    assert moved.status_code == 200
    assert moved.json() == {**card, "starts_at": "2026-12-24T09:30:00Z", "ends_at": "2026-12-24T10:30:00Z"}

    deleted = client.delete(f"/calendar-events/{card['id']}")
    assert deleted.status_code == 200 and deleted.json() == {"status": "ok"}
    stored = store.events[UUID(card["id"])]
    assert stored.is_deleted and stored.deleted_at is not None
    assert client.get(_events_url(workspace.id), params=WEEK).json() == []
    assert_error(client.delete(f"/calendar-events/{card['id']}"), 404, "Занятие не найдено")
    assert_error(client.post(f"/calendar-events/{card['id']}/time", json=TIMES), 404, "Занятие не найдено")
    assert store.events[UUID(card["id"])].is_deleted


def test_event_with_group_and_overlap(client: TestClient, store: CalendarStore, workspace: CalendarWorkspace) -> None:
    group_id = str(store.students.add_group("Английский").id)
    first = _create(client, workspace.id, group_id=group_id, student_id=None)
    assert first.status_code == 200 and (first.json()["student_id"], first.json()["group_id"]) == (None, group_id)
    second = _create(client, workspace.id, group_id=group_id, starts_at="2026-12-22T10:30:00+03:00")
    assert second.status_code == 200
    listed = client.get(_events_url(workspace.id), params=WEEK).json()
    assert [item["id"] for item in listed] == [first.json()["id"], second.json()["id"]]


def test_event_create_errors(client: TestClient, store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student = store.students.add_student("Иванов", "Иван")
    group = store.students.add_group("Английский")
    assert_error(_create(client, workspace.id), 400, "Укажите ученика или группу")
    assert_error(
        _create(client, workspace.id, student_id=str(student.id), group_id=str(group.id)),
        400,
        "Укажите ученика или группу",
    )
    sid = str(student.id)
    assert_error(
        _create(client, workspace.id, student_id=sid, starts_at="2026-12-22T10:00:00"),
        400,
        "Укажите время с часовым поясом",
    )
    assert_error(
        _create(client, workspace.id, student_id=sid, ends_at=TIMES["starts_at"]),
        400,
        "Окончание занятия должно быть позже начала",
    )
    assert_error(
        _create(client, workspace.id, student_id=sid, ends_at="2026-12-23T10:01:00+03:00"),
        400,
        "Занятие не может длиться больше 24 часов",
    )
    assert_error(_create(client, workspace.id, student_id=sid, starts_at="вчера"), 400, "Проверьте параметры запроса")
    assert_error(_create(client, workspace.id, student_id="not-a-uuid"), 400, "Проверьте параметры запроса")
    assert_error(_create(client, workspace.id, student_id=str(uuid4())), 400, "Указан несуществующий ученик")
    assert_error(_create(client, workspace.id, group_id=str(uuid4())), 400, "Указана несуществующая группа")
    assert client.delete(f"/students/{student.id}").status_code == 200
    assert client.delete(f"/student-groups/{group.id}").status_code == 200
    assert_error(_create(client, workspace.id, student_id=sid), 400, "Указан несуществующий ученик")
    assert_error(_create(client, workspace.id, group_id=str(group.id)), 400, "Указана несуществующая группа")
    assert_error(_create(client, uuid4(), student_id=sid), 404, "Воркспейс не найден")
    assert_error(_create(client, "not-a-uuid", student_id=sid), 400, "Проверьте параметры запроса")
    assert client.delete(f"/calendar-workspaces/{workspace.id}").status_code == 200
    assert_error(_create(client, workspace.id, student_id=sid), 404, "Воркспейс не найден")
    assert store.events == {}


def test_event_list_range(client: TestClient, store: CalendarStore, workspace: CalendarWorkspace) -> None:
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    crossing = _create(
        client,
        workspace.id,
        student_id=student_id,
        starts_at="2026-12-20T23:00:00+03:00",
        ends_at="2026-12-21T01:00:00+03:00",
    ).json()
    _create(
        client,
        workspace.id,
        student_id=student_id,
        starts_at="2026-12-20T22:00:00+03:00",
        ends_at="2026-12-21T00:00:00+03:00",
    )
    _create(
        client,
        workspace.id,
        student_id=student_id,
        starts_at="2026-12-28T00:00:00+03:00",
        ends_at="2026-12-28T01:00:00+03:00",
    )
    later = _create(client, workspace.id, student_id=student_id).json()
    assert [item["id"] for item in client.get(_events_url(workspace.id), params=WEEK).json()] == [
        crossing["id"],
        later["id"],
    ]

    url = _events_url(workspace.id)
    assert_error(client.get(url, params={"from": WEEK["from"]}), 400, "Проверьте параметры запроса")
    assert_error(client.get(url, params={**WEEK, "to": WEEK["from"]}), 400, "Конец интервала должен быть позже начала")
    assert_error(
        client.get(url, params={**WEEK, "to": "2027-02-01T00:00:01+03:00"}),
        400,
        "Интервал не должен превышать 42 суток",
    )
    assert client.get(url, params={**WEEK, "to": "2027-02-01T00:00:00+03:00"}).status_code == 200
    assert_error(
        client.get(url, params={**WEEK, "from": "2026-12-21T00:00:00"}), 400, "Укажите время с часовым поясом"
    )
    assert_error(client.get(_events_url(uuid4()), params=WEEK), 404, "Воркспейс не найден")
    assert_error(client.get(_events_url("not-a-uuid"), params=WEEK), 400, "Проверьте параметры запроса")


def test_events_of_deleted_student_stay_visible(
    client: TestClient, store: CalendarStore, workspace: CalendarWorkspace
) -> None:
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    card = _create(client, workspace.id, student_id=student_id).json()
    assert client.delete(f"/students/{student_id}").status_code == 200
    assert [item["student_id"] for item in client.get(_events_url(workspace.id), params=WEEK).json()] == [student_id]
    moved = client.post(
        f"/calendar-events/{card['id']}/time",
        json={"starts_at": "2026-12-23T10:00:00+03:00", "ends_at": "2026-12-23T11:00:00+03:00"},
    )
    assert moved.status_code == 200 and moved.json()["student_id"] == student_id


def test_event_time_and_delete_errors(client: TestClient, store: CalendarStore, workspace: CalendarWorkspace) -> None:
    card = _create(client, workspace.id, group_id=str(store.students.add_group("Г").id)).json()
    url = f"/calendar-events/{card['id']}/time"
    assert_error(
        client.post(url, json={**TIMES, "ends_at": TIMES["starts_at"]}),
        400,
        "Окончание занятия должно быть позже начала",
    )
    assert_error(
        client.post(url, json={**TIMES, "starts_at": "2026-12-22T10:00:00"}), 400, "Укажите время с часовым поясом"
    )
    assert_error(client.post(url, json={"starts_at": TIMES["starts_at"]}), 400, "Проверьте параметры запроса")
    assert_error(client.post(f"/calendar-events/{uuid4()}/time", json=TIMES), 404, "Занятие не найдено")
    assert_error(client.delete(f"/calendar-events/{uuid4()}"), 404, "Занятие не найдено")
    assert_error(client.delete("/calendar-events/not-a-uuid"), 400, "Проверьте параметры запроса")
    for method in ("put", "patch"):
        assert_error(client.request(method, f"/calendar-events/{card['id']}", json=TIMES), 400)
    assert client.get(_events_url(workspace.id), params=WEEK).json() == [card]


def test_unrelated_database_error_is_not_client_error(store: CalendarStore, workspace: CalendarWorkspace) -> None:
    class FailingEventRepository(FakeCalendarEventRepository):
        async def create(self, entity: Any) -> Any:
            raise IntegrityError(
                "INSERT INTO calendar_events", {}, Exception("fk_calendar_events_student_id_students")
            )

    app.dependency_overrides[get_calendar_event_repository] = lambda: FailingEventRepository(store)
    client = TestClient(app, raise_server_exceptions=False)
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    response = _create(client, workspace.id, student_id=student_id)
    assert_error(response, 500, "На сервере произошла ошибка")
    assert "calendar_events" not in response.text


def test_event_details_are_atomic_and_preserved(
    client: TestClient, store: CalendarStore, workspace: CalendarWorkspace
) -> None:
    status_id = str(uuid4())
    settings_repo = AsyncMock()
    settings_repo.get_by_key.return_value = UserSetting(
        key=CALENDAR_EVENT_STATUSES_KEY, value=[{"id": status_id, "name": "Готово", "color": "green"}]
    )
    app.dependency_overrides[get_user_setting_repository] = lambda: settings_repo
    group_id = str(store.students.add_group("Г").id)
    comment = "Первая строка\n<b>Вторая</b>"
    created = _create(client, workspace.id, group_id=group_id, status_id=status_id, comment=comment)
    assert created.status_code == 200, created.text
    card = created.json()
    assert (card["status_id"], card["comment"]) == (status_id, comment)
    event_id = card["id"]
    details_url = f"/calendar-events/{event_id}/details"

    long_comment = "😀" * 2046 + "\n"
    body = {"status_id": None, "comment": long_comment}
    updated = client.post(details_url, json=body)
    assert updated.status_code == 200, updated.text
    expected = {**card, **body}
    assert updated.json() == expected
    assert_error(client.post(details_url, json={"comment": None}), 400)
    assert_error(client.post(details_url, json={"status_id": None}), 400)
    assert_error(client.post(details_url, json={"status_id": status_id, "comment": long_comment + "a"}), 400)
    assert_error(client.post(details_url, json={"status_id": str(uuid4()), "comment": "другой"}), 400)
    assert client.get(_events_url(workspace.id), params=WEEK).json() == [expected]

    status_changed = client.post(f"/calendar-events/{event_id}/status", json={"status_id": status_id})
    moved = client.post(f"/calendar-events/{event_id}/time", json=TIMES)
    for response in (status_changed, moved):
        assert response.status_code == 200 and response.json()["comment"] == long_comment

    cleared = client.post(details_url, json={"status_id": status_id, "comment": ""})
    assert cleared.status_code == 200 and cleared.json()["comment"] is None
    assert client.delete(f"/calendar-events/{event_id}").status_code == 200
    assert_error(client.post(details_url, json=body), 404, "Занятие не найдено")
    assert_error(client.post(f"/calendar-events/{uuid4()}/details", json=body), 404, "Занятие не найдено")

    assert_error(_create(client, workspace.id, group_id=group_id, comment="😀" * 2048), 400)
    assert_error(_create(client, workspace.id, group_id=group_id, status_id=str(uuid4())), 400)
    assert_error(_create(client, workspace.id, group_id=group_id, comment="\x00"), 400)
    assert client.get(_events_url(workspace.id), params=WEEK).json() == []
