from hashlib import sha256
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from core.entities import Student, StudentGroup
from depends.repositories import (
    get_integration_token_repository,
    get_student_group_member_repository,
    get_student_group_repository,
    get_student_repository,
)
from main import app
from settings import auth_settings
from tests.api.test_integration_token import HEADER, PASSWORD, TokenStore
from tests.api.test_students import ERROR_SCHEMA, assert_error
from tests.student_fakes import (
    FakeStudentGroupMemberRepository,
    FakeStudentGroupRepository,
    FakeStudentRepository,
    StudentsStore,
)
from utils.security import hash_password

PREFIX = "/api/integrations"
STUDENTS = f"{PREFIX}/students"
GROUPS = f"{PREFIX}/student-groups"
TOKEN = "students-integration-test-token"


class LockedStudentRepository(FakeStudentRepository):
    async def get_active(self, student_id: UUID) -> Student | None:
        assert self.store.writes == ["lock"]
        return await super().get_active(student_id)


class LockedGroupRepository(FakeStudentGroupRepository):
    async def get_active(self, group_id: UUID) -> StudentGroup | None:
        assert self.store.writes == ["lock"]
        return await super().get_active(group_id)


@pytest.fixture
def store() -> StudentsStore:
    students = StudentsStore()
    token = TokenStore()
    token.token_hash = sha256(TOKEN.encode()).hexdigest()
    app.dependency_overrides[get_integration_token_repository] = lambda: token
    app.dependency_overrides[get_student_repository] = lambda: FakeStudentRepository(students)
    app.dependency_overrides[get_student_group_repository] = lambda: FakeStudentGroupRepository(students)
    app.dependency_overrides[get_student_group_member_repository] = lambda: FakeStudentGroupMemberRepository(students)
    return students


@pytest.fixture
def client(store: StudentsStore) -> TestClient:
    return TestClient(app, headers={HEADER: TOKEN})


def test_token_required_for_every_route_even_with_teacher_cookie(
    monkeypatch: pytest.MonkeyPatch, store: StudentsStore
) -> None:
    monkeypatch.setattr(auth_settings, "secret_key", SecretStr("integration-students-test-secret-key"))
    monkeypatch.setattr(auth_settings, "teacher_password_hash", SecretStr(hash_password(PASSWORD, rounds=1000)))
    client = TestClient(app, base_url="https://testserver")
    assert client.post("/auth/login", json={"password": PASSWORD}).status_code == 200
    assert client.cookies.get("access_token")
    for path, operations in app.openapi()["paths"].items():
        if not path.startswith((STUDENTS, GROUPS)):
            continue
        path = path.replace("{group_id}", str(uuid4())).replace("{student_id}", str(uuid4()))
        for method in operations:
            for headers in ({}, {HEADER: "wrong"}):
                response = client.request(method, path, headers=headers, json={})
                assert_error(response, 401, "Недействительный токен интеграции")
                assert response.headers["cache-control"] == "no-store"
    assert store.writes == []


