from pydantic import Field, field_validator

from .base import Entity, SoftDeleteMixin, TimeStampMixin, strip_text_field

CALENDAR_WORKSPACE_NAME_MAX_LENGTH = 100


class CalendarWorkspace(Entity, TimeStampMixin, SoftDeleteMixin):
    """Воркспейс (календарь) расписания; уникальность наименования и защиту основного проверяет сервис."""

    name: str = Field(
        default=...,
        description=(
            f"Наименование воркспейса без пробелов по краям, от 1 до {CALENDAR_WORKSPACE_NAME_MAX_LENGTH} символов"
        ),
    )

    @field_validator("name", mode="before")
    @classmethod
    def _normalize_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=1,
            max_length=CALENDAR_WORKSPACE_NAME_MAX_LENGTH,
            detail=(
                f"Наименование воркспейса должно содержать от 1 до {CALENDAR_WORKSPACE_NAME_MAX_LENGTH} символов "
                "без пробелов по краям"
            ),
        )
