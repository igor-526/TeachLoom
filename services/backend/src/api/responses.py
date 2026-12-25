"""Общие описания HTTP-ошибок для OpenAPI без импорта main."""

from typing import Any

NO_STORE_HEADER = "no-store"

ERROR_CONTENT: dict[str, Any] = {
    "application/json": {
        "schema": {
            "type": "object",
            "properties": {"detail": {"type": "string"}},
            "required": ["detail"],
            "additionalProperties": False,
        }
    }
}

UNAUTHORIZED_RESPONSE: dict[int | str, dict[str, Any]] = {
    401: {"description": "Unauthorized", "content": ERROR_CONTENT},
}
