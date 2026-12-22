from datetime import UTC, datetime
from uuid import UUID

from core.entities import CalendarTemplate, CalendarTemplateEvent, CalendarTemplateWeek
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    CalendarTemplateEventRepositoryProtocol,
    CalendarTemplateRepositoryProtocol,
    CalendarTemplateWeekRepositoryProtocol,
)
from core.schemas.api import (
    CalendarTemplateWeekCard,
    CalendarTemplateWeekStatusResponse,
    CalendarTemplateWeekSwapRequest,
)

from .calendar_template_service import TEMPLATE_NOT_FOUND_DETAIL

TEMPLATE_WEEK_NOT_FOUND_DETAIL = "Неделя шаблона не найдена"


class CalendarTemplateWeekService:
    """Сервис-владелец недель цикла: список, добавление, копия, очистка, обмен и удаление недели.

    Изменения идут под блокировкой строки шаблона и поддерживают позиции 1..N без пропусков.
    """

    def __init__(
        self,
        template_repository: CalendarTemplateRepositoryProtocol,
        week_repository: CalendarTemplateWeekRepositoryProtocol,
        *,
        template_event_repository: CalendarTemplateEventRepositoryProtocol | None = None,
    ) -> None:
        self._templates = template_repository
        self._weeks = week_repository
        # Нужен только копии и очистке: удаление недели убирает её занятия каскадом БД.
        self._template_event_repository = template_event_repository

    @property
    def _template_events(self) -> CalendarTemplateEventRepositoryProtocol:
        if self._template_event_repository is None:
            raise RuntimeError("CalendarTemplateWeekService собран без репозитория занятий шаблона")
        return self._template_event_repository

    @staticmethod
    def _to_card(week: CalendarTemplateWeek) -> CalendarTemplateWeekCard:
        return CalendarTemplateWeekCard(id=week.id, template_id=week.template_id, position=week.position)

    async def _lock_week(self, week_id: UUID) -> CalendarTemplateWeek:
        week = await self._weeks.get_by_id(week_id)
        if week is None or await self._templates.get_for_update(week.template_id) is None:
            raise NotFoundError(TEMPLATE_WEEK_NOT_FOUND_DETAIL)
        # Пока ждали строку шаблона, неделю могли удалить или сдвинуть: работаем с актуальной строкой.
        locked = await self._weeks.get_by_id(week_id)
        if locked is None:
            raise NotFoundError(TEMPLATE_WEEK_NOT_FOUND_DETAIL)
        return locked

    async def _ensure_room(self, template_id: UUID) -> int:
        count = len(await self._weeks.list_for_template(template_id))
        if count >= CalendarTemplate.MAX_WEEKS:
            raise ClientError(f"В шаблоне не может быть больше {CalendarTemplate.MAX_WEEKS} недель")
        return count

    async def list_weeks(self, template_id: UUID) -> list[CalendarTemplateWeekCard]:
        if await self._templates.get_by_id(template_id) is None:
            raise NotFoundError(TEMPLATE_NOT_FOUND_DETAIL)
        return [self._to_card(week) for week in await self._weeks.list_for_template(template_id)]

    async def add_week(self, template_id: UUID) -> CalendarTemplateWeekCard:
        if await self._templates.get_for_update(template_id) is None:
            raise NotFoundError(TEMPLATE_NOT_FOUND_DETAIL)
        count = await self._ensure_room(template_id)
        now = datetime.now(UTC)
        week = CalendarTemplateWeek(template_id=template_id, position=count + 1, created_at=now, updated_at=now)
        await self._weeks.create(week)
        return self._to_card(week)

    async def duplicate_week(self, week_id: UUID) -> CalendarTemplateWeekCard:
        template_events = self._template_events
        week = await self._lock_week(week_id)
        await self._ensure_room(week.template_id)
        await self._weeks.shift_positions(week.template_id, after_position=week.position, delta=1)
        now = datetime.now(UTC)
        copy = CalendarTemplateWeek(
            template_id=week.template_id, position=week.position + 1, created_at=now, updated_at=now
        )
        await self._weeks.create(copy)
        await template_events.bulk_create(
            [
                CalendarTemplateEvent(
                    week_id=copy.id,
                    student_id=item.student_id,
                    group_id=item.group_id,
                    weekday=item.weekday,
                    start_minute=item.start_minute,
                    end_minute=item.end_minute,
                    created_at=now,
                    updated_at=now,
                )
                for item in await template_events.list_for_week(week.id)
            ]
        )
        return self._to_card(copy)

    async def clear_week(self, week_id: UUID) -> CalendarTemplateWeekStatusResponse:
        template_events = self._template_events
        week = await self._lock_week(week_id)
        await template_events.delete_for_week(week.id)
        return CalendarTemplateWeekStatusResponse()

    async def swap_weeks(
        self, week_id: UUID, payload: CalendarTemplateWeekSwapRequest
    ) -> CalendarTemplateWeekStatusResponse:
        if payload.other_week_id == week_id:
            raise ClientError("Выберите другую неделю для обмена")
        week = await self._lock_week(week_id)
        other = await self._weeks.get_by_id(payload.other_week_id)
        if other is None:
            raise NotFoundError(TEMPLATE_WEEK_NOT_FOUND_DETAIL)
        if other.template_id != week.template_id:
            raise ClientError("Недели принадлежат разным шаблонам")
        await self._weeks.swap_positions(week.id, other.id)
        return CalendarTemplateWeekStatusResponse()

    async def delete_week(self, week_id: UUID) -> CalendarTemplateWeekStatusResponse:
        week = await self._lock_week(week_id)
        if len(await self._weeks.list_for_template(week.template_id)) <= 1:
            raise ClientError("Нельзя удалить единственную неделю шаблона")
        await self._weeks.delete(week.id)
        await self._weeks.shift_positions(week.template_id, after_position=week.position, delta=-1)
        return CalendarTemplateWeekStatusResponse()
