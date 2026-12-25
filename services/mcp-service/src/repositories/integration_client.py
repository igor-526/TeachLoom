import logging

import httpx2

from core.exceptions import IntegrationError
from utils.integration_token import redact

logger = logging.getLogger(__name__)


class IntegrationClient:
    def __init__(self, client: httpx2.AsyncClient) -> None:
        self._client = client

    async def _send(self, method: str, endpoint: str, token: str) -> httpx2.Response:
        try:
            response = await self._client.request(
                method,
                f"/api/integrations/{endpoint}",
                headers={"X-Integration-Token": token},
            )
        except httpx2.TimeoutException:
            # При таймауте записи backend мог уже применить изменение.
            if method in {"POST", "DELETE"}:
                raise IntegrationError(
                    "Время ожидания истекло. Перед повтором проверьте состояние в TeachLoom"
                ) from None
            raise IntegrationError("Истекло время ожидания ответа TeachLoom") from None
        except (httpx2.HTTPError, UnicodeError) as exc:
            logger.warning("Сбой вызова backend (%s)", type(exc).__name__)
            raise IntegrationError("Backend TeachLoom временно недоступен") from None
        if response.is_success:
            return response
        try:
            detail = response.json()["detail"]
        except ValueError, KeyError, TypeError:
            detail = None
        if isinstance(detail, str) and detail.strip():
            raise IntegrationError(redact(detail))
        raise IntegrationError(f"Backend TeachLoom отклонил запрос (HTTP {response.status_code})")
