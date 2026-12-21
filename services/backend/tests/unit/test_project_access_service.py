from datetime import UTC, datetime, timedelta, timezone, tzinfo
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from core.entities import ProjectAccess
from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from core.schemas import ProjectAccessCookieGrant, ProjectAccessVerification
from core.services import ProjectAccessService
from core.services import project_access_service as service_module
from core.services.project_access_service import ensure_valid_project_name, is_forbidden_path_segment

BASE_URL = "https://slides.example.com/"
FIXED_NOW = datetime(2026, 12, 21, 12, 0, 0, tzinfo=UTC)


class _FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz: tzinfo | None = None) -> _FrozenDatetime:
        return cls.fromtimestamp(FIXED_NOW.timestamp(), tz=tz)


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


async def test_revoke_access_sets_expires_at_now(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service_module, "datetime", _FrozenDatetime)
    service, repo, _ = _make_service()
    access_id = uuid4()
    for expires_at in (None, FIXED_NOW + timedelta(hours=1)):
        repo.reset_mock()
        active = ProjectAccess(id=access_id, project_name="demo", token="t", expires_at=expires_at)
        repo.get_by_id.return_value = active
        res = await service.revoke_access(access_id)
        assert res.status == "ok"
        revoked = repo.update.await_args.args[0]
        assert revoked.id == access_id
        assert revoked.expires_at == FIXED_NOW
        repo.delete.assert_not_awaited()


async def test_revoke_access_not_found_for_missing_and_expired(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service_module, "datetime", _FrozenDatetime)
    service, repo, _ = _make_service()
    repo.get_by_id.return_value = None
    with pytest.raises(NotFoundError, match="Доступ не найден"):
        await service.revoke_access(uuid4())

    # Уже отозванная (expires_at == now) и естественно истёкшая записи не меняются.
    for expires_at in (FIXED_NOW, FIXED_NOW - timedelta(days=1)):
        expired = ProjectAccess(project_name="demo", token="t", expires_at=expires_at)
        repo.get_by_id.return_value = expired
        with pytest.raises(NotFoundError):
            await service.revoke_access(expired.id)
        assert expired.expires_at == expires_at
    repo.update.assert_not_awaited()
    repo.delete.assert_not_awaited()


@pytest.mark.parametrize(
    ("segment", "forbidden"),
    [
        ("", True),
        (".", True),
        ("..", True),
        (".env", True),
        ("a/b", True),
        ("a\\b", True),
        ("a\0b", True),
        ("demo", False),
        ("урок 1", False),
        ("_tl", False),
    ],
)
def test_is_forbidden_path_segment(segment: str, forbidden: bool) -> None:
    assert is_forbidden_path_segment(segment) is forbidden


def test_ensure_valid_project_name() -> None:
    ensure_valid_project_name("урок 1")
    for bad_name in ("", ".", "..", "a/b", "a\\b", "a\0b"):
        with pytest.raises(ClientError, match="Недопустимое имя проекта"):
            ensure_valid_project_name(bad_name)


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
        "/_tl",
        "/_tl/",
        "/_tl/index.html",
        "/%5Ftl/",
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
    assert await service.verify_access("/demo/index.html", is_teacher=True, access_cookie=None) == (
        ProjectAccessVerification(cookie_grant=None, cache_ttl_seconds=300)
    )

    # Без cookie и токена — 401.
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/demo/", is_teacher=False, access_cookie=None)

    # Активный временный токен в query → выдаётся ProjectAccessCookieGrant.
    active = ProjectAccess(project_name="demo", token="tok_ok", expires_at=now + timedelta(seconds=300))
    repo.get_by_token.return_value = active
    result = await service.verify_access("/demo/?token=tok_ok", is_teacher=False, access_cookie=None)
    assert result.cache_ttl_seconds == 0
    grant = result.cookie_grant
    assert isinstance(grant, ProjectAccessCookieGrant)
    assert grant.token == "tok_ok"
    assert grant.project_name == "demo"
    assert 1 <= grant.max_age <= 300

    # Бессрочный токен → max_age = 365 дней.
    perm = ProjectAccess(project_name="demo", token="tok_perm", expires_at=None)
    repo.get_by_token.return_value = perm
    perm_result = await service.verify_access("/demo/?token=tok_perm", is_teacher=False, access_cookie=None)
    assert perm_result.cookie_grant is not None and perm_result.cookie_grant.max_age == 31_536_000
    assert perm_result.cache_ttl_seconds == 0

    # Ассет по валидной cookie бессрочной ссылки: cookie повторно не выставляется, кэш на 5 минут.
    assert await service.verify_access("/demo/assets/1.png", is_teacher=False, access_cookie="tok_perm") == (
        ProjectAccessVerification(cookie_grant=None, cache_ttl_seconds=300)
    )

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


@pytest.mark.parametrize(
    ("seconds_left", "expected_ttl"),
    [(40.7, 40), (299.9, 299), (300.0, 300), (3600.0, 300), (0.4, 0)],
)
async def test_verify_access_cache_ttl_for_temporary_cookie(
    monkeypatch: pytest.MonkeyPatch, seconds_left: float, expected_ttl: int
) -> None:
    monkeypatch.setattr(service_module, "datetime", _FrozenDatetime)
    service, repo, _ = _make_service()
    repo.get_by_token.return_value = ProjectAccess(
        project_name="demo", token="tok_tmp", expires_at=FIXED_NOW + timedelta(seconds=seconds_left)
    )
    result = await service.verify_access("/demo/css/a.css", is_teacher=False, access_cookie="tok_tmp")
    assert result.cookie_grant is None
    assert result.cache_ttl_seconds == expected_ttl


async def test_verify_access_rejects_reserved_project_before_repository() -> None:
    service, repo, _ = _make_service()
    with pytest.raises(UnauthorizedError):
        await service.verify_access("/_tl/heartbeat.js", is_teacher=False, access_cookie="tok")
    repo.get_by_token.assert_not_awaited()
