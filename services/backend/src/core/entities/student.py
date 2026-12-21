from pydantic import Field, field_validator

from .base import Entity, SoftDeleteMixin, TimeStampMixin, strip_text_field

STUDENT_NAME_MAX_LENGTH = 100
STUDENT_COMMENT_MAX_LENGTH = 1000


class Student(Entity, TimeStampMixin, SoftDeleteMixin):
    """Ученик преподавателя; псевдогруппа «Без группы» в БД не хранится и собирается сервисом."""

    last_name: str = Field(
        default="",
        description=(
            f"Фамилия без пробелов по краям, до {STUDENT_NAME_MAX_LENGTH} символов; пустая строка — фамилии нет"
        ),
    )
    first_name: str = Field(
        default=...,
        description=f"Имя без пробелов по краям, от 1 до {STUDENT_NAME_MAX_LENGTH} символов",
    )
    middle_name: str = Field(
        default="",
        description=(
            f"Отчество без пробелов по краям, до {STUDENT_NAME_MAX_LENGTH} символов; пустая строка — отчества нет"
        ),
    )
    comment: str = Field(
        default="",
        description=(
            f"Комментарий без пробелов по краям, до {STUDENT_COMMENT_MAX_LENGTH} символов; "
            "пустая строка — комментария нет"
        ),
    )

    @field_validator("last_name", mode="before")
    @classmethod
    def _normalize_last_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=0,
            max_length=STUDENT_NAME_MAX_LENGTH,
            detail=f"Фамилия не должна превышать {STUDENT_NAME_MAX_LENGTH} символов",
        )

    @field_validator("first_name", mode="before")
    @classmethod
    def _normalize_first_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=1,
            max_length=STUDENT_NAME_MAX_LENGTH,
            detail=f"Имя должно содержать от 1 до {STUDENT_NAME_MAX_LENGTH} символов без пробелов по краям",
        )

    @field_validator("middle_name", mode="before")
    @classmethod
    def _normalize_middle_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=0,
            max_length=STUDENT_NAME_MAX_LENGTH,
            detail=f"Отчество не должно превышать {STUDENT_NAME_MAX_LENGTH} символов",
        )

    @field_validator("comment", mode="before")
    @classmethod
    def _normalize_comment(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=0,
            max_length=STUDENT_COMMENT_MAX_LENGTH,
            detail=f"Комментарий ученика не должен превышать {STUDENT_COMMENT_MAX_LENGTH} символов",
        )
