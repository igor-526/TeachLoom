from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from core.entities import Folder

from .base_repository_protocol import BaseRepositoryProtocol


class FolderRepositoryProtocol(BaseRepositoryProtocol[Folder], Protocol):
    """Протокол репозитория папок дерева проектов."""

    async def lock_tree(self) -> None:
        """Берёт транзакционную блокировку всего дерева до конца текущей транзакции."""
        ...

    async def list_children(self, parent_id: UUID | None) -> list[Folder]:
        """Возвращает непосредственных детей папки; при None — папки корня."""
        ...

    async def get_path(self, folder_id: UUID) -> list[Folder]:
        """Возвращает предков папки от корня, без самой папки; для папки корня — пустой список."""
        ...

    async def list_subtrees(self, root_ids: Sequence[UUID]) -> list[Folder]:
        """Возвращает папки поддеревьев с корнями root_ids (включая их), упорядоченные от корней вглубь."""
        ...

    async def set_parent(self, folder_ids: Sequence[UUID], parent_id: UUID | None) -> None:
        """Переносит папки в родителя parent_id (None — корень)."""
        ...

    async def move_children(self, from_parent_id: UUID, to_parent_id: UUID | None) -> None:
        """Переносит всех детей папки from_parent_id в to_parent_id (None — корень)."""
        ...
