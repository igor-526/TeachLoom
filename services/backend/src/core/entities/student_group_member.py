from uuid import UUID

from pydantic import Field

from .base import Entity, SoftDeleteMixin, TimeStampMixin


class StudentGroupMember(Entity, TimeStampMixin, SoftDeleteMixin):
    """Членство ученика в группе; исключение мягко удаляет строку, повторное добавление создаёт новую."""

    student_id: UUID = Field(default=..., description="Идентификатор ученика")
    group_id: UUID = Field(default=..., description="Идентификатор группы учеников")
