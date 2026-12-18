from typing import Any, Protocol


class SecurityProtocol(Protocol):
    """Контракт адаптера хеширования паролей и работы с JWT-токенами."""

    def hash_password(self, password: str) -> str: ...

    def verify_password(self, password: str, password_hash: str) -> bool: ...

    def create_access_token(self, subject: str) -> str: ...

    def create_refresh_token(self, subject: str) -> str: ...

    def decode_token(self, token: str) -> dict[str, Any]:
        """Декодирует JWT и проверяет обязательные поля; при ошибке бросает ValueError."""
        ...
