from core.protocols.repositories import WhoamiRepositoryProtocol
from core.schemas.api import WhoamiResponse


class WhoamiService:
    def __init__(self, repository: WhoamiRepositoryProtocol) -> None:
        self._repository = repository

    async def whoami(self, token: str) -> WhoamiResponse:
        return await self._repository.me(token)
