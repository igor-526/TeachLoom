from pydantic import Field, field_validator

from .base import Entity, SoftDeleteMixin, TimeStampMixin, strip_text_field

STUDENT_GROUP_NAME_MAX_LENGTH = 100
STUDENT_GROUP_COMMENT_MAX_LENGTH = 1000


class StudentGroup(Entity, TimeStampMixin, SoftDeleteMixin):
    """Группа учеников; уникальность наименования и резерв «Без группы» проверяет сервис групп."""

    name: str = Field(
        default=...,
        description=f"Наименование группы без пробелов по краям, от 1 до {STUDENT_GROUP_NAME_MAX_LENGTH} символов",
    )
    comment: str = Field(
        default="",
        description=(
            f"Комментарий группы без пробелов по краям, до {STUDENT_GROUP_COMMENT_MAX_LENGTH} символов; "
            "пустая строка — комментария нет"
        ),
    )

    @field_validator("name", mode="before")
    @classmethod
    def _normalize_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=1,
            max_length=STUDENT_GROUP_NAME_MAX_LENGTH,
            detail=(
                f"Наименование группы должно содержать от 1 до {STUDENT_GROUP_NAME_MAX_LENGTH} символов "
                "без пробелов по краям"
            ),
        )

    @field_validator("comment", mode="before")
    @classmethod
    def _normalize_comment(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=0,
            max_length=STUDENT_GROUP_COMMENT_MAX_LENGTH,
            detail=f"Комментарий группы не должен превышать {STUDENT_GROUP_COMMENT_MAX_LENGTH} символов",
        )
