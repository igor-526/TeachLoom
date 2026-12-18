from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import jwt
import pytest

from utils.security import (
    DEFAULT_PBKDF2_ROUNDS,
    JwtSecurity,
    hash_password,
    is_valid_password_hash,
    verify_password,
)

# Эталонный вектор из документации passlib.hash.pbkdf2_sha256 (29000 раундов).
PASSLIB_VECTOR_PASSWORD = "toomanysecrets"
PASSLIB_VECTOR_HASH = "$pbkdf2-sha256$29000$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk"
TEST_SECRET = "unit-test-jwt-secret-key-32-bytes"


def test_hash_and_verify_password() -> None:
    hashed = hash_password("secret-пароль 123", rounds=1_000)

    assert hashed.startswith("$pbkdf2-sha256$1000$")
    assert is_valid_password_hash(hashed) is True
    assert verify_password("secret-пароль 123", hashed) is True
    assert verify_password("wrong", hashed) is False
    # Случайная соль даёт разные хеши для одного пароля.
    assert hash_password("secret-пароль 123", rounds=1_000) != hashed


def test_hash_password_default_rounds() -> None:
    hashed = hash_password("default-rounds-check")

    assert hashed.startswith(f"$pbkdf2-sha256${DEFAULT_PBKDF2_ROUNDS}$")
    assert verify_password("default-rounds-check", hashed) is True


def test_hash_password_rejects_non_positive_rounds() -> None:
    with pytest.raises(ValueError, match="не меньше 1"):
        hash_password("secret", rounds=0)


def test_verify_password_passlib_compatibility() -> None:
    assert is_valid_password_hash(PASSLIB_VECTOR_HASH) is True
    assert verify_password(PASSLIB_VECTOR_PASSWORD, PASSLIB_VECTOR_HASH) is True
    assert verify_password("other", PASSLIB_VECTOR_HASH) is False


@pytest.mark.parametrize(
    "invalid_hash",
    [
        "",
        "plain-text",
        "pbkdf2-sha256$1000$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha512$1000$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$onlysalt",
        "$pbkdf2-sha256$1000$a$b$extra",
        "$pbkdf2-sha256$0$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$-10$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$abc$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$²$N2YMIWQsBWBMae09x1jrPQ$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$N2YMIWQsBWBMae09x1jrPQ$",
        "$pbkdf2-sha256$1000$bad+char$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$N2YMIWQsBWBMae09x1jrPQ==$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$a$1t8iyB2A.WF/Z5JZv.lfCIhXXN33N23OSgQYThBYRfk",
        "$pbkdf2-sha256$1000$N2YMIWQsBWBMae09x1jrPQ$c2hvcnQ",
    ],
)
def test_invalid_password_hashes(invalid_hash: str) -> None:
    assert is_valid_password_hash(invalid_hash) is False
    assert verify_password("any", invalid_hash) is False


def test_jwt_security_tokens_and_password_methods() -> None:
    security = JwtSecurity(secret_key=TEST_SECRET)

    with patch("utils.security.DEFAULT_PBKDF2_ROUNDS", 1_000):
        hashed = security.hash_password("pw")
    assert security.verify_password("pw", hashed) is True
    assert security.verify_password("bad", hashed) is False

    access = security.create_access_token("teacher")
    refresh = security.create_refresh_token("teacher")
    access_payload = security.decode_token(access)
    refresh_payload = security.decode_token(refresh)

    assert access_payload["sub"] == "teacher"
    assert access_payload["token_type"] == "access"
    assert isinstance(access_payload["exp"], int)
    assert refresh_payload["sub"] == "teacher"
    assert refresh_payload["token_type"] == "refresh"
    assert refresh_payload["exp"] > access_payload["exp"]

    presentations = security.create_presentations_token("teacher")
    presentations_payload = security.decode_token(presentations)
    assert presentations_payload["sub"] == "teacher"
    assert presentations_payload["token_type"] == "presentations_teacher"
    assert presentations_payload["exp"] > access_payload["exp"]


def test_jwt_security_rejects_invalid_expired_and_tampered_tokens() -> None:
    security = JwtSecurity(secret_key=TEST_SECRET)
    other_security = JwtSecurity(secret_key="different-secret-key-32-bytes!!!")

    assert_raises_value_error = pytest.raises(ValueError, match="Недействительный токен")

    with assert_raises_value_error:
        security.decode_token("not-a-jwt")

    foreign_token = other_security.create_access_token("teacher")
    with assert_raises_value_error:
        security.decode_token(foreign_token)

    expired = jwt.encode(
        {"sub": "teacher", "token_type": "access", "exp": datetime.now(UTC) - timedelta(seconds=10)},
        TEST_SECRET,
        algorithm="HS256",
    )
    with assert_raises_value_error:
        security.decode_token(expired)

    missing_claim = jwt.encode(
        {"sub": "teacher", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        TEST_SECRET,
        algorithm="HS256",
    )
    with assert_raises_value_error:
        security.decode_token(missing_claim)

    with patch("utils.security.jwt.decode", return_value="not-a-dict"):
        with assert_raises_value_error:
            security.decode_token("stub")
