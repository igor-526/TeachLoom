from typing import Protocol

from core.entities import UserSetting

from .base_repository_protocol import BaseRepositoryProtocol


class UserSettingRepositoryProtocol(BaseRepositoryProtocol[UserSetting], Protocol):
    """Чтение пользовательской настройки с возможностью блокировки до завершения транзакции."""

    async def get_by_key(self, key: str, *, for_update: bool = False) -> UserSetting | None: ...
