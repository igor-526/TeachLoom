import re
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy.exc import IntegrityError

from api.calendar_template_events import router as calendar_template_events_router
from api.calendar_template_weeks import router as calendar_template_weeks_router
from api.calendar_templates import router as calendar_templates_router
from core.entities import CalendarWorkspace
from core.schemas.api import (
    CalendarTemplateApplyRequest,
    CalendarTemplateApplyResponse,
    CalendarTemplateCard,
    CalendarTemplateCreateRequest,
    CalendarTemplateDeleteResponse,
    CalendarTemplateEventCard,
    CalendarTemplateEventCreateRequest,
    CalendarTemplateEventDeleteResponse,
    CalendarTemplateEventTimeRequest,
    CalendarTemplateRenameRequest,
    CalendarTemplateWeekCard,
    CalendarTemplateWeekStatusResponse,
    CalendarTemplateWeekSwapRequest,
)
from depends.repositories import (
    get_calendar_event_repository,
    get_calendar_template_event_repository,
    get_calendar_template_repository,
    get_calendar_template_week_repository,
    get_calendar_workspace_repository,
    get_student_group_repository,
    get_student_repository,
)
from depends.services import (
    get_calendar_template_apply_service,
    get_calendar_template_create_service,
    get_calendar_template_event_create_service,
    get_calendar_template_event_list_service,
    get_calendar_template_event_service,
    get_calendar_template_service,
    get_calendar_template_week_content_service,
    get_calendar_template_week_service,
)
from main import app
from settings import auth_settings
from tests.api.test_calendar_workspaces import (
    REPOSITORY_FACTORIES as CALENDAR_REPOSITORY_FACTORIES,
)
from tests.api.test_calendar_workspaces import (
    TEST_SECRET,
    assert_error,
    override_calendar_repositories,
)
from tests.api.test_folders import _dependency_calls
from tests.api.test_students import ERROR_SCHEMA, TEST_PASSWORD, _failing_session_override
from tests.calendar_template_fakes import (
    FakeCalendarTemplateEventRepository,
    TemplatesStore,
    calendar_template_event_repository,
    calendar_template_repository,
    calendar_template_week_repository,
)
from utils.database import get_session
from utils.security import hash_password

TEMPLATE_FACTORIES = (
    get_calendar_template_repository,
    get_calendar_template_week_repository,
    get_calendar_template_event_repository,
)
REPOSITORY_FACTORIES = (*CALENDAR_REPOSITORY_FACTORIES, *TEMPLATE_FACTORIES)
APPLY = {"start_week": "2027-01-11", "weeks_count": 5, "timezone": "Europe/Moscow"}


def override_template_repositories(monkeypatch: pytest.MonkeyPatch) -> TemplatesStore:
    """Подменяет репозитории расписания, учеников и шаблонов фейками с общим хранилищем."""
    store = TemplatesStore(override_calendar_repositories(monkeypatch))
    app.dependency_overrides[get_calendar_template_repository] = lambda: calendar_template_repository(store)
    app.dependency_overrides[get_calendar_template_week_repository] = lambda: calendar_template_week_repository(store)
    app.dependency_overrides[get_calendar_template_event_repository] = lambda: calendar_template_event_repository(
        store
    )
    return store


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> TemplatesStore:
    return override_template_repositories(monkeypatch)


@pytest.fixture
def client(store: TemplatesStore) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def workspace(store: TemplatesStore) -> CalendarWorkspace:
    return store.calendar.add_workspace("Школа")


def _ok(response: Any) -> Any:
    assert response.status_code == 200, response.text
    return response.json()


def _weeks(client: TestClient, template_id: str) -> list[dict[str, Any]]:
    return _ok(client.get(f"/calendar-templates/{template_id}/weeks"))


def _add_event(client: TestClient, week_id: str, **body: Any) -> Any:
    return client.post(f"/calendar-template-weeks/{week_id}/events", json=body)


