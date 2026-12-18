"""Адаптер хеширования паролей (pbkdf2-sha256, совместим с passlib) и stateless JWT."""

import base64
import binascii
import hashlib
import hmac
import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

PBKDF2_PREFIX = "pbkdf2-sha256"
DEFAULT_PBKDF2_ROUNDS = 600_000
DEFAULT_SALT_BYTES = 16
SHA256_DIGEST_BYTES = hashlib.sha256().digest_size
# Алфавит adapted base64 из passlib: '.' вместо '+', без символов дополнения '='.
_AB64_RE = re.compile(r"^[A-Za-z0-9./]+$")


def _ab64_encode(data: bytes) -> str:
    return base64.b64encode(data).replace(b"+", b".").rstrip(b"=").decode("ascii")


def _ab64_decode(value: str) -> bytes | None:
    if not value or len(value) % 4 == 1 or not _AB64_RE.fullmatch(value):
        return None
    padded = value.replace(".", "+") + "=" * ((4 - len(value) % 4) % 4)
    try:
        return base64.b64decode(padded, validate=True)
    except binascii.Error, ValueError:
        return None


def _parse_password_hash(password_hash: str) -> tuple[int, bytes, bytes] | None:
    parts = password_hash.split("$")
    if len(parts) != 5 or parts[0] != "" or parts[1] != PBKDF2_PREFIX:
        return None
    rounds_raw, salt_raw, digest_raw = parts[2], parts[3], parts[4]
    if not rounds_raw or not rounds_raw.isascii() or not rounds_raw.isdigit():
        return None
    rounds = int(rounds_raw)
    if rounds < 1:
        return None
    salt = _ab64_decode(salt_raw)
    digest = _ab64_decode(digest_raw)
    if salt is None or digest is None or not salt or len(digest) != SHA256_DIGEST_BYTES:
        return None
    return rounds, salt, digest


def is_valid_password_hash(password_hash: str) -> bool:
    """Проверяет соответствие строки формату $pbkdf2-sha256$<rounds>$<ab64_salt>$<ab64_digest>."""
    return _parse_password_hash(password_hash) is not None


def hash_password(password: str, rounds: int = DEFAULT_PBKDF2_ROUNDS) -> str:
    """Хеширует пароль в формате passlib pbkdf2-sha256 со случайной 16-байтной солью."""
    if rounds < 1:
        raise ValueError("Количество раундов PBKDF2 должно быть не меньше 1")
    salt = secrets.token_bytes(DEFAULT_SALT_BYTES)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
    return f"${PBKDF2_PREFIX}${rounds}${_ab64_encode(salt)}${_ab64_encode(digest)}"


def verify_password(password: str, password_hash: str) -> bool:
    """Сверяет пароль с хешем pbkdf2-sha256 за постоянное время."""
    parsed = _parse_password_hash(password_hash)
    if parsed is None:
        return False
    rounds, salt, expected_digest = parsed
    derived = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds, dklen=len(expected_digest))
    return hmac.compare_digest(derived, expected_digest)


class JwtSecurity:
    """Реализация SecurityProtocol на базе stdlib pbkdf2_hmac и PyJWT."""

    def __init__(
        self,
        secret_key: str,
        algorithm: str = "HS256",
        access_token_expires_in_minutes: int = 15,
        refresh_token_expires_in_days: int = 7,
    ) -> None:
        self._secret_key = secret_key
        self._algorithm = algorithm
        self._access_token_ttl = timedelta(minutes=access_token_expires_in_minutes)
        self._refresh_token_ttl = timedelta(days=refresh_token_expires_in_days)

    def hash_password(self, password: str) -> str:
        return hash_password(password)

    def verify_password(self, password: str, password_hash: str) -> bool:
        return verify_password(password, password_hash)

    def _create_token(self, subject: str, token_type: str, expires_delta: timedelta) -> str:
        payload = {
            "sub": subject,
            "exp": datetime.now(UTC) + expires_delta,
            "token_type": token_type,
        }
        return jwt.encode(payload, self._secret_key, algorithm=self._algorithm)

    def create_access_token(self, subject: str) -> str:
        return self._create_token(subject, "access", self._access_token_ttl)

    def create_refresh_token(self, subject: str) -> str:
        return self._create_token(subject, "refresh", self._refresh_token_ttl)

    def create_presentations_token(self, subject: str) -> str:
        return self._create_token(subject, "presentations_teacher", self._refresh_token_ttl)

    def decode_token(self, token: str) -> dict[str, Any]:
        try:
            payload = jwt.decode(
                token,
                self._secret_key,
                algorithms=[self._algorithm],
                options={"require": ["exp", "sub", "token_type"]},
            )
        except jwt.InvalidTokenError as error:
            raise ValueError("Недействительный токен") from error
        if not isinstance(payload, dict):
            raise ValueError("Недействительный токен")
        return payload
