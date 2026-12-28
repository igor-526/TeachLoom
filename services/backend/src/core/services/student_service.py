from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from core.entities import Student, StudentGroup
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    StudentGroupMemberRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)
from core.schemas.api import (
    StudentCard,
    StudentDeleteResponse,
    StudentDetail,
    StudentTreeSection,
    StudentUpdateRequest,
    StudentWriteRequest,
)

UNGROUPED_NAME = "Без группы"
STUDENT_NOT_FOUND_DETAIL = "Ученик не найден"
MAX_LINKED_IDS = 1000
MAX_SEARCH_LENGTH = 200


def fold_text(value: str) -> str:
    """Ключ сравнения без учёта регистра и различия «ё»/«е» для поиска, сортировки и уникальности."""
    return value.casefold().replace("ё", "е")


def student_order_key(student: Student) -> tuple[tuple[str, ...], str]:
    """Порядок учеников по непустым частям ФИО, как на экране; id делает порядок однофамильцев стабильным."""
    parts = (student.last_name, student.first_name, student.middle_name)
    return (tuple(fold_text(part) for part in parts if part), str(student.id))


def group_order_key(group: StudentGroup) -> tuple[str, str]:
    """Порядок групп по наименованию; id делает порядок стабильным."""
    return (fold_text(group.name), str(group.id))


def ensure_unique_ids(ids: Sequence[UUID], field: str) -> None:
    """Проверяет набор связанных идентификаторов тела запроса: размер и отсутствие повторов."""
    if len(ids) > MAX_LINKED_IDS:
        raise ClientError(f"Список {field} не должен превышать {MAX_LINKED_IDS} элементов")
    if len(set(ids)) != len(ids):
        raise ClientError(f"Идентификаторы в списке {field} не должны повторяться")


def to_student_card(student: Student) -> StudentCard:
    return StudentCard(
        id=student.id,
        last_name=student.last_name,
        first_name=student.first_name,
        middle_name=student.middle_name,
        comment=student.comment,
    )


