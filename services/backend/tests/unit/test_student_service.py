from uuid import uuid4

import pytest

from core.exceptions import ClientError, NotFoundError
from core.schemas.api import StudentTreeSection, StudentWriteRequest
from core.services import StudentService
from core.services.student_service import UNGROUPED_NAME
from tests.student_fakes import (
    StudentsStore,
    student_group_member_repository,
    student_group_repository,
    student_repository,
)


@pytest.fixture
def store() -> StudentsStore:
    return StudentsStore()


@pytest.fixture
def service(store: StudentsStore) -> StudentService:
    return StudentService(
        student_repository(store),
        student_group_repository(store),
        student_group_member_repository(store),
    )


def _tree(sections: list[StudentTreeSection]) -> list[tuple[str, list[str]]]:
    return [(section.name, [student.last_name for student in section.students]) for section in sections]


async def test_tree_order_without_search(service: StudentService, store: StudentsStore) -> None:
    group_b, group_a, empty = store.add_group("Б"), store.add_group("а"), store.add_group("В")
    store.add_student("Сидоров", "Сидор")
    store.link(store.add_student("Петров", "Пётр"), group_b)
    store.link(store.add_student("Алексеев", "Алексей"), group_a)

    tree = await service.get_tree()
    assert _tree(tree) == [(UNGROUPED_NAME, ["Сидоров"]), ("а", ["Алексеев"]), ("Б", ["Петров"]), ("В", [])]
    assert [section.group_id for section in tree] == [None, group_a.id, group_b.id, empty.id]


async def test_tree_empty_base_and_empty_ungrouped(service: StudentService, store: StudentsStore) -> None:
    assert _tree(await service.get_tree()) == [(UNGROUPED_NAME, [])]
    store.link(store.add_student("Иванов", "Иван"), store.add_group("A"))
    assert _tree(await service.get_tree("   ")) == [(UNGROUPED_NAME, []), ("A", ["Иванов"])]


