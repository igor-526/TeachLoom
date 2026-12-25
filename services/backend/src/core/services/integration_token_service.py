from datetime import UTC, datetime
from hashlib import sha256
from secrets import compare_digest, token_urlsafe

from core.exceptions import UnauthorizedError
from core.protocols.repositories import IntegrationTokenRepositoryProtocol
from core.schemas.api import IntegrationTokenIssueResponse, IntegrationTokenStatusResponse

INVALID_TOKEN_DETAIL = "Недействительный токен интеграции"


class IntegrationTokenService:
    """Выпускает, отзывает и проверяет токен интеграции преподавателя."""

    def __init__(self, repository: IntegrationTokenRepositoryProtocol) -> None:
        self._repository = repository

    async def get_status(self) -> IntegrationTokenStatusResponse:
        issued_at = await self._repository.get_issued_at()
        return IntegrationTokenStatusResponse(configured=issued_at is not None, issued_at=issued_at)

    async def issue(self) -> IntegrationTokenIssueResponse:
        token = f"tl_{token_urlsafe(32)}"
        issued_at = datetime.now(UTC)
        await self._repository.replace(sha256(token.encode()).hexdigest(), issued_at)
        return IntegrationTokenIssueResponse(token=token, issued_at=issued_at)

    async def revoke(self) -> None:
        await self._repository.revoke()

    async def verify_access(self, token: str | None) -> None:
        if not token:
            raise UnauthorizedError(INVALID_TOKEN_DETAIL)
        token_hash = await self._repository.get_token_hash()
        if token_hash is None or not compare_digest(token_hash, sha256(token.encode()).hexdigest()):
            raise UnauthorizedError(INVALID_TOKEN_DETAIL)
