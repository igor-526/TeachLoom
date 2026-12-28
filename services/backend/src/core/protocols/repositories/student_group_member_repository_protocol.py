from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import StudentGroupMember

from .base_repository_protocol import BaseRepositoryProtocol


class StudentGroupMemberRepositoryProtocol(BaseRepositoryProtocol[StudentGroupMember], Protocol):
    """Протокол репозитория членства учеников в группах.

    Активная связь — не удалённая строка у не удалённых ученика и группы.
    """

    async def lock(self) -> None:
        """Берёт транзакционную блокировку изменений учеников и групп до конца текущей транзакции."""
        ...

    async def list_active(self) -> list[StudentGroupMember]:
        """Возвращает все активные связи."""
        ...

    async def list_group_ids(self, student_id: UUID) -> list[UUID]:
        """Возвращает группы ученика по активным связям, без гарантии порядка."""
        ...

    async def list_student_ids(self, group_id: UUID) -> list[UUID]:
        """Возвращает учеников группы по активным связям, без гарантии порядка."""
        ...

    async def replace_for_student(self, student_id: UUID, group_ids: Sequence[UUID]) -> None:
        """Приводит набор групп ученика к group_ids: лишние связи мягко удаляет, недостающие добавляет."""
        ...

    async def replace_for_group(self, group_id: UUID, student_ids: Sequence[UUID]) -> None:
        """Приводит состав группы к student_ids: лишние связи мягко удаляет, недостающие добавляет."""
        ...

    async def soft_delete_for_student(self, student_id: UUID) -> None:
        """Мягко удаляет все не удалённые связи ученика."""
        ...

    async def soft_delete_pair(self, group_id: UUID, student_id: UUID) -> None:
        """Мягко удаляет активную связь указанного ученика с указанной группой."""
        ...

    async def soft_delete_for_group(self, group_id: UUID) -> None:
        """Мягко удаляет все не удалённые связи группы."""
        ...
