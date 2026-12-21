from __future__ import annotations

from datetime import datetime
from typing import Protocol

from core.entities import ProjectAccess

from .base_repository_protocol import BaseRepositoryProtocol


class ProjectAccessRepositoryProtocol(BaseRepositoryProtocol[ProjectAccess], Protocol):
    """Протокол репозитория ссылок доступа учеников к проектам."""

    async def list_active_by_project_name(self, project_name: str, now: datetime) -> list[ProjectAccess]:
        """Возвращает активные доступы проекта (новые сверху), не удаляя истёкшие из БД."""
        ...

    async def list_by_project_name(self, project_name: str) -> list[ProjectAccess]:
        """Возвращает все доступы проекта любого статуса (включая истёкшие и отозванные), новые сверху."""
        ...

    async def get_by_token(self, token: str) -> ProjectAccess | None:
        """Возвращает запись доступа по точному значению токена либо None."""
        ...
