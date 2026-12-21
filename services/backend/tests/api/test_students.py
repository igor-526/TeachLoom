import re
from collections.abc import AsyncGenerator, Callable
from typing import Any
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID, uuid4

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import SecretStr

from api.students import router as students_router
from core.schemas.api import StudentCard, StudentDeleteResponse, StudentDetail, StudentTreeSection, StudentWriteRequest
from depends.repositories import (
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
)
from main import app
from settings import auth_settings, settings
from tests.student_fakes import (
    StudentsStore,
    student_group_member_repository,
    student_group_repository,
    student_repository,
)
from utils.database import get_session
from utils.security import hash_password

TEST_PASSWORD = "teacher-password-123"
TEST_SECRET = "students-api-test-secret-value-32!"
ERROR_SCHEMA = {
    "type": "object",
    "properties": {"detail": {"type": "string"}},
    "required": ["detail"],
    "additionalProperties": False,
}
REPOSITORY_FACTORIES = (get_student_repository, get_student_group_repository, get_student_group_member_repository)


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> StudentsStore:
    monkeypatch.setattr(settings, "debug", False)
    monkeypatch.setattr(auth_settings, "teacher_password_hash", None)
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(""))
    students = StudentsStore()
    app.dependency_overrides[get_student_repository] = lambda: student_repository(students)
    app.dependency_overrides[get_student_group_repository] = lambda: student_group_repository(students)
    app.dependency_overrides[get_student_group_member_repository] = lambda: student_group_member_repository(students)
    return students


@pytest.fixture
def client(store: StudentsStore) -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


def assert_error(response: Any, status: int, detail: str | None = None) -> None:
    assert response.status_code == status, response.text
    body = response.json()
    assert set(body) == {"detail"} and isinstance(body["detail"], str) and body["detail"]
    if detail is not None:
        assert detail in body["detail"]


def _names(tree: list[dict[str, Any]]) -> list[tuple[str | None, str, list[str]]]:
    return [
        (section["group_id"], section["name"], [student["last_name"] for student in section["students"]])
        for section in tree
    ]


def test_create_list_detail_update_delete(client: TestClient, store: StudentsStore) -> None:
    chinese, english = store.add_group("Китайский"), store.add_group("Английский")
    created = client.post(
        "/students",
        json={"last_name": " Иванов ", "first_name": "Иван", "group_ids": [str(chinese.id), str(english.id)]},
    )
    assert created.status_code == 200, created.text
    card = created.json()
    assert set(card) == {"id", "last_name", "first_name", "middle_name", "comment", "group_ids"}
    assert (card["last_name"], card["middle_name"], card["comment"]) == ("Иванов", "", "")
    assert card["group_ids"] == [str(english.id), str(chinese.id)]

    detail = client.get(f"/students/{card['id']}")
    assert detail.status_code == 200 and detail.json() == card
    listed = client.get("/students").json()
    assert listed == [{key: value for key, value in card.items() if key != "group_ids"}]

    updated = client.post(
        f"/students/{card['id']}",
        json={"last_name": "Иванов", "first_name": "Иван", "middle_name": "Петрович", "group_ids": [str(english.id)]},
    )
    assert updated.status_code == 200 and updated.json()["group_ids"] == [str(english.id)]
    assert updated.json()["middle_name"] == "Петрович"

    deleted = client.delete(f"/students/{card['id']}")
    assert deleted.status_code == 200 and deleted.json() == {"status": "ok"}
    assert store.students[UUID(card["id"])].is_deleted
    assert client.get("/students").json() == []
    assert_error(client.get(f"/students/{card['id']}"), 404, "Ученик не найден")
    assert_error(client.delete(f"/students/{card['id']}"), 404, "Ученик не найден")
    assert all(member.is_deleted for member in store.members.values())


def test_student_without_last_name(client: TestClient, store: StudentsStore) -> None:
    group = store.add_group("A")
    yakovlev, belov = store.add_student("Яковлев", "Пётр"), store.add_student("Белов", "Иван")
    store.link(yakovlev, group)
    store.link(belov, group)
    created = client.post("/students", json={"first_name": " Мария ", "group_ids": [str(group.id)]})
    assert created.status_code == 200, created.text
    maria = created.json()
    assert (maria["last_name"], maria["first_name"]) == ("", "Мария")

    expected = [str(belov.id), maria["id"], str(yakovlev.id)]
    assert [card["id"] for card in client.get("/students").json()] == expected
    assert [card["id"] for card in client.get("/students/tree").json()[1]["students"]] == expected
    assert client.get(f"/student-groups/{group.id}").json()["student_ids"] == expected


