from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class StudentGroupCard(BaseModel):
    """Карточка группы в списке."""

    id: UUID = Field(description="Group UUID")
    name: str = Field(description="Group name")
    comment: str = Field(description="Comment on the group")


class StudentGroupDetail(StudentGroupCard):
    """Карточка группы с составом."""

    student_ids: list[UUID] = Field(description="UUIDs of the group's active students")


class StudentGroupUpdate(BaseModel):
    """Переданные значения для частичной правки группы."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(default="", description="Group name.")
    comment: str = Field(default="", description="Comment. An empty string clears it.")
    student_ids: list[UUID] = Field(
        default_factory=list,
        description="Replacement member UUIDs. [] clears all members.",
    )


class StudentGroupCreate(StudentGroupUpdate):
    """Поля новой группы."""

    name: str = Field(description="Group name.")
