from urllib.parse import quote

from pydantic import TypeAdapter

from core.exceptions import ClientError, NotFoundError
from core.protocols.utils import ProjectsReaderProtocol
from core.schemas.api import ProjectCard, ProjectChange, ProjectDetail

_history = TypeAdapter(list[ProjectChange])


class ProjectsService:
    def __init__(self, reader: ProjectsReaderProtocol, presentations_base_url: str) -> None:
        self.reader = reader
        self.presentations_base_url = presentations_base_url.rstrip("/")

    def list_projects(self) -> list[ProjectCard]:
        cards: list[ProjectCard] = []
        for name in sorted(self.reader.names()):
            try:
                metadata, _ = self._read(name)
                cards.append(ProjectCard.model_validate(metadata))
            except ClientError, NotFoundError, ValueError:
                continue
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
        }
        # Верхнеуровневое sources не валидируется и удаляется до model_validate, чтобы не утекать через extra="allow".
        metadata.pop("sources", None)
        changes = _history.validate_python(metadata.pop("changes", []))
        return metadata, changes
