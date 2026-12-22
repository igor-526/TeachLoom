from datetime import UTC, datetime
from uuid import UUID

from core.entities import CalendarTemplateEvent, CalendarTemplateWeek
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    CalendarTemplateEventRepositoryProtocol,
    CalendarTemplateRepositoryProtocol,
    CalendarTemplateWeekRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)
from core.schemas.api import (
    CalendarTemplateEventCard,
    CalendarTemplateEventCreateRequest,
    CalendarTemplateEventDeleteResponse,
    CalendarTemplateEventTimeRequest,
)

from .calendar_template_week_service import TEMPLATE_WEEK_NOT_FOUND_DETAIL

TEMPLATE_EVENT_NOT_FOUND_DETAIL = "Занятие шаблона не найдено"


class CalendarTemplateEventService:
    """Сервис-владелец занятий шаблона: список недели, создание, перенос и физическое удаление."""

    def __init__(
        self,
        template_event_repository: CalendarTemplateEventRepositoryProtocol,
        week_repository: CalendarTemplateWeekRepositoryProtocol,
        *,
        template_repository: CalendarTemplateRepositoryProtocol | None = None,
        student_repository: StudentRepositoryProtocol | None = None,
        group_repository: StudentGroupRepositoryProtocol | None = None,
    ) -> None:
        self._template_events = template_event_repository
        self._weeks = week_repository
        # Шаблоны нужны изменениям (блокировка строки), ученики и группы — только созданию: список
        # и перенос участника не проверяют.
        self._template_repository = template_repository
        self._student_repository = student_repository
        self._group_repository = group_repository

    @property
    def _templates(self) -> CalendarTemplateRepositoryProtocol:
        if self._template_repository is None:
            raise RuntimeError("CalendarTemplateEventService собран без репозитория шаблонов")
        return self._template_repository

    @property
    def _students(self) -> StudentRepositoryProtocol:
        if self._student_repository is None:
            raise RuntimeError("CalendarTemplateEventService собран без репозитория учеников")
        return self._student_repository

    @property
    def _groups(self) -> StudentGroupRepositoryProtocol:
        if self._group_repository is None:
            raise RuntimeError("CalendarTemplateEventService собран без репозитория групп")
        return self._group_repository

    @staticmethod
    def _to_card(event: CalendarTemplateEvent) -> CalendarTemplateEventCard:
        return CalendarTemplateEventCard(
            id=event.id,
            week_id=event.week_id,
            student_id=event.student_id,
            group_id=event.group_id,
            weekday=event.weekday,
            start_minute=event.start_minute,
            end_minute=event.end_minute,
        )

    async def _require_week(self, week_id: UUID) -> CalendarTemplateWeek:
        week = await self._weeks.get_by_id(week_id)
        if week is None:
            raise NotFoundError(TEMPLATE_WEEK_NOT_FOUND_DETAIL)
        return week

    async def _lock_week(self, week_id: UUID) -> None:
        week = await self._require_week(week_id)
        # После ожидания строки шаблона неделя могла исчезнуть каскадом: тогда 404, а не запись в удалённую.
        if await self._templates.get_for_update(week.template_id) is None:
            raise NotFoundError(TEMPLATE_WEEK_NOT_FOUND_DETAIL)
        await self._require_week(week_id)

    async def _lock_event(self, event_id: UUID) -> None:
        event = await self._template_events.get_by_id(event_id)
        week = None if event is None else await self._weeks.get_by_id(event.week_id)
        if week is None or await self._templates.get_for_update(week.template_id) is None:
            raise NotFoundError(TEMPLATE_EVENT_NOT_FOUND_DETAIL)
        if await self._template_events.get_by_id(event_id) is None:
            raise NotFoundError(TEMPLATE_EVENT_NOT_FOUND_DETAIL)

    async def _ensure_participant(self, event: CalendarTemplateEvent) -> None:
        if event.student_id is not None and not await self._students.get_active_by_ids([event.student_id]):
            raise ClientError("Указан несуществующий ученик")
        if event.group_id is not None and not await self._groups.get_active_by_ids([event.group_id]):
            raise ClientError("Указана несуществующая группа")

    async def list_events(self, week_id: UUID) -> list[CalendarTemplateEventCard]:
        await self._require_week(week_id)
        return [self._to_card(event) for event in await self._template_events.list_for_week(week_id)]

    async def create_event(
        self, week_id: UUID, payload: CalendarTemplateEventCreateRequest
    ) -> CalendarTemplateEventCard:
        now = datetime.now(UTC)
        event = CalendarTemplateEvent(
            week_id=week_id,
            student_id=payload.student_id,
            group_id=payload.group_id,
            weekday=payload.weekday,
            start_minute=payload.start_minute,
            end_minute=payload.end_minute,
            created_at=now,
            updated_at=now,
        )
        await self._lock_week(week_id)
        await self._ensure_participant(event)
        await self._template_events.create(event)
        return self._to_card(event)

    async def change_event_time(
        self, event_id: UUID, payload: CalendarTemplateEventTimeRequest
    ) -> CalendarTemplateEventCard:
        CalendarTemplateEvent.check_time(payload.weekday, payload.start_minute, payload.end_minute)
        await self._lock_event(event_id)
        event = await self._template_events.update_time(
            event_id, payload.weekday, payload.start_minute, payload.end_minute
        )
        if event is None:
            raise NotFoundError(TEMPLATE_EVENT_NOT_FOUND_DETAIL)
        return self._to_card(event)

    async def delete_event(self, event_id: UUID) -> CalendarTemplateEventDeleteResponse:
        await self._lock_event(event_id)
        await self._template_events.delete(event_id)
        return CalendarTemplateEventDeleteResponse()
