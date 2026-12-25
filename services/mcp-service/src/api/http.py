import logging

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from utils.integration_token import SECRET_HEADER_BYTES, TOKEN_PATH, current_token

logger = logging.getLogger(__name__)


def bearer_token(headers: list[tuple[bytes, bytes]]) -> str | None:
    values = [value for name, value in headers if name.lower() == b"authorization"]
    if len(values) != 1:
        return None
    parts = values[0].decode("latin-1").split()
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1]
    return None


class TokenMiddleware:
    """Извлекает токен до передачи запроса транспорту и диагностике."""

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        path = scope["path"]
        match = TOKEN_PATH.fullmatch(path)
        token = None
        if match:
            token = match[1]
            route = "/t/***/mcp"
        elif path in {"/mcp", "/mcp/"}:
            token = bearer_token(scope["headers"])
            if token is None:
                response = JSONResponse({"detail": "Токен интеграции не передан"}, status_code=401)
                await response(scope, receive, send)
                logger.info("/mcp 401")
                return
            route = "/mcp"
        else:
            route = "/health" if path == "/health" else "<unknown>"

        if token is not None:
            path = "/mcp"
        elif path != "/health":
            path = "/not-found"
        safe_scope: Scope = {
            **scope,
            "path": path,
            "raw_path": path.encode("ascii"),
            "query_string": b"",
            "headers": [(name, value) for name, value in scope["headers"] if name.lower() not in SECRET_HEADER_BYTES],
        }

        async def log_response(message: Message) -> None:
            if message["type"] == "http.response.start":
                logger.info("%s %s", route, message["status"])
            await send(message)

        marker = current_token.set(token)
        try:
            await self._app(safe_scope, receive, log_response)
        finally:
            current_token.reset(marker)
