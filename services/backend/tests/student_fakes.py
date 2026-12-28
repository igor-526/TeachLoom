"""In-memory репозитории учеников, групп и членства для unit- и API-тестов.

Фейки повторяют ограничения схемы БД (частичные уникальные индексы среди не удалённых строк,
внешние ключи) и мягкое удаление, чтобы порядок записей сервиса проверялся так же строго, как в PostgreSQL.
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from core.entities import SoftDeleteMixin, Student, StudentGroup, StudentGroupMember
from core.protocols.repositories import (
    StudentGroupMemberRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)


class ConstraintViolation(AssertionError):
    pass


class StudentsStore:
    def __init__(self) -> None:
        self.students: dict[UUID, Student] = {}
        self.groups: dict[UUID, StudentGroup] = {}
        self.members: dict[UUID, StudentGroupMember] = {}
        self.writes: list[str] = []

    def add_student(self, last_name: str, first_name: str, middle_name: str = "") -> Student:
        student = Student(last_name=last_name, first_name=first_name, middle_name=middle_name)
        self.students[student.id] = student
        self.check()
        return student

    def add_group(self, name: str, comment: str = "") -> StudentGroup:
        group = StudentGroup(name=name, comment=comment)
        self.groups[group.id] = group
        self.check()
        return group

    def link(self, student: Student, group: StudentGroup) -> StudentGroupMember:
        member = StudentGroupMember(student_id=student.id, group_id=group.id)
        self.members[member.id] = member
        self.check()
        return member

    def active_links(self) -> list[StudentGroupMember]:
        return [
            member
            for member in self.members.values()
            if not member.is_deleted
            and not self.students[member.student_id].is_deleted
            and not self.groups[member.group_id].is_deleted
        ]

    def check(self) -> None:
        names: set[str] = set()
        for group in self.groups.values():
            if group.is_deleted:
                continue
            if group.name.lower() in names:
                raise ConstraintViolation(f"uq_student_groups_lower_name: {group.name}")
            names.add(group.name.lower())
        pairs: set[tuple[UUID, UUID]] = set()
        for member in self.members.values():
            if member.student_id not in self.students:
                raise ConstraintViolation("fk_student_group_members_student_id_students")
            if member.group_id not in self.groups:
                raise ConstraintViolation("fk_student_group_members_group_id_student_groups")
            if member.is_deleted:
                continue
            pair = (member.group_id, member.student_id)
            if pair in pairs:
                raise ConstraintViolation(f"uq_student_group_members_group_id_student_id: {pair}")
            pairs.add(pair)


def _soft_deleted[E: SoftDeleteMixin](entity: E) -> E:
    return entity.model_copy(update={"is_deleted": True, "deleted_at": datetime.now(UTC)})


class FakeStudentRepository:
    def __init__(self, store: StudentsStore) -> None:
        self.store = store

    async def list_active(self) -> list[Student]:
        return [student for student in self.store.students.values() if not student.is_deleted]

    async def get_active(self, student_id: UUID) -> Student | None:
        student = self.store.students.get(student_id)
        return None if student is None or student.is_deleted else student

    async def get_active_by_ids(self, student_ids: Sequence[UUID]) -> dict[UUID, Student]:
        return {
            student_id: self.store.students[student_id]
            for student_id in student_ids
            if student_id in self.store.students and not self.store.students[student_id].is_deleted
        }

    async def create(self, entity: Student) -> Student:
        self.store.writes.append("students.create")
        self.store.students[entity.id] = entity
        self.store.check()
        return entity

    async def update(self, entity: Student) -> Student:
        self.store.writes.append("students.update")
        updated = entity.model_copy(update={"updated_at": datetime.now(UTC)})
        self.store.students[entity.id] = updated
        self.store.check()
        return updated

    async def soft_delete(self, id: UUID) -> None:
        self.store.writes.append("students.soft_delete")
        if not self.store.students[id].is_deleted:
            self.store.students[id] = _soft_deleted(self.store.students[id])


class FakeStudentGroupRepository:
    def __init__(self, store: StudentsStore) -> None:
        self.store = store

    async def list_active(self) -> list[StudentGroup]:
        return [group for group in self.store.groups.values() if not group.is_deleted]

    async def get_active(self, group_id: UUID) -> StudentGroup | None:
        group = self.store.groups.get(group_id)
        return None if group is None or group.is_deleted else group

    async def get_active_by_ids(self, group_ids: Sequence[UUID]) -> dict[UUID, StudentGroup]:
        return {
            group_id: self.store.groups[group_id]
            for group_id in group_ids
            if group_id in self.store.groups and not self.store.groups[group_id].is_deleted
        }

    async def create(self, entity: StudentGroup) -> StudentGroup:
        self.store.writes.append("groups.create")
        self.store.groups[entity.id] = entity
        self.store.check()
        return entity

    async def update(self, entity: StudentGroup) -> StudentGroup:
        self.store.writes.append("groups.update")
        updated = entity.model_copy(update={"updated_at": datetime.now(UTC)})
        self.store.groups[entity.id] = updated
        self.store.check()
        return updated

    async def soft_delete(self, id: UUID) -> None:
        self.store.writes.append("groups.soft_delete")
        if not self.store.groups[id].is_deleted:
            self.store.groups[id] = _soft_deleted(self.store.groups[id])


class FakeStudentGroupMemberRepository:
    def __init__(self, store: StudentsStore) -> None:
        self.store = store

    async def lock(self) -> None:
        self.store.writes.append("lock")

    async def list_active(self) -> list[StudentGroupMember]:
        return self.store.active_links()

    async def list_group_ids(self, student_id: UUID) -> list[UUID]:
        return [member.group_id for member in self.store.active_links() if member.student_id == student_id]

    async def list_student_ids(self, group_id: UUID) -> list[UUID]:
        return [member.student_id for member in self.store.active_links() if member.group_id == group_id]

    def _soft_delete_where(self, *, student_id: UUID | None = None, group_id: UUID | None = None) -> None:
        for key, member in list(self.store.members.items()):
            if member.is_deleted:
                continue
            if student_id is not None and member.student_id != student_id:
                continue
            if group_id is not None and member.group_id != group_id:
                continue
            self.store.members[key] = _soft_deleted(member)

    def _add(self, student_id: UUID, group_id: UUID) -> None:
        member = StudentGroupMember(student_id=student_id, group_id=group_id)
        self.store.members[member.id] = member

    async def create(self, entity: StudentGroupMember) -> StudentGroupMember:
        self.store.writes.append("members.create")
        self.store.members[entity.id] = entity
        self.store.check()
        return entity

    async def replace_for_student(self, student_id: UUID, group_ids: Sequence[UUID]) -> None:
        self.store.writes.append("members.replace_for_student")
        current = {m.group_id for m in self.store.members.values() if m.student_id == student_id and not m.is_deleted}
        for group_id in current.difference(group_ids):
            self._soft_delete_where(student_id=student_id, group_id=group_id)
        for group_id in group_ids:
            if group_id not in current:
                self._add(student_id, group_id)
        self.store.check()

    async def replace_for_group(self, group_id: UUID, student_ids: Sequence[UUID]) -> None:
        self.store.writes.append("members.replace_for_group")
        current = {m.student_id for m in self.store.members.values() if m.group_id == group_id and not m.is_deleted}
        for student_id in current.difference(student_ids):
            self._soft_delete_where(student_id=student_id, group_id=group_id)
        for student_id in student_ids:
            if student_id not in current:
                self._add(student_id, group_id)
        self.store.check()

    async def soft_delete_for_student(self, student_id: UUID) -> None:
        self.store.writes.append("members.soft_delete_for_student")
        self._soft_delete_where(student_id=student_id)

    async def soft_delete_pair(self, group_id: UUID, student_id: UUID) -> None:
        self.store.writes.append("members.soft_delete_pair")
        self._soft_delete_where(group_id=group_id, student_id=student_id)

    async def soft_delete_for_group(self, group_id: UUID) -> None:
        self.store.writes.append("members.soft_delete_for_group")
        self._soft_delete_where(group_id=group_id)


def student_repository(store: StudentsStore) -> StudentRepositoryProtocol:
    return cast(StudentRepositoryProtocol, FakeStudentRepository(store))


def student_group_repository(store: StudentsStore) -> StudentGroupRepositoryProtocol:
    return cast(StudentGroupRepositoryProtocol, FakeStudentGroupRepository(store))


def student_group_member_repository(store: StudentsStore) -> StudentGroupMemberRepositoryProtocol:
    return cast(StudentGroupMemberRepositoryProtocol, FakeStudentGroupMemberRepository(store))