def test_tree_order_and_search(client: TestClient, store: StudentsStore) -> None:
    assert client.get("/students/tree").json() == [{"group_id": None, "name": "Без группы", "students": []}]

    group_b, group_a, empty = store.add_group("Б"), store.add_group("А"), store.add_group("В")
    petrov_class = store.add_group("Петров класс")
    store.add_student("Сидоров", "Сидор")
    ivanov = store.add_student("Иванов", "Иван", "Петрович")
    store.link(ivanov, group_a)
    store.link(ivanov, group_b)
    store.link(store.add_student("Ёлкин", "Егор"), group_b)
    store.link(store.add_student("Кузнецов", "Кузьма"), petrov_class)

    tree = client.get("/students/tree")
    assert tree.status_code == 200
    assert _names(tree.json()) == [
        (None, "Без группы", ["Сидоров"]),
        (str(group_a.id), "А", ["Иванов"]),
        (str(group_b.id), "Б", ["Ёлкин", "Иванов"]),
        (str(petrov_class.id), "Петров класс", ["Кузнецов"]),
        (str(empty.id), "В", []),
    ]
    assert set(tree.json()[1]["students"][0]) == {"id", "last_name", "first_name", "middle_name", "comment"}

    search = client.get("/students/tree", params={"search": "иванов ив"})
    assert _names(search.json()) == [(str(group_a.id), "А", ["Иванов"]), (str(group_b.id), "Б", ["Иванов"])]
    assert _names(client.get("/students/tree", params={"search": "елкин"}).json()) == [
        (str(group_b.id), "Б", ["Ёлкин"])
    ]
    assert _names(client.get("/students/tree", params={"search": "петров"}).json()) == [
        (str(group_a.id), "А", ["Иванов"]),
        (str(group_b.id), "Б", ["Иванов"]),
    ]
    assert client.get("/students/tree", params={"search": "нет-такого"}).json() == []
    assert len(client.get("/students/tree", params={"search": "  "}).json()) == 5
    assert_error(client.get("/students/tree", params={"search": "x" * 201}), 400, "200")


def test_student_errors(client: TestClient, store: StudentsStore) -> None:
    group = store.add_group("A")
    deleted_group = store.add_group("Удалённая")
    client.delete(f"/student-groups/{deleted_group.id}")
    existing = client.post("/students", json={"last_name": "Иванов", "first_name": "Иван"}).json()

    assert_error(client.post("/students", json={"last_name": "ф" * 101, "first_name": "И"}), 400, "Фамилия")
    assert_error(client.post("/students", json={"first_name": "   "}), 400, "Имя")
    assert_error(client.post("/students", json={"last_name": "Ф", "first_name": "x" * 101}), 400, "Имя")
    assert_error(client.post("/students", json={"last_name": "Ф", "first_name": "И", "comment": "к" * 1001}), 400)
    assert_error(client.post("/students", json={"last_name": "Ф"}), 400, "Проверьте параметры запроса")
    for group_ids in ([str(uuid4())], [str(deleted_group.id)], [str(group.id), str(group.id)], ["bad"]):
        assert_error(client.post("/students", json={"last_name": "Ф", "first_name": "И", "group_ids": group_ids}), 400)
    body = {"last_name": "Ф", "first_name": "И"}
    assert_error(client.post(f"/students/{uuid4()}", json=body), 404, "Ученик не найден")
    assert_error(client.post(f"/students/{existing['id']}", json={**body, "group_ids": [str(uuid4())]}), 400)
    assert_error(client.get(f"/students/{uuid4()}"), 404, "Ученик не найден")
    assert_error(client.delete(f"/students/{uuid4()}"), 404, "Ученик не найден")
    assert_error(client.get("/students/not-a-uuid"), 400, "Проверьте параметры запроса")
    for method in ("put", "patch"):
        assert_error(client.request(method, f"/students/{existing['id']}", json=body), 400)
    assert [student.last_name for student in store.students.values()] == ["Иванов"]
    assert store.students[UUID(existing["id"])].last_name == "Иванов"


def test_removing_group_through_student_keeps_others(client: TestClient, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("B")
    student, other = store.add_student("Иванов", "Иван"), store.add_student("Петров", "Пётр")
    store.link(student, group_a)
    store.link(student, group_b)
    store.link(other, group_b)
    response = client.post(
        f"/students/{student.id}", json={"last_name": "Иванов", "first_name": "Иван", "group_ids": [str(group_a.id)]}
    )
    assert response.status_code == 200 and response.json()["group_ids"] == [str(group_a.id)]
    assert client.get(f"/student-groups/{group_b.id}").json()["student_ids"] == [str(other.id)]


def _failing_session_override() -> Callable[[], AsyncGenerator[Any]]:
    session = MagicMock()
    session.execute = AsyncMock(side_effect=AssertionError("БД не должна запрашиваться"))
    session.commit = AsyncMock()
    session.rollback = AsyncMock()

    async def override() -> AsyncGenerator[Any]:
        yield session

    return override


def test_students_require_auth_without_database(monkeypatch: pytest.MonkeyPatch, store: StudentsStore) -> None:
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(TEST_PASSWORD, rounds=1_000)))
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    for factory in REPOSITORY_FACTORIES:
        app.dependency_overrides.pop(factory)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)
    student_id = str(uuid4())
    body = {"last_name": "Ф", "first_name": "И"}
    for method, path, payload in (
        ("get", "/students", None),
        ("get", "/students/tree", None),
        ("get", f"/students/{student_id}", None),
        ("post", "/students", body),
        ("post", f"/students/{student_id}", body),
        ("delete", f"/students/{student_id}", None),
    ):
        response = client.request(method, path, json=payload)
        assert_error(response, 401)
        assert response.headers["Cache-Control"] == "no-store"


def test_students_openapi_contract() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    paths = {path: item for path, item in schema["paths"].items() if path.startswith("/students")}
    assert {path: set(item) for path, item in paths.items()} == {
        "/students": {"get", "post"},
        "/students/tree": {"get"},
        "/students/{student_id}": {"get", "post", "delete"},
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

    route_paths = [route.path for route in students_router.routes if isinstance(route, APIRoute)]
    assert route_paths.index("/students/tree") < route_paths.index("/students/{student_id}")
    components = schema["components"]["schemas"]
    for dto in (StudentCard, StudentDetail, StudentWriteRequest, StudentTreeSection, StudentDeleteResponse):
        public = components[dto.__name__]
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in public["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"
