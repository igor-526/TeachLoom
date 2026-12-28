import logging
from collections.abc import Callable

import httpx2
from pydantic import BaseModel

from core.exceptions import IntegrationError
from utils.integration_token import redact

logger = logging.getLogger(__name__)


class IntegrationClient:
    def __init__(self, client: httpx2.AsyncClient) -> None:
        self._client = client

    async def _request[T](
        self,
        method: str,
        endpoint: str,
        token: str,
        decode: Callable[[bytes], T],
        *,
        search: str | None = None,
        payload: BaseModel | None = None,
    ) -> T:
        response = await self._send(method, endpoint, token, search=search, payload=payload)
        try:
            return decode(response.content)
        except ValueError:
            raise IntegrationError("Backend TeachLoom вернул неожиданный формат ответа") from None

    async def _send(
        self,
        method: str,
        endpoint: str,
        token: str,
        *,
        search: str | None = None,
        payload: BaseModel | None = None,
    ) -> httpx2.Response:
        try:
            response = await self._client.request(
                method,
                f"/api/integrations/{endpoint}",
                headers={"X-Integration-Token": token},
                params={"search": search} if search is not None else None,
                json=payload.model_dump(mode="json", exclude_unset=True) if payload is not None else None,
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
