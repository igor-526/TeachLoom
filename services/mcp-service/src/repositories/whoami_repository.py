from core.schemas.api import WhoamiResponse

from .integration_client import IntegrationClient


class WhoamiRepository(IntegrationClient):
    async def me(self, token: str) -> WhoamiResponse:
        return await self._request("GET", "me", token, WhoamiResponse.model_validate_json)
