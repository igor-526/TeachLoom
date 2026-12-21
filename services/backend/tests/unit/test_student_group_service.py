from uuid import uuid4

import pytest

from core.exceptions import ClientError, NotFoundError
from core.schemas.api import StudentGroupWriteRequest
from core.services import StudentGroupService, StudentService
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
def service(store: StudentsStore) -> StudentGroupService:
    return StudentGroupService(
        student_group_repository(store),
        student_repository(store),
        student_group_member_repository(store),
    )


def _students_service(store: StudentsStore) -> StudentService:
    return StudentService(
        student_repository(store),
        student_group_repository(store),
        student_group_member_repository(store),
    )


async def test_list_and_get_groups(service: StudentGroupService, store: StudentsStore) -> None:
    for name in ("Яблоко", "ёж", "Бета"):
        store.add_group(name, comment="к")
    assert [card.name for card in await service.list_groups()] == ["Бета", "ёж", "Яблоко"]

    group = store.add_group("Английский")
    yakovlev, belov = store.add_student("Яковлев", "Яков"), store.add_student("Белов", "Борис")
    store.link(yakovlev, group)
    store.link(belov, group)
    detail = await service.get_group(group.id)
    assert (detail.name, detail.comment, detail.student_ids) == ("Английский", "", [belov.id, yakovlev.id])
    store.students[belov.id] = store.students[belov.id].model_copy(update={"is_deleted": True})
    assert (await service.get_group(group.id)).student_ids == [yakovlev.id]
    with pytest.raises(NotFoundError, match="Группа не найдена"):
        await service.get_group(uuid4())


async def test_create_group(service: StudentGroupService, store: StudentsStore) -> None:
    first, second = store.add_student("Петров", "Пётр"), store.add_student("Иванов", "Иван")
    detail = await service.create_group(
        StudentGroupWriteRequest(name="  Английский A1 ", comment=" вечер ", student_ids=[first.id, second.id])
    )
    assert (detail.name, detail.comment, detail.student_ids) == ("Английский A1", "вечер", [second.id, first.id])
    assert store.writes == ["lock", "groups.create", "members.replace_for_group"]
    assert (await service.get_group(detail.id)).student_ids == [second.id, first.id]
    empty = await service.create_group(StudentGroupWriteRequest(name="Пустая"))
    assert (empty.comment, empty.student_ids) == ("", [])


async def test_create_group_errors(service: StudentGroupService, store: StudentsStore) -> None:
    store.add_group("Английский A1")
    student = store.add_student("Иванов", "Иван")
    deleted = store.add_student("Удалов", "Иван")
    await student_repository(store).soft_delete(deleted.id)
    store.writes.clear()
    for payload, detail in (
        ({"name": "английский a1"}, "с таким наименованием уже есть"),
        ({"name": " без группы "}, f"«{UNGROUPED_NAME}» зарезервировано"),
        ({"name": "БЕЗ ГРУППЫ"}, "зарезервировано"),
        ({"name": "  "}, "от 1 до 100"),
        ({"name": "Г", "student_ids": [uuid4()]}, "несуществующие ученики"),
        ({"name": "Г", "student_ids": [deleted.id]}, "несуществующие ученики"),
        ({"name": "Г", "student_ids": [student.id, student.id]}, "не должны повторяться"),
        ({"name": "Г", "student_ids": [uuid4() for _ in range(1001)]}, "не должен превышать 1000"),
    ):
        with pytest.raises(ClientError, match=detail):
            await service.create_group(StudentGroupWriteRequest.model_validate(payload))
    assert len(store.groups) == 1 and not [w for w in store.writes if w != "lock"]


async def test_group_name_ignores_yo(service: StudentGroupService, store: StudentsStore) -> None:
    store.add_group("Ёжики")
    with pytest.raises(ClientError, match="уже есть"):
        await service.create_group(StudentGroupWriteRequest(name="ежики"))


async def test_update_group(service: StudentGroupService, store: StudentsStore) -> None:
    group, other_group = store.add_group("Английский"), store.add_group("Китайский")
    s1, s2, s3 = (store.add_student(name, "Имя") for name in ("Аристов", "Борисов", "Власов"))
    store.link(s1, group)
    kept = store.link(s2, group)
    store.link(s1, other_group)

    renamed = await service.update_group(
        group.id, StudentGroupWriteRequest(name="английский", comment="новый", student_ids=[s3.id, s2.id])
    )
    assert (renamed.name, renamed.comment, renamed.student_ids) == ("английский", "новый", [s2.id, s3.id])
    assert store.writes == ["lock", "groups.update", "members.replace_for_group"]
    assert store.members[kept.id] == kept
    assert not store.students[s1.id].is_deleted
    assert await student_group_member_repository(store).list_group_ids(s1.id) == [other_group.id]

    with pytest.raises(ClientError, match="уже есть"):
        await service.update_group(group.id, StudentGroupWriteRequest(name="КИТАЙСКИЙ"))
    with pytest.raises(ClientError, match="зарезервировано"):
        await service.update_group(group.id, StudentGroupWriteRequest(name="без группы"))
    with pytest.raises(NotFoundError, match="Группа не найдена"):
        await service.update_group(uuid4(), StudentGroupWriteRequest(name="Новая"))
    assert store.groups[group.id].name == "английский"


async def test_delete_group_keeps_students(service: StudentGroupService, store: StudentsStore) -> None:
    group, other = store.add_group("Английский"), store.add_group("Китайский")
    only, both = store.add_student("Иванов", "Иван"), store.add_student("Петров", "Пётр")
    store.link(only, group)
    store.link(both, group)
    store.link(both, other)

    assert (await service.delete_group(group.id)).status == "ok"
    assert store.writes == ["lock", "members.soft_delete_for_group", "groups.soft_delete"]
    assert store.groups[group.id].is_deleted and store.groups[group.id].deleted_at is not None
    assert all(m.is_deleted for m in store.members.values() if m.group_id == group.id)
    assert not any(student.is_deleted for student in store.students.values())
    tree = await _students_service(store).get_tree()
    assert [(section.name, [s.last_name for s in section.students]) for section in tree] == [
        (UNGROUPED_NAME, ["Иванов"]),
        ("Китайский", ["Петров"]),
    ]
    assert [card.name for card in await service.list_groups()] == ["Китайский"]
    for call in (service.get_group, service.delete_group):
        with pytest.raises(NotFoundError, match="Группа не найдена"):
            await call(group.id)

    reused = await service.create_group(StudentGroupWriteRequest(name="английский", student_ids=[only.id]))
    assert reused.id != group.id and reused.student_ids == [only.id]
    assert len(store.members) == 4
