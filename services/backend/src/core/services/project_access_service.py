import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, quote, unquote, urlsplit
from uuid import UUID

from core.entities import ProjectAccess
from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from core.protocols.repositories import ProjectAccessRepositoryProtocol
from core.protocols.utils import ProjectsReaderProtocol
from core.schemas import ProjectAccessCookieGrant, ProjectAccessVerification
from core.schemas.api import ProjectAccessActionResponse, ProjectAccessResponse

MAX_ACCESS_NAME_LENGTH = 255
MAX_DURATION_HOURS = 87_600
PERMANENT_COOKIE_MAX_AGE_SECONDS = 31_536_000
TOKEN_NUM_BYTES = 32
# Решение проверки nginx кэширует не дольше 5 минут: на этот срок отзыв ссылки может запаздывать.
VERIFY_CACHE_MAX_SECONDS = 300
# Префикс служебных ресурсов nginx (`/_tl/heartbeat.js`, `/<project>/_tl/ping`); проект с таким именем не открывается.
RESERVED_PROJECT_NAME = "_tl"

INVALID_PROJECT_NAME_DETAIL = "Недопустимое имя проекта"
PROJECT_NOT_FOUND_DETAIL = "Проект не найден"
ACCESS_NOT_FOUND_DETAIL = "Доступ не найден"
ACCESS_DENIED_DETAIL = "Доступ запрещён"
INVALID_DURATION_DETAIL = "Длительность доступа должна быть от 1 до 87600 часов"
INVALID_ACCESS_NAME_DETAIL = "Наименование доступа не должно превышать 255 символов"


def is_forbidden_path_segment(decoded: str) -> bool:
    """Сегмент пути, который нельзя отдавать: пустой, `.`/`..`, скрытый или с разделителями/нулевым байтом."""
    return decoded in ("", ".", "..") or decoded.startswith(".") or any(char in decoded for char in "/\\\0")


def ensure_valid_project_name(project_name: str) -> None:
    """Отклоняет имя проекта из пути API, которое может выйти за пределы каталога проектов."""
    if project_name in ("", ".", "..") or any(char in project_name for char in "/\\\0"):
        raise ClientError(INVALID_PROJECT_NAME_DETAIL)