def test_template_lifecycle(client: TestClient, store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    assert _ok(client.get("/calendar-templates")) == []
    card = _ok(client.post("/calendar-templates", json={"name": " Четверть ", "weeks_count": 2}))
    assert set(card) == {"id", "name"} and card["name"] == "Четверть"
    default = _ok(client.post("/calendar-templates", json={"name": "Ёлка"}))
    assert len(_weeks(client, default["id"])) == 1
    assert [item["name"] for item in _ok(client.get("/calendar-templates"))] == ["Ёлка", "Четверть"]

    first, second = _weeks(client, card["id"])
    assert set(first) == {"id", "template_id", "position"}
    assert (first["template_id"], first["position"], second["position"]) == (card["id"], 1, 2)
    third = _ok(client.post(f"/calendar-templates/{card['id']}/weeks"))
    assert third["position"] == 3

    student_id = str(store.students.add_student("Иванов", "Иван").id)
    group_id = str(store.students.add_group("Английский").id)
    event = _ok(_add_event(client, first["id"], student_id=student_id, weekday=1, start_minute=600, end_minute=660))
    assert set(event) == {"id", "week_id", "student_id", "group_id", "weekday", "start_minute", "end_minute"}
    assert (event["week_id"], event["student_id"], event["group_id"]) == (first["id"], student_id, None)
    _ok(_add_event(client, second["id"], group_id=group_id, weekday=3, start_minute=720, end_minute=780))
    moved = _ok(
        client.post(
            f"/calendar-template-events/{event['id']}/time",
            json={"weekday": 2, "start_minute": 630, "end_minute": 690},
        )
    )
    assert moved == {**event, "weekday": 2, "start_minute": 630, "end_minute": 690}
    assert _ok(client.get(f"/calendar-template-weeks/{first['id']}/events")) == [moved]

    copy = _ok(client.post(f"/calendar-template-weeks/{first['id']}/duplicate"))
    assert [item["id"] for item in _weeks(client, card["id"])] == [first["id"], copy["id"], second["id"], third["id"]]
    [copied] = _ok(client.get(f"/calendar-template-weeks/{copy['id']}/events"))
    assert copied["id"] != moved["id"] and {**copied, "id": moved["id"], "week_id": first["id"]} == moved

    ok = {"status": "ok"}
    assert _ok(client.post(f"/calendar-template-weeks/{first['id']}/swap", json={"other_week_id": third["id"]})) == ok
    assert [item["id"] for item in _weeks(client, card["id"])] == [third["id"], copy["id"], second["id"], first["id"]]
    assert _ok(client.post(f"/calendar-template-weeks/{copy['id']}/clear")) == ok
    assert _ok(client.get(f"/calendar-template-weeks/{copy['id']}/events")) == []
    assert _ok(client.delete(f"/calendar-template-weeks/{third['id']}")) == ok
    assert [(item["id"], item["position"]) for item in _weeks(client, card["id"])] == [
        (copy["id"], 1),
        (second["id"], 2),
        (first["id"], 3),
    ]
    assert _ok(client.delete(f"/calendar-template-events/{moved['id']}")) == ok
    assert _ok(client.get(f"/calendar-template-weeks/{first['id']}/events")) == []

    renamed = _ok(client.post(f"/calendar-templates/{card['id']}", json={"name": "Осень"}))
    assert renamed == {**card, "name": "Осень"}
    applied = _ok(
        client.post(f"/calendar-templates/{card['id']}/apply", json={**APPLY, "workspace_id": str(workspace.id)})
    )
    # Цикл: пустая, группа в среду, пустая — за 5 недель неделя с занятием попадает дважды.
    assert applied == {"created_events": 2, "skipped_weeks": 0}
    created = list(store.calendar.events.values())
    assert all(event.status_id is None and event.comment is None for event in created)

    assert _ok(client.delete(f"/calendar-templates/{card['id']}")) == ok
    assert [item["id"] for item in _ok(client.get("/calendar-templates"))] == [default["id"]]
    assert list(store.calendar.events.values()) == created and len(store.events) == 0
    assert_error(client.delete(f"/calendar-templates/{card['id']}"), 404, "Шаблон не найден")


def test_apply_task_example(client: TestClient, store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    student = store.students.add_student("Иванов", "Иван")
    group = store.students.add_group("Английский")
    template, (a, b) = store.add_template("Четверть", weeks=2)
    store.add_event(a, 1, 600, 660, student_id=student.id)
    store.add_event(b, 3, 720, 780, group_id=group.id)
    store.calendar.add_event(
        workspace,
        datetime(2027, 1, 20, 12, tzinfo=UTC),
        datetime(2027, 1, 20, 13, tzinfo=UTC),
        student_id=student.id,
    )
    url = f"/calendar-templates/{template.id}/apply"
    body = {**APPLY, "workspace_id": str(workspace.id)}
    assert _ok(client.post(url, json=body)) == {"created_events": 4, "skipped_weeks": 1}
    events = _ok(
        client.get(
            f"/calendar-workspaces/{workspace.id}/events",
            params={"from": "2027-01-11T00:00:00+03:00", "to": "2027-02-22T00:00:00+03:00"},
        )
    )
    assert [item["starts_at"] for item in events] == [
        "2027-01-11T07:00:00Z",
        "2027-01-20T12:00:00Z",
        "2027-01-25T07:00:00Z",
        "2027-02-03T09:00:00Z",
        "2027-02-08T07:00:00Z",
    ]
    assert _ok(client.post(url, json=body)) == {"created_events": 0, "skipped_weeks": 5}
    assert len(store.calendar.events) == 5


def test_template_errors(client: TestClient, store: TemplatesStore, workspace: CalendarWorkspace) -> None:
    card = _ok(client.post("/calendar-templates", json={"name": "Четверть"}))
    [week] = _weeks(client, card["id"])
    duplicate = "Шаблон с таким наименованием уже есть"
    assert_error(client.post("/calendar-templates", json={"name": "ЧЕТВЕРТЬ"}), 400, duplicate)
    for name in ("   ", "я" * 101):
        assert_error(
            client.post("/calendar-templates", json={"name": name}),
            400,
            "Наименование шаблона должно содержать от 1 до 100 символов без пробелов по краям",
        )
    for count in (0, 53):
        assert_error(
            client.post("/calendar-templates", json={"name": "Новый", "weeks_count": count}),
            400,
            "Число недель шаблона должно быть от 1 до 52",
        )
    for invalid in ({}, {"name": "Новый", "weeks_count": "много"}):
        assert_error(client.post("/calendar-templates", json=invalid), 400, "Проверьте параметры запроса")
    missing = str(uuid4())
    not_found = "Шаблон не найден"
    assert_error(client.post(f"/calendar-templates/{missing}", json={"name": "Новый"}), 404, not_found)
    assert_error(client.get(f"/calendar-templates/{missing}/weeks"), 404, not_found)
    assert_error(client.post(f"/calendar-templates/{missing}/weeks"), 404, not_found)
    body = {**APPLY, "workspace_id": str(workspace.id)}
    assert_error(client.post(f"/calendar-templates/{missing}/apply", json=body), 404, not_found)
    assert_error(
        client.post(f"/calendar-templates/{card['id']}/apply", json={**body, "workspace_id": missing}),
        404,
        "Воркспейс не найден",
    )
    for change, detail in (
        ({"start_week": "2027-01-12"}, "Первая неделя должна начинаться с понедельника"),
        ({"weeks_count": 53}, "Число недель применения должно быть от 1 до 52"),
        ({"timezone": "Mars/Base"}, "Неизвестный часовой пояс"),
        ({"start_week": "11.01.2027"}, "Проверьте параметры запроса"),
        ({"workspace_id": "основной"}, "Проверьте параметры запроса"),
        ({"start_week": "9999-12-27", "weeks_count": 1}, "Проверьте параметры запроса"),
    ):
        assert_error(client.post(f"/calendar-templates/{card['id']}/apply", json={**body, **change}), 400, detail)
    assert_error(client.post(f"/calendar-templates/{card['id']}/apply", json={}), 400, "Проверьте параметры запроса")

    week_not_found = "Неделя шаблона не найдена"
    for method, path in (
        ("post", f"/calendar-template-weeks/{missing}/duplicate"),
        ("post", f"/calendar-template-weeks/{missing}/clear"),
        ("delete", f"/calendar-template-weeks/{missing}"),
        ("get", f"/calendar-template-weeks/{missing}/events"),
    ):
        assert_error(client.request(method, path), 404, week_not_found)
    assert_error(
        client.post(f"/calendar-template-weeks/{week['id']}/swap", json={"other_week_id": week["id"]}),
        400,
        "Выберите другую неделю для обмена",
    )
    assert_error(
        client.delete(f"/calendar-template-weeks/{week['id']}"), 400, "Нельзя удалить единственную неделю шаблона"
    )
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    times = {"weekday": 1, "start_minute": 600, "end_minute": 660}
    assert_error(_add_event(client, week["id"], **times), 400, "Укажите ученика или группу")
    assert_error(_add_event(client, week["id"], student_id=missing, **times), 400, "Указан несуществующий ученик")
    assert_error(
        _add_event(client, week["id"], student_id=student_id, **{**times, "end_minute": 1441}),
        400,
        "Время занятия шаблона должно быть в пределах суток",
    )
    assert_error(_add_event(client, missing, student_id=student_id, **times), 404, week_not_found)
    assert_error(_add_event(client, week["id"], student_id=student_id), 400, "Проверьте параметры запроса")
    event_not_found = "Занятие шаблона не найдено"
    assert_error(client.post(f"/calendar-template-events/{missing}/time", json=times), 404, event_not_found)
    assert_error(client.delete(f"/calendar-template-events/{missing}"), 404, event_not_found)
    assert_error(client.delete("/calendar-templates/not-a-uuid"), 400, "Проверьте параметры запроса")
    for method in ("put", "patch"):
        for path in (
            f"/calendar-templates/{card['id']}",
            f"/calendar-template-weeks/{week['id']}",
            f"/calendar-template-events/{missing}",
        ):
            assert_error(client.request(method, path, json={"name": "Новый"}), 400)
    assert [item.name for item in store.templates.values()] == ["Четверть"] and store.events == {}
    assert store.calendar.events == {}


def test_template_routes_require_auth(monkeypatch: pytest.MonkeyPatch, store: TemplatesStore) -> None:
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(TEST_PASSWORD, rounds=1_000)))
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    for factory in REPOSITORY_FACTORIES:
        app.dependency_overrides.pop(factory, None)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)
    template_id, week_id, event_id = uuid4(), uuid4(), uuid4()
    times = {"weekday": 1, "start_minute": 600, "end_minute": 660}
    for method, path, payload in (
        ("get", "/calendar-templates", None),
        ("post", "/calendar-templates", {"name": "Ш"}),
        ("post", f"/calendar-templates/{template_id}", {"name": "Ш"}),
        ("delete", f"/calendar-templates/{template_id}", None),
        ("post", f"/calendar-templates/{template_id}/apply", {**APPLY, "workspace_id": str(uuid4())}),
        ("get", f"/calendar-templates/{template_id}/weeks", None),
        ("post", f"/calendar-templates/{template_id}/weeks", None),
        ("post", f"/calendar-template-weeks/{week_id}/duplicate", None),
        ("post", f"/calendar-template-weeks/{week_id}/clear", None),
        ("post", f"/calendar-template-weeks/{week_id}/swap", {"other_week_id": str(uuid4())}),
        ("delete", f"/calendar-template-weeks/{week_id}", None),
        ("get", f"/calendar-template-weeks/{week_id}/events", None),
        ("post", f"/calendar-template-weeks/{week_id}/events", {"student_id": str(uuid4()), **times}),
        ("post", f"/calendar-template-events/{event_id}/time", times),
        ("delete", f"/calendar-template-events/{event_id}", None),
    ):
        response = client.request(method, path, json=payload)
        assert_error(response, 401)
        assert response.headers["cache-control"] == "no-store"


