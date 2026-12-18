import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import quote

from core.entities import TeacherEntryTicket
from core.exceptions import ClientError, NotFoundError, UnauthorizedError
from core.protocols.repositories import TeacherEntryTicketRepositoryProtocol
from core.protocols.utils import ProjectsReaderProtocol
from core.schemas.api import TeacherEntryResponse

TICKET_NUM_BYTES = 32

INVALID_PROJECT_NAME_DETAIL = "Недопустимое имя проекта"
PROJECT_NOT_FOUND_DETAIL = "Проект не найден"
INVALID_TICKET_DETAIL = "Недействительный тикет входа"


class TeacherEntryService:
    """Сервис-владелец доменной логики одноразового входа преподавателя в презентации."""

    def __init__(
        self,
        repository: TeacherEntryTicketRepositoryProtocol,
        projects_reader: ProjectsReaderProtocol,
        presentations_base_url: str,
        ticket_ttl_seconds: int,
        auth_enabled: bool,
    ) -> None:
        self._repository = repository
        self._projects_reader = projects_reader
        self._presentations_base_url = presentations_base_url.rstrip("/")
        self._ticket_ttl_seconds = ticket_ttl_seconds
        self._auth_enabled = auth_enabled

    def _validate_and_ensure_project(self, project_name: str) -> None:
        if project_name in ("", ".", "..") or any(char in project_name for char in "/\\\0"):
            raise ClientError(INVALID_PROJECT_NAME_DETAIL)
        try:
            self._projects_reader.read(project_name)
        except KeyError as error:
            raise NotFoundError(PROJECT_NOT_FOUND_DETAIL) from error

    @staticmethod
    def _hash_ticket(raw_ticket: str) -> str:
        return hashlib.sha256(raw_ticket.encode("utf-8")).hexdigest()

    async def create_entry(self, project_name: str) -> TeacherEntryResponse:
        self._validate_and_ensure_project(project_name)
        encoded_name = quote(project_name, safe="")
        if not self._auth_enabled:
            return TeacherEntryResponse(url=f"{self._presentations_base_url}/{encoded_name}/")
        now = datetime.now(UTC)
        await self._repository.delete_expired(now)
        raw_ticket = secrets.token_urlsafe(TICKET_NUM_BYTES)
        ticket = TeacherEntryTicket(
            ticket_hash=self._hash_ticket(raw_ticket),
            project_name=project_name,
            expires_at=now + timedelta(seconds=self._ticket_ttl_seconds),
            used_at=None,
            created_at=now,
        )
        await self._repository.create(ticket)
        return TeacherEntryResponse(url=f"{self._presentations_base_url}/_auth/teacher?ticket={raw_ticket}")

    async def exchange_ticket(self, ticket: str | None) -> str:
        if not ticket:
            raise UnauthorizedError(INVALID_TICKET_DETAIL)
        project_name = await self._repository.consume_by_hash(self._hash_ticket(ticket), datetime.now(UTC))
        if project_name is None:
            raise UnauthorizedError(INVALID_TICKET_DETAIL)
        return f"/{quote(project_name, safe='')}/"