class ProjectAccessService:
    """Сервис-владелец доменной логики ссылок доступа учеников к проектам."""

    def __init__(
        self,
        repository: ProjectAccessRepositoryProtocol,
        projects_reader: ProjectsReaderProtocol,
        presentations_base_url: str,
    ) -> None:
        self._repository = repository
        self._projects_reader = projects_reader
        self._presentations_base_url = presentations_base_url.rstrip("/")

    def _validate_and_ensure_project(self, project_name: str) -> None:
        ensure_valid_project_name(project_name)
        try:
            self._projects_reader.read(project_name)
        except KeyError as error:
            raise NotFoundError(PROJECT_NOT_FOUND_DETAIL) from error

    def _build_access_url(self, project_name: str, token: str) -> str:
        return f"{self._presentations_base_url}/{quote(project_name, safe='')}/?token={token}"

    def _to_response(self, access: ProjectAccess) -> ProjectAccessResponse:
        return ProjectAccessResponse(
            id=access.id,
            project_name=access.project_name,
            name=access.name,
            url=self._build_access_url(access.project_name, access.token),
            created_at=access.created_at.astimezone(UTC),
            expires_at=access.expires_at.astimezone(UTC) if access.expires_at is not None else None,
        )

    @staticmethod
    def _parse_original_uri(original_uri: str | None) -> tuple[str, str | None]:
        if not original_uri:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        parsed = urlsplit(original_uri)
        if parsed.scheme or parsed.netloc:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        raw_path = parsed.path
        if not raw_path.startswith("/") or raw_path == "/":
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        raw_segments = [segment for segment in raw_path.split("/") if segment != ""]
        if not raw_segments:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        for raw_segment in raw_segments:
            decoded = unquote(raw_segment)
            if is_forbidden_path_segment(decoded) or decoded.lower() == "meta.json":
                raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        project_name = unquote(raw_segments[0])
        if project_name == RESERVED_PROJECT_NAME:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        if len(raw_segments) == 1 and project_name.lower() == "index.html":
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        query_tokens = parse_qs(parsed.query, keep_blank_values=False).get("token")
        query_token = query_tokens[0] if query_tokens else None
        return project_name, query_token

    async def _require_active_access(self, token: str, project_name: str, now: datetime) -> ProjectAccess:
        access = await self._repository.get_by_token(token)
        if access is None or access.project_name != project_name:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        if access.expires_at is not None and access.expires_at <= now:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        return access

    @staticmethod
    def _cache_ttl_seconds(access: ProjectAccess, now: datetime) -> int:
        if access.expires_at is None:
            return VERIFY_CACHE_MAX_SECONDS
        # Дробная часть отбрасывается, чтобы кэш nginx не пережил срок временной ссылки.
        return min(VERIFY_CACHE_MAX_SECONDS, int((access.expires_at - now).total_seconds()))

    async def list_accesses(self, project_name: str) -> list[ProjectAccessResponse]:
        self._validate_and_ensure_project(project_name)
        items = await self._repository.list_active_by_project_name(project_name, datetime.now(UTC))
        return [self._to_response(item) for item in items]

    async def create_access(
        self,
        project_name: str,
        name: str | None,
        duration_hours: int | None,
    ) -> ProjectAccessResponse:
        self._validate_and_ensure_project(project_name)
        normalized_name = name.strip() if name is not None else None
        if normalized_name == "":
            normalized_name = None
        if normalized_name is not None and len(normalized_name) > MAX_ACCESS_NAME_LENGTH:
            raise ClientError(INVALID_ACCESS_NAME_DETAIL)
        if duration_hours is not None and (duration_hours <= 0 or duration_hours > MAX_DURATION_HOURS):
            raise ClientError(INVALID_DURATION_DETAIL)
        now = datetime.now(UTC)
        expires_at = now + timedelta(hours=duration_hours) if duration_hours is not None else None
        entity = ProjectAccess(
            project_name=project_name,
            name=normalized_name,
            token=secrets.token_urlsafe(TOKEN_NUM_BYTES),
            expires_at=expires_at,
            created_at=now,
        )
        created = await self._repository.create(entity)
        return self._to_response(created)

    async def revoke_access(self, access_id: UUID) -> ProjectAccessActionResponse:
        now = datetime.now(UTC)
        existing = await self._repository.get_by_id(access_id)
        if existing is None or (existing.expires_at is not None and existing.expires_at <= now):
            raise NotFoundError(ACCESS_NOT_FOUND_DETAIL)
        # Запись не удаляется: к ней привязана история сессий просмотра.
        await self._repository.update(existing.model_copy(update={"expires_at": now}))
        return ProjectAccessActionResponse()

    async def verify_access(
        self,
        original_uri: str | None,
        is_teacher: bool,
        access_cookie: str | None,
    ) -> ProjectAccessVerification:
        project_name, query_token = self._parse_original_uri(original_uri)
        if is_teacher:
            return ProjectAccessVerification(cookie_grant=None, cache_ttl_seconds=VERIFY_CACHE_MAX_SECONDS)
        now = datetime.now(UTC)
        if query_token is not None:
            access = await self._require_active_access(query_token, project_name, now)
            max_age = (
                PERMANENT_COOKIE_MAX_AGE_SECONDS
                if access.expires_at is None
                else max(1, int((access.expires_at - now).total_seconds()))
            )
            grant = ProjectAccessCookieGrant(token=access.token, project_name=project_name, max_age=max_age)
            # Ответ с Set-Cookie не кэшируется: иначе другой ученик получил бы решение без своей cookie.
            return ProjectAccessVerification(cookie_grant=grant, cache_ttl_seconds=0)
        if access_cookie:
            access = await self._require_active_access(access_cookie, project_name, now)
            return ProjectAccessVerification(cookie_grant=None, cache_ttl_seconds=self._cache_ttl_seconds(access, now))
        raise UnauthorizedError(ACCESS_DENIED_DETAIL)