class StudentService:
    """Сервис-владелец учеников: список, карточка, создание, изменение, мягкое удаление и дерево по группам."""

    def __init__(
        self,
        student_repository: StudentRepositoryProtocol,
        group_repository: StudentGroupRepositoryProtocol,
        member_repository: StudentGroupMemberRepositoryProtocol,
    ) -> None:
        self._students = student_repository
        self._groups = group_repository
        self._members = member_repository

    @staticmethod
    def _search_terms(search: str | None) -> list[str]:
        if search is None:
            return []
        if len(search) > MAX_SEARCH_LENGTH:
            raise ClientError(f"Строка поиска не должна превышать {MAX_SEARCH_LENGTH} символов")
        return fold_text(search).split()

    @staticmethod
    def _matches(student: Student, terms: Sequence[str]) -> bool:
        fields = [fold_text(student.last_name), fold_text(student.first_name), fold_text(student.middle_name)]
        return all(any(term in field for field in fields) for term in terms)

    @staticmethod
    def _entity(payload: StudentWriteRequest) -> Student:
        return Student(
            last_name=payload.last_name,
            first_name=payload.first_name,
            middle_name=payload.middle_name,
            comment=payload.comment,
        )

    async def _require_student(self, student_id: UUID) -> Student:
        student = await self._students.get_active(student_id)
        if student is None:
            raise NotFoundError(STUDENT_NOT_FOUND_DETAIL)
        return student

    async def _require_groups(self, group_ids: Sequence[UUID]) -> list[StudentGroup]:
        groups = await self._groups.get_active_by_ids(group_ids)
        if len(groups) != len(group_ids):
            raise ClientError("Указаны несуществующие группы")
        return list(groups.values())

    @staticmethod
    def _to_detail(student: Student, groups: Sequence[StudentGroup]) -> StudentDetail:
        return StudentDetail(
            **to_student_card(student).model_dump(),
            group_ids=[group.id for group in sorted(groups, key=group_order_key)],
        )

    async def list_students(self, search: str | None = None) -> list[StudentCard]:
        terms = self._search_terms(search)
        students = sorted(await self._students.list_active(), key=student_order_key)
        return [to_student_card(student) for student in students if self._matches(student, terms)]

    async def get_student(self, student_id: UUID) -> StudentDetail:
        student = await self._require_student(student_id)
        groups = await self._groups.get_active_by_ids(await self._members.list_group_ids(student_id))
        return self._to_detail(student, list(groups.values()))

    async def create_student(self, payload: StudentWriteRequest) -> StudentDetail:
        now = datetime.now(UTC)
        student = self._entity(payload).model_copy(update={"created_at": now, "updated_at": now})
        ensure_unique_ids(payload.group_ids, "group_ids")
        await self._members.lock()
        groups = await self._require_groups(payload.group_ids)
        await self._students.create(student)
        await self._members.replace_for_student(student.id, payload.group_ids)
        return self._to_detail(student, groups)

    async def update_student(self, student_id: UUID, payload: StudentWriteRequest) -> StudentDetail:
        changes = self._entity(payload)
        ensure_unique_ids(payload.group_ids, "group_ids")
        await self._members.lock()
        student = await self._require_student(student_id)
        updated = student.model_copy(
            update={
                "last_name": changes.last_name,
                "first_name": changes.first_name,
                "middle_name": changes.middle_name,
                "comment": changes.comment,
            }
        )
        return await self._save_student(updated, payload.group_ids)

    async def update_student_fields(self, student_id: UUID, payload: StudentUpdateRequest) -> StudentDetail:
        await self._members.lock()
        student = await self._require_student(student_id)
        fields = payload.model_dump(exclude_unset=True, exclude={"group_ids"})
        updated = Student.model_validate(student.model_dump() | fields)
        group_ids = None
        if "group_ids" in payload.model_fields_set:
            group_ids = payload.group_ids
            ensure_unique_ids(group_ids, "group_ids")
        return await self._save_student(updated, group_ids, write_fields=bool(fields))

    async def _save_student(
        self, student: Student, group_ids: list[UUID] | None, *, write_fields: bool = True
    ) -> StudentDetail:
        if group_ids is None:
            groups = await self._require_groups(await self._members.list_group_ids(student.id))
        else:
            groups = await self._require_groups(group_ids)
        updated = await self._students.update(student) if write_fields else student
        if group_ids is not None:
            await self._members.replace_for_student(student.id, group_ids)
        return self._to_detail(updated, groups)

    async def delete_student(self, student_id: UUID) -> StudentDeleteResponse:
        await self._members.lock()
        await self._require_student(student_id)
        await self._members.soft_delete_for_student(student_id)
        await self._students.soft_delete(student_id)
        return StudentDeleteResponse()

    async def get_tree(self, search: str | None = None) -> list[StudentTreeSection]:
        terms = self._search_terms(search)
        students = {student.id: student for student in await self._students.list_active()}
        groups = await self._groups.list_active()
        members: dict[UUID, set[UUID]] = {}
        for link in await self._members.list_active():
            if link.student_id in students:
                members.setdefault(link.group_id, set()).add(link.student_id)
        grouped = {student_id for ids in members.values() for student_id in ids}
        matched = sorted((s for s in students.values() if self._matches(s, terms)), key=student_order_key)

        sections: list[StudentTreeSection] = []
        ungrouped = [to_student_card(student) for student in matched if student.id not in grouped]
        if ungrouped or not terms:
            sections.append(StudentTreeSection(group_id=None, name=UNGROUPED_NAME, students=ungrouped))
        # Признак «с учениками» считается по полному составу, а не по результату поиска.
        ordered = sorted(groups, key=lambda group: (not members.get(group.id), *group_order_key(group)))
        for group in ordered:
            group_members = members.get(group.id, set())
            cards = [to_student_card(student) for student in matched if student.id in group_members]
            if cards or not terms:
                sections.append(StudentTreeSection(group_id=group.id, name=group.name, students=cards))
        return sections
