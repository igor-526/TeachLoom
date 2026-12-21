import re
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.schemas.api import (
    StudentGroupCard,
    StudentGroupDeleteResponse,
    StudentGroupDetail,
    StudentGroupWriteRequest,
)
from depends.repositories import (
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
)
from main import app
from settings import auth_settings, settings
from tests.api.test_students import ERROR_SCHEMA, REPOSITORY_FACTORIES, TEST_PASSWORD, _failing_session_override
from tests.student_fakes import (
    StudentsStore,
    student_group_member_repository,
    student_group_repository,
    student_repository,
)
from utils.database import get_session
from utils.security import hash_password

TEST_SECRET = "student-groups-api-test-secret-32b!"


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


def test_group_lifecycle(client: TestClient, store: StudentsStore) -> None:
    s1, s2, s3 = (store.add_student(name, "Имя") for name in ("Аристов", "Борисов", "Власов"))
    created = client.post("/student-groups", json={"name": " Английский A1 ", "student_ids": [str(s2.id), str(s1.id)]})
    assert created.status_code == 200, created.text
    card = created.json()
    assert set(card) == {"id", "name", "comment", "student_ids"}
    assert (card["name"], card["comment"], card["student_ids"]) == ("Английский A1", "", [str(s1.id), str(s2.id)])
    assert client.get(f"/student-groups/{card['id']}").json() == card
    client.post("/student-groups", json={"name": "Бета"})
    assert [item["name"] for item in client.get("/student-groups").json()] == ["Английский A1", "Бета"]
    assert set(client.get("/student-groups").json()[0]) == {"id", "name", "comment"}

    replaced = client.post(
        f"/student-groups/{card['id']}",
        json={"name": "английский a1", "comment": "вечер", "student_ids": [str(s2.id), str(s3.id)]},
    )
    assert replaced.status_code == 200
    assert (replaced.json()["name"], replaced.json()["student_ids"]) == ("английский a1", [str(s2.id), str(s3.id)])
    assert not store.students[s1.id].is_deleted

    deleted = client.delete(f"/student-groups/{card['id']}")
    assert deleted.status_code == 200 and deleted.json() == {"status": "ok"}
    assert store.groups[UUID(card["id"])].is_deleted
    assert [item["name"] for item in client.get("/student-groups").json()] == ["Бета"]
    tree = client.get("/students/tree").json()
    assert [student["last_name"] for student in tree[0]["students"]] == ["Аристов", "Борисов", "Власов"]
    assert len(client.get("/students").json()) == 3
    assert_error(client.get(f"/student-groups/{card['id']}"), 404, "Группа не найдена")
    assert_error(client.delete(f"/student-groups/{card['id']}"), 404, "Группа не найдена")
    in_deleted = {"last_name": "Ф", "first_name": "И", "group_ids": [card["id"]]}
    assert_error(client.post("/students", json=in_deleted), 400, "несуществующие группы")
    assert client.post("/student-groups", json={"name": "Английский A1"}).status_code == 200


def test_group_errors(client: TestClient, store: StudentsStore) -> None:
    existing = client.post("/student-groups", json={"name": "Английский A1"}).json()
    student = store.add_student("Иванов", "Иван")
    assert_error(client.post("/student-groups", json={"name": "английский a1"}), 400, "уже есть")
    assert_error(client.post("/student-groups", json={"name": "без группы"}), 400, "зарезервировано")
    assert_error(client.post(f"/student-groups/{existing['id']}", json={"name": "Без группы"}), 400, "зарезервировано")
    assert_error(client.post("/student-groups", json={"name": " "}), 400, "от 1 до 100")
    assert_error(client.post("/student-groups", json={"comment": "без имени"}), 400, "Проверьте параметры запроса")
    for student_ids in ([str(uuid4())], [str(student.id), str(student.id)]):
        assert_error(client.post("/student-groups", json={"name": "Г", "student_ids": student_ids}), 400)
    assert_error(client.post(f"/student-groups/{uuid4()}", json={"name": "Г"}), 404, "Группа не найдена")
    assert_error(client.get(f"/student-groups/{uuid4()}"), 404, "Группа не найдена")
    assert_error(client.get("/student-groups/not-a-uuid"), 400, "Проверьте параметры запроса")
    for method in ("put", "patch"):
        assert_error(client.request(method, f"/student-groups/{existing['id']}", json={"name": "Г"}), 400)
    assert [group.name for group in store.groups.values()] == ["Английский A1"]


def test_student_groups_require_auth(monkeypatch: pytest.MonkeyPatch, store: StudentsStore) -> None:
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(TEST_PASSWORD, rounds=1_000)))
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr(TEST_SECRET))
    for factory in REPOSITORY_FACTORIES:
        app.dependency_overrides.pop(factory)
    app.dependency_overrides[get_session] = _failing_session_override()
    client = TestClient(app, raise_server_exceptions=False)
    group_id = str(uuid4())
    for method, path, payload in (
        ("get", "/student-groups", None),
        ("get", f"/student-groups/{group_id}", None),
        ("post", "/student-groups", {"name": "Г"}),
        ("post", f"/student-groups/{group_id}", {"name": "Г"}),
        ("delete", f"/student-groups/{group_id}", None),
    ):
        assert_error(client.request(method, path, json=payload), 401)


def test_student_groups_openapi_contract() -> None:
    schema = TestClient(app).get("/openapi.json").json()
    paths = {path: item for path, item in schema["paths"].items() if path.startswith("/student-groups")}
    assert {path: set(item) for path, item in paths.items()} == {
        "/student-groups": {"get", "post"},
        "/student-groups/{group_id}": {"get", "post", "delete"},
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
    components = schema["components"]["schemas"]
    for dto in (StudentGroupCard, StudentGroupDetail, StudentGroupWriteRequest, StudentGroupDeleteResponse):
        public = components[dto.__name__]
        assert re.search("[А-Яа-яЁё]", public.get("description", "")), dto.__name__
        for name, field in public["properties"].items():
            assert re.search("[А-Яа-яЁё]", field.get("description", "")), f"{dto.__name__}.{name}"
