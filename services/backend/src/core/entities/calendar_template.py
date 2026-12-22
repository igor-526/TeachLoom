from typing import ClassVar

from pydantic import Field, field_validator

from core.exceptions import ClientError

from .base import Entity, TimeStampMixin, strip_text_field

CALENDAR_TEMPLATE_NAME_MAX_LENGTH = 100


class CalendarTemplate(Entity, TimeStampMixin):
    """Шаблон расписания, общий для всех воркспейсов; уникальность наименования проверяет сервис шаблонов."""

    # Предел ограничивает размер цикла и время блокировки применения, а не чтение расписания.
    MAX_WEEKS: ClassVar[int] = 52

    name: str = Field(
        default=...,
        description=(
            f"Наименование шаблона без пробелов по краям, от 1 до {CALENDAR_TEMPLATE_NAME_MAX_LENGTH} символов"
        ),
    )

    @field_validator("name", mode="before")
    @classmethod
    def _normalize_name(cls, value: object) -> object:
        return strip_text_field(
            value,
            min_length=1,
            max_length=CALENDAR_TEMPLATE_NAME_MAX_LENGTH,
            detail=(
                f"Наименование шаблона должно содержать от 1 до {CALENDAR_TEMPLATE_NAME_MAX_LENGTH} символов "
                "без пробелов по краям"
            ),
        )

    @classmethod
    def check_weeks_count(cls, weeks_count: int) -> None:
        """Проверяет число недель нового шаблона: шаблон создаётся только пустым циклом из 1..52 недель."""
        if not 1 <= weeks_count <= cls.MAX_WEEKS:
            raise ClientError(f"Число недель шаблона должно быть от 1 до {cls.MAX_WEEKS}")
