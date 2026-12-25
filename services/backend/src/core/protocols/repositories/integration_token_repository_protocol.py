from datetime import datetime
from typing import Protocol


class IntegrationTokenRepositoryProtocol(Protocol):
    """Хранилище единственного токена интеграции."""

    async def get_issued_at(self) -> datetime | None: ...

    async def get_token_hash(self) -> str | None: ...

    async def replace(self, token_hash: str, issued_at: datetime) -> None: ...

    async def revoke(self) -> None: ...
