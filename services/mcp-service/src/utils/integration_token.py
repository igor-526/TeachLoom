import re
from contextvars import ContextVar

current_token: ContextVar[str | None] = ContextVar("integration_token", default=None)
SECRET_HEADERS = {"authorization", "proxy-authorization", "x-integration-token", "cookie", "set-cookie"}
SECRET_HEADER_BYTES = {name.encode("ascii") for name in SECRET_HEADERS}
TOKEN_PATTERN = re.compile(r"tl_[a-zA-Z0-9_-]{43}")
TOKEN_PATH = re.compile(r"^/t/([^/]+)/mcp/?$")


def redact(text: str) -> str:
    token = current_token.get()
    if token:
        text = text.replace(token, "[token]")
    return TOKEN_PATTERN.sub("[token]", text)
