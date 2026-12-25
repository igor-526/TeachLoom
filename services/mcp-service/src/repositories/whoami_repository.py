from core.exceptions import IntegrationError
from core.schemas.api import WhoamiResponse

from .integration_client import IntegrationClient


class WhoamiRepository(IntegrationClient):
    async def me(self, token: str) -> WhoamiResponse:
        response = await self._send("GET", "me", token)
        try:
            return WhoamiResponse.model_validate_json(response.content)
        except ValueError:
            raise IntegrationError("Backend TeachLoom вернул неожиданный формат ответа") from None
