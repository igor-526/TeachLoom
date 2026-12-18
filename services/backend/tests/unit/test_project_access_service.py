from datetime import UTC, datetime, timedelta, timezone
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from core.entities import ProjectAccess
from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from core.schemas import ProjectAccessCookieGrant
from core.services import ProjectAccessService

BASE_URL = "https://slides.example.com/"


def _make_service(existing_projects: set[str] | None = None) -> tuple[ProjectAccessService, AsyncMock, Mock]:
    repo = AsyncMock()
    reader = Mock()
    allowed = existing_projects if existing_projects is not None else {"demo", "урок 1"}

    def read(name: str) -> dict[str, object]:
        if name not in allowed:
            raise KeyError(name)
        return {"name": name}

    reader.read.side_effect = read
    service = ProjectAccessService(repository=repo, projects_reader=reader, presentations_base_url=BASE_URL)
    return service, repo, reader


async def test_list_accesses_returns_active_urls() -> None:
    service, repo, _ = _make_service()
    now = datetime.now(UTC)
    access = ProjectAccess(project_name="урок 1", name="Иван", token="tok123", created_at=now, expires_at=None)
    repo.list_active_by_project_name.return_value = [access]

    result = await service.list_accesses("урок 1")
    assert len(result) == 1
    assert result[0].id == access.id
    assert result[0].url == "https://slides.example.com/%D1%83%D1%80%D0%BE%D0%BA%201/?token=tok123"
    assert not hasattr(result[0], "token")


async def test_create_access_temporary_and_permanent() -> None:
    service, repo, _ = _make_service()
    repo.create.side_effect = lambda entity: entity

    temp = await service.create_access("demo", "  Группа Б  ", 24)
    assert temp.name == "Группа Б"
    assert temp.expires_at is not None
    assert timedelta(hours=23, minutes=59) <= (temp.expires_at - temp.created_at) <= timedelta(hours=24, seconds=5)
    assert temp.url.startswith("https://slides.example.com/demo/?token=")

    perm = await service.create_access("demo", "   ", None)
    assert perm.name is None
    assert perm.expires_at is None


@pytest.mark.parametrize("bad_name", ["", ".", "..", "a/b", "a\\b", "a\0b"])
async def test_invalid_project_name_rejected(bad_name: str) -> None:
    service, _, reader = _make_service()
    with pytest.raises(ClientError):
        await service.list_accesses(bad_name)
    with pytest.raises(ClientError):
        await service.create_access(bad_name, None, None)
    assert not reader.read.called


async def test_missing_project_and_validation_errors() -> None:
    service, _, _ = _make_service()
    with pytest.raises(NotFoundError):
        await service.list_accesses("missing")
    with pytest.raises(NotFoundError):
        await service.create_access("missing", None, None)
    with pytest.raises(ClientError):
        await service.create_access("demo", "x" * 256, None)
    for bad_hours in (0, -5, 87_601):
        with pytest.raises(ClientError):
            await service.create_access("demo", None, bad_hours)


async def test_delete_access_success_and_not_found() -> None:
    service, repo, _ = _make_service()
    access_id = uuid4()
    repo.get_by_id.return_value = ProjectAccess(id=access_id, project_name="demo", token="t")
    res = await service.delete_access(access_id)
    assert res.status == "ok"
    repo.delete.assert_awaited_once_with(access_id)

    repo.get_by_id.return_value = None
    with pytest.raises(NotFoundError):
        await service.delete_access(uuid4())


@pytest.mark.parametrize(
    "bad_uri",
    [
        None,
        "",
        "/",
        "/index.html",
        "/INDEX.HTML",
        "/demo/meta.json",
        "/demo/sub/META.JSON",
        "/demo/.env",
        "/.hidden/index.html",
        "/demo/../secret",
        "/demo/%2e%2e/secret",
        "/demo/./index.html",
        "/demo/a%2fb",
        "/demo/a%5cb",
        "/demo/a%00b",
        "https://evil.com/demo/",
        "//evil.com/demo/",
        "demo/",
    ],
)
async def test_verify_access_rejects_forbidden_uri_even_for_teacher(bad_uri: str | None) -> None:
    service, _, _ = _make_service()
    with pytest.raises(UnauthorizedError):
        await service.verify_access(original_uri=bad_uri, is_teacher=True, access_cookie=None)


async def test_verify_access_teacher_and_student_flows() -> None:
    service, repo, _ = _make_service()
    now = datetime.now(UTC)

    # Преподаватель (или отключённая защита) проходит без выдачи student cookie.
    assert await service.verify_access("/demo/index.html", is_teacher=True, access_cookie=None) is None

    # Без cookie и токена — 401.
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/", is_teacher=False, access_cookie=None)

    # Активный временный токен в query → выдаётся ProjectAccessCookieGrant.
    active = ProjectAccess(project_name="demo", token="tok_ok", expires_at=now + timedelta(seconds=300))
    repo.get_by_token.return_value = active
    grant = await service.verify_access("/demo/?token=tok_ok", is_teacher=False, access_cookie=None)
    assert isinstance(grant, ProjectAccessCookieGrant)
    assert grant.token == "tok_ok"
    assert grant.project_name == "demo"
    assert 1 <= grant.max_age <= 300

    # Бессрочный токен → max_age = 365 дней.
    perm = ProjectAccess(project_name="demo", token="tok_perm", expires_at=None)
    repo.get_by_token.return_value = perm
    perm_grant = await service.verify_access("/demo/?token=tok_perm", is_teacher=False, access_cookie=None)
    assert perm_grant is not None and perm_grant.max_age == 31_536_000

    # Ассет по валидной cookie → None (cookie повторно не выставляется).
    assert await service.verify_access("/demo/assets/1.png", is_teacher=False, access_cookie="tok_perm") is None

    # Чужой проект → 401.
    other = ProjectAccess(project_name="other", token="tok_other", expires_at=None)
    repo.get_by_token.return_value = other
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/?token=tok_other", is_teacher=False, access_cookie=None)
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/", is_teacher=False, access_cookie="tok_other")

    # Истёкший токен → 401.
    expired = ProjectAccess(project_name="demo", token="tok_exp", expires_at=now - timedelta(seconds=1))
    repo.get_by_token.return_value = expired
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/?token=tok_exp", is_teacher=False, access_cookie=None)

    # Несуществующий / удалённый токен → 401.
    repo.get_by_token.return_value = None
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/", is_teacher=False, access_cookie="tok_deleted")


async def test_to_response_normalizes_offsets_to_utc() -> None:
    service, repo, _ = _make_service()
    msk = timezone(timedelta(hours=3))
    created = datetime(2026, 12, 18, 13, 0, 0, tzinfo=msk)
    expires = datetime(2026, 12, 19, 13, 0, 0, tzinfo=msk)
    repo.list_active_by_project_name.return_value = [
        ProjectAccess(project_name="demo", name="Смещение", token="tok_tz", created_at=created, expires_at=expires),
        ProjectAccess(project_name="demo", name="Бессрочно", token="tok_inf", created_at=created, expires_at=None),
    ]

    result = await service.list_accesses("demo")
    assert result[0].created_at == datetime(2026, 12, 18, 10, 0, 0, tzinfo=UTC)
    assert result[0].created_at.tzinfo is UTC
    assert result[0].expires_at == datetime(2026, 12, 19, 10, 0, 0, tzinfo=UTC)
    assert result[0].expires_at is not None and result[0].expires_at.tzinfo is UTC
    assert result[1].created_at.tzinfo is UTC
    assert result[1].expires_at is None
