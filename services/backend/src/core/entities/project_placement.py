from uuid import UUID

from pydantic import Field

from .base import Entity, TimeStampMixin


class ProjectPlacement(Entity, TimeStampMixin):
    """Размещение проекта из PROJECTS_PATH в папке дерева; размещений в корне не бывает."""

    project_name: str = Field(default=..., description="Имя каталога проекта в PROJECTS_PATH")
    folder_id: UUID = Field(default=..., description="Идентификатор папки, в которой размещён проект")
