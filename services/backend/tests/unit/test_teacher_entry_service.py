import hashlib
from unittest.mock import AsyncMock, Mock
from urllib.parse import parse_qs, urlsplit

import pytest

from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from core.services import TeacherEntryService

BASE_URL = "https://slides.example.com/"


def _make_service(*, auth_enabled: bool, ttl: int = 60) -> tuple[TeacherEntryService, AsyncMock, Mock]:
    repo = AsyncMock()
    reader = Mock()

    def read(name: str) -> dict[str, object]:
        if name not in {"demo", "урок 1"}:
            raise KeyError(name)
        return {"name": name}

    reader.read.side_effect = read
    service = TeacherEntryService(
        repository=repo,
        projects_reader=reader,
        presentations_base_url=BASE_URL,
        ticket_ttl_seconds=ttl,
        auth_enabled=auth_enabled,
    )
    return service, repo, reader


async def test_create_entry_when_auth_disabled_returns_clean_url() -> None:
    service, repo, _ = _make_service(auth_enabled=False)
    result = await service.create_entry("урок 1")
    assert result.url == "https://slides.example.com/%D1%83%D1%80%D0%BE%D0%BA%201/"
    repo.delete_expired.assert_not_called()
    repo.create.assert_not_called()


async def test_create_entry_when_auth_enabled_stores_only_sha256_hash() -> None:
    service, repo, _ = _make_service(auth_enabled=True, ttl=90)
    result = await service.create_entry("demo")
    parsed = urlsplit(result.url)
    assert parsed.scheme == "https" and parsed.netloc == "slides.example.com" and parsed.path == "/_auth/teacher"
    raw_ticket = parse_qs(parsed.query)["ticket"][0]
    assert len(raw_ticket) >= 32

    repo.delete_expired.assert_awaited_once()
    repo.create.assert_awaited_once()
    saved = repo.create.call_args[0][0]
    assert saved.ticket_hash == hashlib.sha256(raw_ticket.encode("utf-8")).hexdigest()
    assert saved.project_name == "demo"
    assert saved.used_at is None
    assert 85 <= (saved.expires_at - saved.created_at).total_seconds() <= 95


@pytest.mark.parametrize("bad_name", ["", ".", "..", "a/b", "a\\b", "a\0b"])
async def test_create_entry_invalid_name(bad_name: str) -> None:
    service, _, reader = _make_service(auth_enabled=True)
    with pytest.raises(ClientError):
        await service.create_entry(bad_name)
    assert not reader.read.called


async def test_create_entry_missing_project() -> None:
    service, repo, _ = _make_service(auth_enabled=True)
    with pytest.raises(NotFoundError):
        await service.create_entry("missing")
    repo.create.assert_not_called()


async def test_exchange_ticket_success_and_failures() -> None:
    service, repo, _ = _make_service(auth_enabled=True)
    for empty in (None, ""):
        with pytest.raises(UnauthorizedError):
            await service.exchange_ticket(empty)

    repo.consume_by_hash.return_value = "урок 1"
    location = await service.exchange_ticket("raw-ticket-123")
    assert location == "/%D1%83%D1%80%D0%BE%D0%BA%201/"
    passed_hash = repo.consume_by_hash.call_args[0][0]
    assert passed_hash == hashlib.sha256(b"raw-ticket-123").hexdigest()

    repo.consume_by_hash.return_value = None
    with pytest.raises(UnauthorizedError):
        await service.exchange_ticket("raw-ticket-123")
