import re
from typing import Self

from pydantic import BaseModel, ConfigDict, Field

from core.exceptions import ClientError

TEXT_FILTER_MAX_LENGTH = 200


class TextFilter(BaseModel):
    """Текстовый фильтр списка: регистронезависимое регулярное выражение Python, общее для проектов и папок."""

    model_config = ConfigDict(frozen=True)

    pattern: re.Pattern[str] | None = Field(
        default=None,
        description="Скомпилированное регулярное выражение с re.IGNORECASE; null — фильтр не задан и пропускает всё",
    )

    @classmethod
    def parse(cls, raw: str | None, field_label: str) -> Self:
        """Разбирает значение query-параметра; пустой или пробельный фильтр не применяется."""
        if raw is None or raw.strip() == "":
            return cls()
        if len(raw) > TEXT_FILTER_MAX_LENGTH:
            raise ClientError(f"Фильтр по полю «{field_label}» не должен превышать {TEXT_FILTER_MAX_LENGTH} символов")
        try:
            return cls(pattern=re.compile(raw, re.IGNORECASE))
        except re.error as error:
            raise ClientError(f"Некорректное регулярное выражение в фильтре по полю «{field_label}»") from error

    def matches(self, value: str) -> bool:
        return self.pattern is None or self.pattern.search(value) is not None