def test_template_openapi_contract() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    paths = {
        path: item
        for path, item in schema["paths"].items()
        if path.startswith(("/calendar-templates", "/calendar-template-weeks", "/calendar-template-events"))
    }
    assert {path: set(item) for path, item in paths.items()} == {
        "/calendar-templates": {"get", "post"},
        "/calendar-templates/{template_id}": {"post", "delete"},
        "/calendar-templates/{template_id}/apply": {"post"},
        "/calendar-templates/{template_id}/weeks": {"get", "post"},
        "/calendar-template-weeks/{week_id}/duplicate": {"post"},
        "/calendar-template-weeks/{week_id}/clear": {"post"},
        "/calendar-template-weeks/{week_id}/swap": {"post"},
        "/calendar-template-weeks/{week_id}": {"delete"},
        "/calendar-template-weeks/{week_id}/events": {"get", "post"},
        "/calendar-template-events/{event_id}/time": {"post"},
        "/calendar-template-events/{event_id}": {"delete"},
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
                assert param["in"] == "path" and param["schema"]["format"] == "uuid", param["name"]
                assert re.search("[А-Яа-яЁё]", param.get("description", "")), param["name"]
    components = schema["components"]["schemas"]
    for dto in (
        CalendarTemplateCard,
        CalendarTemplateCreateRequest,
        CalendarTemplateRenameRequest,
        CalendarTemplateDeleteResponse,
        CalendarTemplateApplyRequest,
        CalendarTemplateApplyResponse,
        CalendarTemplateWeekCard,
        CalendarTemplateWeekSwapRequest,
        CalendarTemplateWeekStatusResponse,
        CalendarTemplateEventCard,
        CalendarTemplateEventCreateRequest,
        CalendarTemplateEventTimeRequest,
        CalendarTemplateEventDeleteResponse,
    ):
        public = components[dto.__name__]
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in public["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"
    apply = components["CalendarTemplateApplyRequest"]["properties"]
    assert (apply["start_week"]["format"], apply["workspace_id"]["format"]) == ("date", "uuid")
    assert set(components["CalendarTemplateApplyResponse"]["properties"]) == {"created_events", "skipped_weeks"}


def test_template_route_dependencies_are_per_operation() -> None:
    routes = {
        (route.path, method): _dependency_calls(route.dependant)
        for route in [
            *calendar_templates_router.routes,
            *calendar_template_weeks_router.routes,
            *calendar_template_events_router.routes,
        ]
        if isinstance(route, APIRoute)
        for method in route.methods or set()
    }
    templates, weeks, events = TEMPLATE_FACTORIES
    week_service = (get_calendar_template_week_service, {templates, weeks})
    week_content = (get_calendar_template_week_content_service, {templates, weeks, events})
    event_service = (get_calendar_template_event_service, {events, weeks, templates})
    expected = {
        ("/calendar-templates", "GET"): (get_calendar_template_service, {templates}),
        ("/calendar-templates", "POST"): (get_calendar_template_create_service, {templates, weeks}),
        ("/calendar-templates/{template_id}", "POST"): (get_calendar_template_service, {templates}),
        ("/calendar-templates/{template_id}", "DELETE"): (get_calendar_template_service, {templates}),
        ("/calendar-templates/{template_id}/apply", "POST"): (
            get_calendar_template_apply_service,
            {
                templates,
                weeks,
                events,
                get_calendar_workspace_repository,
                get_calendar_event_repository,
                get_student_repository,
                get_student_group_repository,
            },
        ),
        ("/calendar-templates/{template_id}/weeks", "GET"): week_service,
        ("/calendar-templates/{template_id}/weeks", "POST"): week_service,
        ("/calendar-template-weeks/{week_id}/duplicate", "POST"): week_content,
        ("/calendar-template-weeks/{week_id}/clear", "POST"): week_content,
        ("/calendar-template-weeks/{week_id}/swap", "POST"): week_service,
        ("/calendar-template-weeks/{week_id}", "DELETE"): week_service,
        ("/calendar-template-weeks/{week_id}/events", "GET"): (
            get_calendar_template_event_list_service,
            {events, weeks},
        ),
        ("/calendar-template-weeks/{week_id}/events", "POST"): (
            get_calendar_template_event_create_service,
            {events, weeks, templates, get_student_repository, get_student_group_repository},
        ),
        ("/calendar-template-events/{event_id}/time", "POST"): event_service,
        ("/calendar-template-events/{event_id}", "DELETE"): event_service,
    }
    assert set(routes) == set(expected)
    for key, (service_factory, repositories) in expected.items():
        calls = routes[key]
        assert service_factory in calls, key
        assert {call for call in calls if call in REPOSITORY_FACTORIES} == repositories, key


def test_unrelated_database_error_is_not_client_error(store: TemplatesStore) -> None:
    class FailingTemplateEventRepository(FakeCalendarTemplateEventRepository):
        async def create(self, entity: Any) -> Any:
            raise IntegrityError(
                "INSERT INTO calendar_template_events",
                {},
                Exception("fk_calendar_template_events_student_id_students"),
            )

    app.dependency_overrides[get_calendar_template_event_repository] = lambda: FailingTemplateEventRepository(store)
    client = TestClient(app, raise_server_exceptions=False)
    _, (week,) = store.add_template("Четверть")
    student_id = str(store.students.add_student("Иванов", "Иван").id)
    response = _add_event(client, str(week.id), student_id=student_id, weekday=1, start_minute=600, end_minute=660)
    assert_error(response, 500, "На сервере произошла ошибка")
    assert "calendar_template_events" not in response.text


def test_week_ids_are_uuid(client: TestClient) -> None:
    assert isinstance(UUID(_ok(client.post("/calendar-templates", json={"name": "Цикл"}))["id"]), UUID)