def test_integration_student_group_lifecycle(client: TestClient, store: StudentsStore) -> None:
    first = client.post(
        STUDENTS,
        json={"last_name": "Ёлкин", "first_name": "Иван", "middle_name": "Петрович", "comment": "вечер"},
    ).json()
    second = client.post(STUDENTS, json={"last_name": "Ёлкин", "first_name": "Иван", "comment": "утро"}).json()
    first_url, second_url = f"{STUDENTS}/{first['id']}", f"{STUDENTS}/{second['id']}"
    group_a = client.post(GROUPS, json={"name": "Ёжики", "comment": "суббота", "student_ids": [first["id"]]}).json()
    group_b = client.post(GROUPS, json={"name": "Роботы"}).json()
    group_a_url, group_b_url = f"{GROUPS}/{group_a['id']}", f"{GROUPS}/{group_b['id']}"
    member_b_url = f"{group_b_url}/members/{first['id']}"
    for _ in range(2):
        assert client.post(member_b_url).json()["student_ids"] == [first["id"]]
    assert len(store.active_links()) == 2

    search = client.get(STUDENTS, params={"search": "  ЕЛК  ИВ "})
    assert search.status_code == 200 and search.headers["cache-control"] == "no-store"
    assert {item["id"]: item["comment"] for item in search.json()} == {first["id"]: "вечер", second["id"]: "утро"}
    assert [item["id"] for item in client.get(GROUPS, params={"search": " ЕЖИ "}).json()] == [group_a["id"]]
    assert_error(client.get(GROUPS, params={"search": "x" * 201}), 400)
    assert_error(client.get(STUDENTS, params={"search": "x" * 201}), 400)
    assert {section["group_id"] for section in client.get(f"{STUDENTS}/tree", params={"search": "ёлк"}).json()} == {
        None,
        group_a["id"],
        group_b["id"],
    }

    store.writes.clear()
    app.dependency_overrides[get_student_repository] = lambda: LockedStudentRepository(store)
    app.dependency_overrides[get_student_group_repository] = lambda: LockedGroupRepository(store)
    updated = client.post(first_url, json={"first_name": " Семён "}).json()
    assert updated == {**first, "first_name": "Семён", "group_ids": [group_a["id"], group_b["id"]]}
    assert store.writes == ["lock", "students.update"]
    store.writes.clear()
    expected_group = {**group_a, "name": "Кометы"}
    assert client.post(group_a_url, json={"name": "Кометы"}).json() == expected_group
    assert store.writes == ["lock", "groups.update"]
    app.dependency_overrides[get_student_repository] = lambda: FakeStudentRepository(store)
    app.dependency_overrides[get_student_group_repository] = lambda: FakeStudentGroupRepository(store)

    assert client.get(f"/students/{first['id']}").json() == updated
    assert client.get(second_url).json() == second
    assert client.get(f"/student-groups/{group_a['id']}").json() == expected_group
    for _ in range(2):
        assert client.delete(member_b_url).json()["student_ids"] == []
    assert client.get(first_url).json()["group_ids"] == [group_a["id"]]

    assert client.delete(group_b_url).json() == {"status": "ok"}
    assert_error(client.get(group_b_url), 404)
    assert_error(client.post(member_b_url), 404)
    for invalid in (
        {"first_name": "Не сохранится", "group_ids": [group_a["id"], group_b["id"]]},
        {"first_name": " "},
        {"group_ids": None},
    ):
        assert_error(client.post(first_url, json=invalid), 400)
    assert client.get(first_url).json() == {**updated, "group_ids": [group_a["id"]]}
    assert_error(client.post(GROUPS, json={"name": "кометы"}), 400, "уже есть")
    for verb, path in (("post", GROUPS), ("post", group_a_url)):
        assert_error(client.request(verb, path, json={"name": "Без группы"}), 400, "зарезервировано")
    assert client.get(group_a_url).json() == expected_group

    assert client.delete(group_a_url).json() == {"status": "ok"}
    ungrouped = client.get("/students/tree").json()[0]
    assert ungrouped["group_id"] is None and ungrouped["name"] == "Без группы"
    assert {item["id"] for item in ungrouped["students"]} == {first["id"], second["id"]}
    active_group = client.post(GROUPS, json={"name": "Новая", "student_ids": [first["id"], second["id"]]}).json()
    active_url = f"{GROUPS}/{active_group['id']}"
    assert client.delete(first_url).json() == {"status": "ok"}
    assert_error(client.get(first_url), 404)
    assert_error(client.delete(f"{active_url}/members/{first['id']}"), 404)
    assert_error(client.post(active_url, json={"name": "Не сохранится", "student_ids": [first["id"]]}), 400)
    assert client.get(active_url).json() == {**active_group, "student_ids": [second["id"]]}
    assert {item["id"] for item in client.get(STUDENTS).json()} == {second["id"]}
    assert all(member.student_id != UUID(first["id"]) for member in store.active_links())


def test_explicit_replacement_and_clearing_preserve_other_fields(client: TestClient) -> None:
    first = client.post(STUDENTS, json={"first_name": "Мария", "comment": "текст"}).json()
    second = client.post(STUDENTS, json={"first_name": "Ольга"}).json()
    group = client.post(GROUPS, json={"name": "А", "comment": "урок", "student_ids": [first["id"]]}).json()
    other_group = client.post(GROUPS, json={"name": "Б", "student_ids": [second["id"]]}).json()
    student_url, group_url = f"{STUDENTS}/{first['id']}", f"{GROUPS}/{group['id']}"

    assert client.post(group_url, json={"comment": ""}).json() == {**group, "comment": ""}
    assert client.post(group_url, json={"student_ids": []}).json() == {**group, "comment": "", "student_ids": []}
    assert client.get(student_url).json() == first
    assert client.post(group_url, json={"student_ids": [first["id"]]}).json()["student_ids"] == [first["id"]]
    changed = client.post(student_url, json={"group_ids": [other_group["id"]]}).json()
    assert changed == {**first, "group_ids": [other_group["id"]]}
    assert client.get(group_url).json()["student_ids"] == []

    assert client.post(student_url, json={"comment": "", "group_ids": []}).json() == {**first, "comment": ""}
    assert client.get(f"{GROUPS}/{other_group['id']}").json() == other_group


def test_integration_students_openapi(client: TestClient) -> None:
    schema = client.get("/openapi.json").json()
    paths = {path: item for path, item in schema["paths"].items() if path.startswith((STUDENTS, GROUPS))}
    assert {path: set(item) for path, item in paths.items()} == {
        STUDENTS: {"get", "post"},
        f"{STUDENTS}/tree": {"get"},
        f"{STUDENTS}/{{student_id}}": {"get", "post", "delete"},
        GROUPS: {"get", "post"},
        f"{GROUPS}/{{group_id}}": {"get", "post", "delete"},
        f"{GROUPS}/{{group_id}}/members/{{student_id}}": {"post", "delete"},
    }
    for path in paths.values():
        for operation in path.values():
            responses = operation["responses"]
            assert set(responses) == {"200", "400", "401", "404", "500"}
            for code in ("400", "401", "404", "500"):
                assert responses[code]["content"]["application/json"]["schema"] == ERROR_SCHEMA
            parameters = operation["parameters"]
            assert {parameter["name"] for parameter in parameters if parameter["in"] == "header"} == {HEADER}
    for name, field in (("StudentUpdateRequest", "group_ids"), ("StudentGroupUpdateRequest", "student_ids")):
        update = schema["components"]["schemas"][name]
        assert "required" not in update
        assert update["properties"][field]["type"] == "array"