async def test_tree_student_in_two_groups_sorted_inside(service: StudentService, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("B")
    ivanov = store.add_student("Иванов", "Иван", "Петрович")
    for student in (store.add_student("Яковлев", "Яков"), ivanov, store.add_student("Ёлкин", "Ёж")):
        store.link(student, group_a)
    store.link(ivanov, group_b)
    assert _tree(await service.get_tree()) == [
        (UNGROUPED_NAME, []),
        ("A", ["Ёлкин", "Иванов", "Яковлев"]),
        ("B", ["Иванов"]),
    ]


async def test_tree_search(service: StudentService, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("Петров класс")
    store.add_group("Пустая")
    ivanov = store.add_student("Иванов", "Иван", "Петрович")
    store.link(ivanov, group_a)
    store.link(store.add_student("Сидоров", "Сидор"), group_b)
    store.add_student("Елкин", "Егор")
    store.add_student("Ёлкина", "Ева")

    assert _tree(await service.get_tree("иванов ив")) == [("A", ["Иванов"])]
    assert _tree(await service.get_tree("  ИВАН   петр ")) == [("A", ["Иванов"])]
    assert _tree(await service.get_tree("петр")) == [("A", ["Иванов"])]
    assert _tree(await service.get_tree("елкин")) == [(UNGROUPED_NAME, ["Елкин", "Ёлкина"])]
    assert _tree(await service.get_tree("ЁЛКИНА")) == [(UNGROUPED_NAME, ["Ёлкина"])]
    assert _tree(await service.get_tree("класс")) == []
    assert await service.get_tree("иванов сидор") == []
    assert _tree(await service.get_tree("с" * 200)) == []
    with pytest.raises(ClientError, match="не должна превышать 200"):
        await service.get_tree("с" * 201)


async def test_list_students_order(service: StudentService, store: StudentsStore) -> None:
    for last_name in ("Яковлев", "Ёлкин", "Белов"):
        store.add_student(last_name, "Имя")
    assert [card.last_name for card in await service.list_students()] == ["Белов", "Ёлкин", "Яковлев"]
    store.add_student("Елкин", "Имя")
    names = [card.last_name for card in await service.list_students()]
    assert names[0] == "Белов" and set(names[1:3]) == {"Ёлкин", "Елкин"} and names[3] == "Яковлев"


async def test_students_without_last_name_order_by_first_name(service: StudentService, store: StudentsStore) -> None:
    yakovlev, maria, belov = (
        store.add_student("Яковлев", "Пётр"),
        store.add_student("", "Мария"),
        store.add_student("Белов", "Иван"),
    )
    group = store.add_group("A")
    for student in (yakovlev, maria, belov):
        store.link(student, group)
    expected = [belov.id, maria.id, yakovlev.id]
    assert [card.id for card in await service.list_students()] == expected
    assert [card.id for card in (await service.get_tree())[1].students] == expected


async def test_create_and_get_student(service: StudentService, store: StudentsStore) -> None:
    chinese, english = store.add_group("Китайский"), store.add_group("Английский")
    detail = await service.create_student(
        StudentWriteRequest(last_name=" Иванов ", first_name="Иван", group_ids=[chinese.id, english.id])
    )
    assert (detail.last_name, detail.middle_name, detail.comment) == ("Иванов", "", "")
    assert detail.group_ids == [english.id, chinese.id]
    assert store.writes == ["lock", "students.create", "members.replace_for_student"]
    assert (await service.get_student(detail.id)).group_ids == [english.id, chinese.id]

    plain = await service.create_student(StudentWriteRequest(last_name="Петров", first_name="Пётр"))
    assert plain.group_ids == [] and not [m for m in store.members.values() if m.student_id == plain.id]
    assert _tree(await service.get_tree())[0] == (UNGROUPED_NAME, ["Петров"])


async def test_create_student_rejects_invalid_groups(service: StudentService, store: StudentsStore) -> None:
    group = store.add_group("A")
    deleted = store.add_group("Удалённая")
    await student_group_repository(store).soft_delete(deleted.id)
    store.writes.clear()
    for group_ids, detail in (
        ([uuid4()], "несуществующие группы"),
        ([group.id, deleted.id], "несуществующие группы"),
        ([group.id, group.id], "не должны повторяться"),
        ([uuid4() for _ in range(1001)], "не должен превышать 1000"),
    ):
        with pytest.raises(ClientError, match=detail):
            await service.create_student(StudentWriteRequest(last_name="Ф", first_name="И", group_ids=group_ids))
    with pytest.raises(ClientError, match="Имя"):
        await service.create_student(StudentWriteRequest(first_name="  "))
    assert not store.students and not [w for w in store.writes if w != "lock"]


async def test_update_student_replaces_groups(service: StudentService, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("B")
    student, other = store.add_student("Иванов", "Иван"), store.add_student("Петров", "Пётр")
    link_a = store.link(student, group_a)
    store.link(student, group_b)
    store.link(other, group_b)

    detail = await service.update_student(
        student.id,
        StudentWriteRequest(last_name="Иванов", first_name="Иван", middle_name=" Ильич ", group_ids=[group_a.id]),
    )
    assert (detail.middle_name, detail.group_ids) == ("Ильич", [group_a.id])
    assert store.writes == ["lock", "students.update", "members.replace_for_student"]
    assert store.members[link_a.id] == link_a
    assert await student_group_member_repository(store).list_student_ids(group_b.id) == [other.id]

    await service.update_student(student.id, StudentWriteRequest(last_name="Иванов", first_name="Иван"))
    await service.update_student(
        student.id, StudentWriteRequest(last_name="Иванов", first_name="Иван", group_ids=[group_a.id])
    )
    pairs = [(m.group_id, m.is_deleted) for m in store.members.values() if m.student_id == student.id]
    assert sorted(pairs, key=str) == sorted([(group_a.id, True), (group_b.id, True), (group_a.id, False)], key=str)


async def test_update_student_errors(service: StudentService, store: StudentsStore) -> None:
    student = store.add_student("Иванов", "Иван")
    with pytest.raises(NotFoundError, match="Ученик не найден"):
        await service.update_student(uuid4(), StudentWriteRequest(last_name="Ф", first_name="И"))
    with pytest.raises(ClientError, match="несуществующие группы"):
        await service.update_student(
            student.id, StudentWriteRequest(last_name="Ф", first_name="И", group_ids=[uuid4()])
        )
    assert store.students[student.id].last_name == "Иванов"


async def test_delete_student_is_soft(service: StudentService, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("B")
    student, other = store.add_student("Иванов", "Иван"), store.add_student("Петров", "Пётр")
    for group in (group_a, group_b):
        store.link(student, group)
    store.link(other, group_a)

    assert (await service.delete_student(student.id)).status == "ok"
    assert store.writes == ["lock", "members.soft_delete_for_student", "students.soft_delete"]
    assert store.students[student.id].is_deleted and store.students[student.id].deleted_at is not None
    student_links = [m for m in store.members.values() if m.student_id == student.id]
    assert len(student_links) == 2 and all(m.is_deleted for m in student_links)
    assert [m.is_deleted for m in store.members.values() if m.student_id == other.id] == [False]
    assert [card.id for card in await service.list_students()] == [other.id]
    assert _tree(await service.get_tree()) == [(UNGROUPED_NAME, []), ("A", ["Петров"]), ("B", [])]
    for call in (service.get_student, service.delete_student):
        with pytest.raises(NotFoundError, match="Ученик не найден"):
            await call(student.id)


async def test_get_student_ignores_deleted_groups(service: StudentService, store: StudentsStore) -> None:
    group_a, group_b = store.add_group("A"), store.add_group("B")
    student = store.add_student("Иванов", "Иван")
    store.link(student, group_a)
    store.link(student, group_b)
    store.groups[group_b.id] = store.groups[group_b.id].model_copy(update={"is_deleted": True})
    assert (await service.get_student(student.id)).group_ids == [group_a.id]
    with pytest.raises(NotFoundError):
        await service.get_student(uuid4())
