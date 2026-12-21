import ipaddress
from datetime import UTC, datetime, timedelta
from urllib.parse import unquote, urlsplit
from uuid import UUID

from core.entities import AccessSession, ProjectAccess
from core.exceptions import ClientError, UnauthorizedError
from core.protocols.repositories import AccessSessionRepositoryProtocol, ProjectAccessRepositoryProtocol
from core.schemas import AccessSessionCookieGrant
from core.schemas.api import AccessSessionResponse, ProjectAccessSessionsResponse

from .project_access_service import (
    ACCESS_DENIED_DETAIL,
    RESERVED_PROJECT_NAME,
    ensure_valid_project_name,
    is_forbidden_path_segment,
)

MAX_USER_AGENT_LENGTH = 512
MAX_PERIOD = timedelta(days=366)
PING_PATH_TAIL = ["_tl", "ping"]

PERIOD_TIMEZONE_REQUIRED_DETAIL = "Укажите даты периода с часовым поясом"
PERIOD_ORDER_DETAIL = "Начало периода должно быть раньше конца"
PERIOD_TOO_LONG_DETAIL = "Период не должен превышать 366 дней"


class AccessSessionService:
    """Сервис-владелец учёта сессий просмотра презентаций учениками по ссылкам доступа."""

    def __init__(
        self,
        session_repository: AccessSessionRepositoryProtocol,
        access_repository: ProjectAccessRepositoryProtocol,
        session_ttl_minutes: int,
    ) -> None:
        self._session_repository = session_repository
        self._access_repository = access_repository
        self._session_ttl = timedelta(minutes=session_ttl_minutes)

    @staticmethod
    def _parse_ping_uri(original_uri: str | None) -> str:
        if not original_uri:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        parsed = urlsplit(original_uri)
        if parsed.scheme or parsed.netloc or not parsed.path.startswith("/"):
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        segments = parsed.path[1:].split("/")
        if len(segments) != 3 or segments[1:] != PING_PATH_TAIL:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        project_name = unquote(segments[0])
        if is_forbidden_path_segment(project_name) or project_name == RESERVED_PROJECT_NAME:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        return project_name

    @staticmethod
    def _normalize_ip(client_ip: str | None) -> str | None:
        if not client_ip:
            return None
        try:
            return str(ipaddress.ip_address(client_ip.strip()))
        except ValueError:
            return None

    @staticmethod
    def _parse_session_id(session_cookie: str | None) -> UUID | None:
        if not session_cookie:
            return None
        try:
            return UUID(session_cookie)
        except ValueError:
            return None

    async def _require_active_access(self, token: str | None, project_name: str, now: datetime) -> ProjectAccess:
        if not token:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        access = await self._access_repository.get_by_token(token)
        if access is None or access.project_name != project_name:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        if access.expires_at is not None and access.expires_at <= now:
            raise UnauthorizedError(ACCESS_DENIED_DETAIL)
        return access

    async def ping(
        self,
        *,
        original_uri: str | None,
        is_teacher: bool,
        access_cookie: str | None,
        session_cookie: str | None,
        client_ip: str | None,
        user_agent: str | None,
    ) -> AccessSessionCookieGrant | None:
        project_name = self._parse_ping_uri(original_uri)
        # Визиты преподавателя не учитываются. При отключённой защите флаг истинен для всех,
        # а ученик не получает cookie ссылки, поэтому привязать сессию не к чему.
        if is_teacher:
            return None
        now = datetime.now(UTC)
        access = await self._require_active_access(access_cookie, project_name, now)
        ip = self._normalize_ip(client_ip)
        session_id = self._parse_session_id(session_cookie)
        if session_id is not None and await self._session_repository.touch_active(
            session_id,
            access.id,
            active_since=now - self._session_ttl,
            now=now,
            ip=ip,
        ):
            return None
        session = AccessSession(
            project_access_id=access.id,
            started_at=now,
            last_seen_at=now,
            first_ip=ip,
            last_ip=ip,
            user_agent=user_agent[:MAX_USER_AGENT_LENGTH] if user_agent else None,
            ping_count=1,
        )
        await self._session_repository.create(session)
        return AccessSessionCookieGrant(session_id=session.id, project_name=project_name)

    @staticmethod
    def _validate_period(date_from: datetime, date_to: datetime) -> tuple[datetime, datetime]:
        if date_from.utcoffset() is None or date_to.utcoffset() is None:
            raise ClientError(PERIOD_TIMEZONE_REQUIRED_DETAIL)
        start = date_from.astimezone(UTC)
        end = date_to.astimezone(UTC)
        if start >= end:
            raise ClientError(PERIOD_ORDER_DETAIL)
        if end - start > MAX_PERIOD:
            raise ClientError(PERIOD_TOO_LONG_DETAIL)
        return start, end

    @staticmethod
    def _to_session_response(session: AccessSession) -> AccessSessionResponse:
        return AccessSessionResponse(
            id=session.id,
            started_at=session.started_at.astimezone(UTC),
            last_seen_at=session.last_seen_at.astimezone(UTC),
            duration_seconds=int((session.last_seen_at - session.started_at).total_seconds()),
            first_ip=session.first_ip,
            last_ip=session.last_ip,
            user_agent=session.user_agent,
            ping_count=session.ping_count,
        )

    async def list_project_sessions(
        self,
        project_name: str,
        date_from: datetime,
        date_to: datetime,
    ) -> list[ProjectAccessSessionsResponse]:
        ensure_valid_project_name(project_name)
        start, end = self._validate_period(date_from, date_to)
        # Каталог проекта на диске не проверяется: история удалённого проекта остаётся доступной.
        accesses = await self._access_repository.list_by_project_name(project_name)
        if not accesses:
            return []
        sessions = await self._session_repository.list_by_access_ids_in_period(
            [access.id for access in accesses], start, end
        )
        by_access: dict[UUID, list[AccessSessionResponse]] = {}
        for session in sessions:
            by_access.setdefault(session.project_access_id, []).append(self._to_session_response(session))
        return [
            ProjectAccessSessionsResponse(
                access_id=access.id,
                access_name=access.name,
                access_created_at=access.created_at.astimezone(UTC),
                sessions=by_access[access.id],
            )
            for access in accesses
            if access.id in by_access
        ]
