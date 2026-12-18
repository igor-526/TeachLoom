from collections.abc import Mapping
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from pydantic import SecretStr, ValidationError
from pydantic_settings.sources import DotEnvSettingsSource

from settings import WEAK_SECRET_KEYS, AuthSettings, Settings
from utils.security import hash_password

VALID_HASH = hash_password("teacher-secret", rounds=1_000)
VALID_SECRET = "strong-random-secret-key-for-tests-32"


def _auth_settings(**values: Any) -> AuthSettings:
    params: dict[str, Any] = {"_env_file": None, **values}
    return AuthSettings(**params)


def test_auth_disabled_when_hash_missing_or_blank() -> None:
    for raw_hash in (None, "", "   ", "\t\n", SecretStr(""), SecretStr("  ")):
        cfg = _auth_settings(TEACHER_PASSWORD_HASH=raw_hash)
        assert cfg.teacher_password_hash is None
        assert cfg.is_enabled is False
        assert cfg.jwt_algorithm == "HS256"
        assert cfg.access_token_expires_in_minutes == 15
        assert cfg.refresh_token_expires_in_days == 7
        assert cfg.cookie_secure is None


def test_auth_enabled_valid_configuration() -> None:
    cfg = _auth_settings(
        TEACHER_PASSWORD_HASH=f"  {VALID_HASH}  ",
        SECRET_KEY=VALID_SECRET,
        JWT_ALGORITHM="HS256",
        ACCESS_TOKEN_EXPIRES_IN_MINUTES=30,
        REFRESH_TOKEN_EXPIRES_IN_DAYS=14,
        AUTH_COOKIE_SECURE="",
        ENVIRONMENT="production",
    )
    assert cfg.is_enabled is True
    assert cfg.teacher_password_hash is not None
    assert cfg.teacher_password_hash.get_secret_value() == VALID_HASH
    assert cfg.cookie_secure is None

    cfg_secret_str = _auth_settings(
        TEACHER_PASSWORD_HASH=SecretStr(VALID_HASH),
        SECRET_KEY=SecretStr(VALID_SECRET),
        AUTH_COOKIE_SECURE="false",
    )
    assert cfg_secret_str.is_enabled is True
    assert cfg_secret_str.cookie_secure is False


def test_auth_rejects_invalid_hash_without_leaking_value() -> None:
    sentinel = "leaked-broken-hash-999"
    with pytest.raises(ValidationError, match="недопустимый формат") as exc_info:
        _auth_settings(TEACHER_PASSWORD_HASH=sentinel, SECRET_KEY=VALID_SECRET)
    assert sentinel not in str(exc_info.value)


def test_auth_rejects_missing_secret_or_weak_production_secret() -> None:
    with pytest.raises(ValidationError, match="SECRET_KEY обязателен"):
        _auth_settings(TEACHER_PASSWORD_HASH=VALID_HASH)

    with pytest.raises(ValidationError, match="SECRET_KEY обязателен"):
        _auth_settings(TEACHER_PASSWORD_HASH=VALID_HASH, SECRET_KEY="   ")

    for weak in WEAK_SECRET_KEYS:
        if not weak:
            continue
        # В development слабый ключ допускается (кроме пустого).
        assert (
            _auth_settings(
                TEACHER_PASSWORD_HASH=VALID_HASH,
                SECRET_KEY=weak,
                ENVIRONMENT="development",
            ).is_enabled
            is True
        )
        # В production заглушки отклоняются без утечки значения.
        with pytest.raises(ValidationError, match="небезопасное значение") as exc_info:
            _auth_settings(
                TEACHER_PASSWORD_HASH=VALID_HASH,
                SECRET_KEY=weak.upper(),
                ENVIRONMENT="production",
            )
        assert weak not in str(exc_info.value)


def test_auth_rejects_unsupported_algorithm() -> None:
    with pytest.raises(ValidationError, match="HS256"):
        _auth_settings(
            TEACHER_PASSWORD_HASH=VALID_HASH,
            SECRET_KEY=VALID_SECRET,
            JWT_ALGORITHM="HS512",
        )


def test_auth_reads_single_quoted_hash_from_temp_dotenv(tmp_path: Path) -> None:
    env_file = tmp_path / ".env.test"
    env_file.write_text(
        f"TEACHER_PASSWORD_HASH='{VALID_HASH}'\nSECRET_KEY='{VALID_SECRET}'\nAUTH_COOKIE_SECURE=\n",
        encoding="utf-8",
    )

    def read_only_temp(source: DotEnvSettingsSource) -> Mapping[str, str | None]:
        if source.env_file == env_file:
            return source._read_env_file(env_file)
        return {}

    with patch.object(DotEnvSettingsSource, "_read_env_files", new=read_only_temp):
        cfg = AuthSettings(_env_file=env_file)  # type: ignore[call-arg]

    assert cfg.is_enabled is True
    assert cfg.teacher_password_hash is not None
    assert cfg.teacher_password_hash.get_secret_value() == VALID_HASH
    assert cfg.secret_key.get_secret_value() == VALID_SECRET
    assert cfg.cookie_secure is None


def test_cors_origins_rejects_wildcard() -> None:
    invalid_values: list[Any] = ["*", "http://localhost:3400, *", '["*"]', ["http://localhost:3400", "*"]]
    for invalid in invalid_values:
        params: dict[str, Any] = {"_env_file": None, "CORS_ORIGINS": invalid}
        with pytest.raises(ValidationError, match="wildcard"):
            Settings(**params)
