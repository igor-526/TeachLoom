import re
from datetime import UTC, datetime
from urllib.parse import quote

from pydantic import TypeAdapter

from core.exceptions import ClientError, NotFoundError
from core.protocols.utils import ProjectsReaderProtocol
from core.schemas.api import ProjectCard, ProjectChange, ProjectDetail, ProjectLanguage, ProjectSortBy, SortDir

_history = TypeAdapter(list[ProjectChange])
_MAX_REGEX_LENGTH = 200
_ENG_PREFIX_RE = re.compile(r"^eng_", re.IGNORECASE)
_CN_PREFIX_RE = re.compile(r"^cn_", re.IGNORECASE)
_LANGUAGE_SORT_LABELS: dict[ProjectLanguage, str] = {
    ProjectLanguage.EN: "Английский",
    ProjectLanguage.CN: "Китайский",
    ProjectLanguage.UNDEFINED: "Не определено",
}


class ProjectsService:
    """Сервис чтения, фильтрации и сортировки каталога проектов презентаций."""

    def __init__(self, reader: ProjectsReaderProtocol, presentations_base_url: str) -> None:
        self.reader = reader
        self.presentations_base_url = presentations_base_url.rstrip("/")

    @staticmethod
    def _detect_language(project_name: str) -> ProjectLanguage:
        if _ENG_PREFIX_RE.match(project_name):
            return ProjectLanguage.EN
        if _CN_PREFIX_RE.match(project_name):
            return ProjectLanguage.CN
        return ProjectLanguage.UNDEFINED

    @staticmethod
    def _parse_utc_datetime(raw: object) -> datetime:
        if not isinstance(raw, str):
            raise ValueError("Дата должна быть строкой ISO 8601 с часовым поясом")
        parsed = datetime.fromisoformat(raw)
        if parsed.tzinfo is None or parsed.utcoffset() is None:
            raise ValueError("Дата должна содержать явный часовой пояс (Z или ±HH:MM)")
        return parsed.astimezone(UTC)

    @staticmethod
    def _compile_filter_pattern(raw: str | None, field_label: str) -> re.Pattern[str] | None:
        if raw is None or raw.strip() == "":
            return None
        if len(raw) > _MAX_REGEX_LENGTH:
            raise ClientError(f"Фильтр по полю «{field_label}» не должен превышать {_MAX_REGEX_LENGTH} символов")
        try:
            return re.compile(raw, re.IGNORECASE)
        except re.error as error:
            raise ClientError(f"Некорректное регулярное выражение в фильтре по полю «{field_label}»") from error

    @staticmethod
    def _sort_key(card: ProjectCard, sort_by: ProjectSortBy) -> str:
        if sort_by is ProjectSortBy.LANGUAGE:
            return _LANGUAGE_SORT_LABELS[card.language]
        if sort_by is ProjectSortBy.NAME:
            return card.name.casefold()
        return card.description.casefold()

    def list_projects(
        self,
        *,
        languages: list[ProjectLanguage] | None = None,
        name: str | None = None,
        description: str | None = None,
        sort_by: ProjectSortBy | None = None,
        sort_dir: SortDir | None = None,
    ) -> list[ProjectCard]:
        if sort_dir is not None and sort_by is None:
            raise ClientError("Нельзя указать направление сортировки без поля сортировки")
        name_pattern = self._compile_filter_pattern(name, "Наименование")
        description_pattern = self._compile_filter_pattern(description, "Описание")
        allowed_languages = set(languages) if languages else None

        cards: list[ProjectCard] = []
        for project_name in sorted(self.reader.names()):
            try:
                metadata, _ = self._read(project_name)
                card = ProjectCard.model_validate(metadata)
            except ClientError, NotFoundError, ValueError:
                continue
            if allowed_languages is not None and card.language not in allowed_languages:
                continue
            if name_pattern is not None and name_pattern.search(card.name) is None:
                continue
            if description_pattern is not None and description_pattern.search(card.description) is None:
                continue
            cards.append(card)

        if sort_by is not None:
            reverse = (sort_dir or SortDir.ASC) is SortDir.DESC
            # Timsort стабилен: исходный порядок project_name ASC сохраняется как tie-breaker при asc и desc.
            cards.sort(key=lambda card: self._sort_key(card, sort_by), reverse=reverse)
        return cards

    def get_project(self, project_name: str) -> ProjectDetail:
        metadata, changes = self._read(project_name)
        return ProjectDetail.model_validate({**metadata, "changes": changes})

    def _read(self, project_name: str) -> tuple[dict[str, object], list[ProjectChange]]:
        if project_name in ("", ".", "..") or any(char in project_name for char in "/\\\0"):
            raise ClientError("Недопустимое имя проекта")
        try:
            data = self.reader.read(project_name)
        except KeyError as error:
            raise NotFoundError("Проект не найден") from error
        if not isinstance(data, dict):
            raise ValueError("Ожидался объект метаданных")
        metadata: dict[str, object] = {
            **data,
            "project_name": project_name,
            "presentation_url": f"{self.presentations_base_url}/{quote(project_name, safe='')}/",
            "language": self._detect_language(project_name),
        }
        # Верхнеуровневое sources не валидируется и удаляется до model_validate, чтобы не утекать через extra="allow".
        metadata.pop("sources", None)
        for field_name in ("created_at", "updated_at"):
            if field_name not in metadata:
                raise ValueError(f"Отсутствует обязательное поле {field_name}")
            metadata[field_name] = self._parse_utc_datetime(metadata[field_name])

        raw_changes = metadata.pop("changes", [])
        if not isinstance(raw_changes, list):
            raise ValueError("Поле changes должно быть списком")
        normalized_changes: list[dict[str, object]] = []
        for item in raw_changes:
            if not isinstance(item, dict):
                raise ValueError("Элемент changes должен быть объектом")
            if "dt" not in item:
                raise ValueError("Элемент changes должен содержать поле dt")
            normalized_changes.append({**item, "dt": self._parse_utc_datetime(item["dt"])})
        changes = _history.validate_python(normalized_changes)
        return metadata, changes
