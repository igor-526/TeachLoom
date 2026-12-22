from datetime import UTC, datetime, timedelta
from uuid import UUID

from core.entities import CalendarEvent
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    CalendarEventRepositoryProtocol,
    CalendarWorkspaceRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)
from core.schemas.api import (
    CalendarEventCard,
    CalendarEventCreateRequest,
    CalendarEventDeleteResponse,
    CalendarEventTimeRequest,
)

from .calendar_workspace_service import WORKSPACE_NOT_FOUND_DETAIL

# Неделя сейчас и 6 недель сетки будущего вида «месяц».
MAX_RANGE = timedelta(days=42)
EVENT_NOT_FOUND_DETAIL = "Занятие не найдено"


class CalendarEventService:
    """Сервис-владелец занятий расписания: список за интервал, создание, изменение времени и мягкое удаление."""

    def __init__(
        self,
        event_repository: CalendarEventRepositoryProtocol,
        *,
        workspace_repository: CalendarWorkspaceRepositoryProtocol | None = None,
        student_repository: StudentRepositoryProtocol | None = None,
        group_repository: StudentGroupRepositoryProtocol | None = None,
    ) -> None:
        self._events = event_repository
        # Воркспейсы нужны списку, созданию и изменению времени (блокировка записи), ученики и группы —
        # только созданию; удаление работает только с занятием.
        self._workspace_repository = workspace_repository
        self._student_repository = student_repository
        self._group_repository = group_repository

    @property
    def _workspaces(self) -> CalendarWorkspaceRepositoryProtocol:
        if self._workspace_repository is None:
            raise RuntimeError("CalendarEventService собран без репозитория воркспейсов")
        return self._workspace_repository

    @property
    def _students(self) -> StudentRepositoryProtocol:
        if self._student_repository is None:
            raise RuntimeError("CalendarEventService собран без репозитория учеников")
        return self._student_repository

    @property
    def _groups(self) -> StudentGroupRepositoryProtocol:
        if self._group_repository is None:
            raise RuntimeError("CalendarEventService собран без репозитория групп")
        return self._group_repository

    @staticmethod
    def _to_card(event: CalendarEvent) -> CalendarEventCard:
        return CalendarEventCard(
            id=event.id,
            workspace_id=event.workspace_id,
            student_id=event.student_id,
            group_id=event.group_id,
            starts_at=event.starts_at.astimezone(UTC),
            ends_at=event.ends_at.astimezone(UTC),
        )

    @staticmethod
    def _validate_range(range_start: datetime, range_end: datetime) -> None:
        # Границы недели считает клиент в своём поясе; backend пояс не угадывает.
        if range_start.utcoffset() is None or range_end.utcoffset() is None:
            raise ClientError("Укажите время с часовым поясом")
        if range_end <= range_start:
            raise ClientError("Конец интервала должен быть позже начала")
        if range_end - range_start > MAX_RANGE:
            raise ClientError("Интервал не должен превышать 42 суток")

    async def _require_workspace(self, workspace_id: UUID) -> None:
        if await self._workspaces.get_active(workspace_id) is None:
            raise NotFoundError(WORKSPACE_NOT_FOUND_DETAIL)

    async def _ensure_participant(self, event: CalendarEvent) -> None:
        if event.student_id is not None and not await self._students.get_active_by_ids([event.student_id]):
            raise ClientError("Указан несуществующий ученик")
        if event.group_id is not None and not await self._groups.get_active_by_ids([event.group_id]):
            raise ClientError("Указана несуществующая группа")

    async def list_events(
        self, workspace_id: UUID, range_start: datetime, range_end: datetime
    ) -> list[CalendarEventCard]:
        self._validate_range(range_start, range_end)
        await self._require_workspace(workspace_id)
        events = await self._events.list_active_in_range(
            workspace_id, range_start.astimezone(UTC), range_end.astimezone(UTC)
        )
        return [self._to_card(event) for event in events]

    async def create_event(self, workspace_id: UUID, payload: CalendarEventCreateRequest) -> CalendarEventCard:
        now = datetime.now(UTC)
        event = CalendarEvent(
            workspace_id=workspace_id,
            student_id=payload.student_id,
            group_id=payload.group_id,
            starts_at=payload.starts_at,
            ends_at=payload.ends_at,
            created_at=now,
            updated_at=now,
        )
        # Блокировка воркспейсов не даёт создать занятие в воркспейсе, который удаляется параллельно.
        await self._workspaces.lock()
        await self._require_workspace(workspace_id)
        await self._ensure_participant(event)
        await self._events.create(event)
        return self._to_card(event)

    async def change_event_time(self, event_id: UUID, payload: CalendarEventTimeRequest) -> CalendarEventCard:
        starts_at, ends_at = CalendarEvent.normalize_time(payload.starts_at, payload.ends_at)
        # Перенос может заполнить пустую неделю: он ждёт применение шаблона, которое решает, какие недели пусты.
        await self._workspaces.lock()
        event = await self._events.update_time_active(event_id, starts_at, ends_at)
        if event is None:
            raise NotFoundError(EVENT_NOT_FOUND_DETAIL)
        return self._to_card(event)

    async def delete_event(self, event_id: UUID) -> CalendarEventDeleteResponse:
        if not await self._events.soft_delete_active(event_id):
            raise NotFoundError(EVENT_NOT_FOUND_DETAIL)
        return CalendarEventDeleteResponse()
