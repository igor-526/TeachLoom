from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class StudentCard(BaseModel):
    """Карточка ученика в списке и дереве."""

    id: UUID = Field(description="Student UUID")
    last_name: str = Field(description="Student surname")
    first_name: str = Field(description="Student given name")
    middle_name: str = Field(description="Student middle name or patronymic")
    comment: str = Field(description="Comment on the student")


class StudentDetail(StudentCard):
    """Карточка ученика с его группами."""

    group_ids: list[UUID] = Field(description="UUIDs of the student's active groups")


class StudentTreeSection(BaseModel):
    """Вычисленная backend секция дерева учеников."""

    group_id: UUID | None = Field(description="Group UUID, or null for the Ungrouped section")
    name: str = Field(description="Section name")
    students: list[StudentCard] = Field(description="Active students in the section")


class StudentUpdate(BaseModel):
    """Переданные значения для частичной правки ученика."""

    model_config = ConfigDict(extra="forbid")

    last_name: str = Field(default="", description="Surname. An empty string clears it.")
    first_name: str = Field(default="", description="Given name.")
    middle_name: str = Field(default="", description="Middle name or patronymic. An empty string clears it.")
    comment: str = Field(default="", description="Comment. An empty string clears it.")
    group_ids: list[UUID] = Field(default_factory=list, description="Replacement group UUIDs. [] clears all groups.")


class StudentCreate(StudentUpdate):
    """Поля новой карточки ученика."""

    first_name: str = Field(description="Given name.")


class DeleteResponse(BaseModel):
    """Подтверждение мягкого удаления карточки."""

    status: Literal["ok"] = Field(description="Successful deletion status")
