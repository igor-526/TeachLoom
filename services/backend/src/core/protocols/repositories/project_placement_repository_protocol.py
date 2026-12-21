from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import ProjectPlacement

from .base_repository_protocol import BaseRepositoryProtocol


class ProjectPlacementRepositoryProtocol(BaseRepositoryProtocol[ProjectPlacement], Protocol):
    """Протокол репозитория размещений проектов в папках."""

    async def list_project_names(self, folder_id: UUID) -> list[str]:
        """Возвращает имена проектов, размещённых в папке, включая проекты с исчезнувшими каталогами."""
        ...

    async def list_by_folders(self, folder_ids: Sequence[UUID]) -> list[ProjectPlacement]:
        """Возвращает размещения в наборе папок."""
        ...

    async def delete_in_folder(self, folder_id: UUID, project_names: Sequence[str]) -> None:
        """Удаляет размещения перечисленных проектов в папке."""
        ...

    async def move_to_folder(self, from_folder_id: UUID, to_folder_id: UUID) -> None:
        """Переносит все размещения папки from_folder_id в to_folder_id; дубли в цели снимает вызывающий."""
        ...
