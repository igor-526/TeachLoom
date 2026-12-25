from typing import Protocol

from core.schemas.api import WhoamiResponse


class WhoamiRepositoryProtocol(Protocol):
    async def me(self, token: str) -> WhoamiResponse: ...
