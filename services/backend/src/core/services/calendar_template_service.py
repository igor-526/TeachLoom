from collections.abc import Iterable
from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from core.entities import CalendarEvent, CalendarTemplate, CalendarTemplateEvent, CalendarTemplateWeek
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import (
    CalendarEventRepositoryProtocol,
    CalendarTemplateEventRepositoryProtocol,
    CalendarTemplateRepositoryProtocol,
    CalendarTemplateWeekRepositoryProtocol,
    CalendarWorkspaceRepositoryProtocol,
    StudentGroupRepositoryProtocol,
    StudentRepositoryProtocol,
)
from core.schemas.api import (
    CalendarTemplateApplyRequest,
    CalendarTemplateApplyResponse,
    CalendarTemplateCard,
    CalendarTemplateCreateRequest,
    CalendarTemplateDeleteResponse,
    CalendarTemplateRenameRequest,
)

from .calendar_workspace_service import WORKSPACE_NOT_FOUND_DETAIL
from .student_service import fold_text

TEMPLATE_NOT_FOUND_DETAIL = "Шаблон не найден"
# Предел одного применения: ограничивает размер запроса и время удержания блокировки записи расписания.
APPLY_MAX_WEEKS = 52
WEEK = timedelta(days=7)


class CalendarTemplateService:
    """Сервис-владелец шаблонов: список, создание пустого цикла, переименование, удаление и применение."""

    def __init__(
        self,
        template_repository: CalendarTemplateRepositoryProtocol,
        *,
        week_repository: CalendarTemplateWeekRepositoryProtocol | None = None,
        template_event_repository: CalendarTemplateEventRepositoryProtocol | None = None,
        workspace_repository: CalendarWorkspaceRepositoryProtocol | None = None,
        event_repository: CalendarEventRepositoryProtocol | None = None,
        student_repository: StudentRepositoryProtocol | None = None,
        group_repository: StudentGroupRepositoryProtocol | None = None,
    ) -> None:
        self._templates = template_repository
        # Недели нужны созданию и применению, остальные репозитории — только применению: список,
        # переименование и удаление собираются без них (недели и занятия удаляет каскад БД).
        self._week_repository = week_repository
        self._template_event_repository = template_event_repository
        self._workspace_repository = workspace_repository
        self._event_repository = event_repository
        self._student_repository = student_repository
        self._group_repository = group_repository

    @property
    def _weeks(self) -> CalendarTemplateWeekRepositoryProtocol:
        if self._week_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория недель шаблона")
        return self._week_repository

    @property
    def _template_events(self) -> CalendarTemplateEventRepositoryProtocol:
        if self._template_event_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория занятий шаблона")
        return self._template_event_repository

    @property
    def _workspaces(self) -> CalendarWorkspaceRepositoryProtocol:
        if self._workspace_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория воркспейсов")
        return self._workspace_repository

    @property
    def _events(self) -> CalendarEventRepositoryProtocol:
        if self._event_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория занятий")
        return self._event_repository

    @property
    def _students(self) -> StudentRepositoryProtocol:
        if self._student_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория учеников")
        return self._student_repository

    @property
    def _groups(self) -> StudentGroupRepositoryProtocol:
        if self._group_repository is None:
            raise RuntimeError("CalendarTemplateService собран без репозитория групп")
        return self._group_repository

    @staticmethod
    def _to_card(template: CalendarTemplate) -> CalendarTemplateCard:
        return CalendarTemplateCard(id=template.id, name=template.name)

    @staticmethod
    def _order_key(template: CalendarTemplate) -> tuple[str, str]:
        return (fold_text(template.name), str(template.id))

    async def _ensure_name_free(self, name: str, *, exclude: UUID | None = None) -> None:
        key = fold_text(name)
        for template in await self._templates.get_all():
            if template.id != exclude and fold_text(template.name) == key:
                raise ClientError("Шаблон с таким наименованием уже есть")

    async def _lock_template(self, template_id: UUID) -> CalendarTemplate:
        template = await self._templates.get_for_update(template_id)
        if template is None:
            raise NotFoundError(TEMPLATE_NOT_FOUND_DETAIL)
        return template

    async def list_templates(self) -> list[CalendarTemplateCard]:
        templates = sorted(await self._templates.get_all(), key=self._order_key)
        return [self._to_card(template) for template in templates]

    async def create_template(self, payload: CalendarTemplateCreateRequest) -> CalendarTemplateCard:
        now = datetime.now(UTC)
        template = CalendarTemplate(name=payload.name, created_at=now, updated_at=now)
        CalendarTemplate.check_weeks_count(payload.weeks_count)
        weeks = self._weeks
        await self._templates.lock_names()
        await self._ensure_name_free(template.name)
        await self._templates.create(template)
        await weeks.bulk_create(
            [
                CalendarTemplateWeek(template_id=template.id, position=position, created_at=now, updated_at=now)
                for position in range(1, payload.weeks_count + 1)
            ]
        )
        return self._to_card(template)

    async def rename_template(self, template_id: UUID, payload: CalendarTemplateRenameRequest) -> CalendarTemplateCard:
        changes = CalendarTemplate(name=payload.name)
        await self._templates.lock_names()
        template = await self._lock_template(template_id)
        await self._ensure_name_free(changes.name, exclude=template_id)
        updated = await self._templates.update(template.model_copy(update={"name": changes.name}))
        return self._to_card(updated)

    async def delete_template(self, template_id: UUID) -> CalendarTemplateDeleteResponse:
        await self._lock_template(template_id)
        await self._templates.delete(template_id)
        return CalendarTemplateDeleteResponse()

    async def apply_template(
        self, template_id: UUID, payload: CalendarTemplateApplyRequest
    ) -> CalendarTemplateApplyResponse:
        zone = self._parse_zone(payload)
        mondays, bounds = self._target_weeks(payload, zone)
        workspaces, events = self._workspaces, self._events
        weeks, template_events = self._weeks, self._template_events

        # Блокировка записи расписания берётся раньше строки шаблона: редактирование шаблона её не ждёт,
        # поэтому цикла ожидания нет, а занятость читается уже после фиксации параллельных записей.
        await workspaces.lock()
        if await workspaces.get_active(payload.workspace_id) is None:
            raise NotFoundError(WORKSPACE_NOT_FOUND_DETAIL)
        await self._lock_template(template_id)
        cycle = await weeks.list_for_template(template_id)
        plan: dict[UUID, list[CalendarTemplateEvent]] = {week.id: [] for week in cycle}
        for item in await template_events.list_for_weeks([week.id for week in cycle]):
            plan[item.week_id].append(item)

        existing = await events.list_active_in_range(payload.workspace_id, bounds[0][0], bounds[-1][1])
        skipped_weeks = 0
        transfers: list[tuple[CalendarTemplateEvent, datetime, datetime]] = []
        for offset, (monday, (week_start, week_end)) in enumerate(zip(mondays, bounds, strict=True)):
            if any(event.starts_at < week_end and event.ends_at > week_start for event in existing):
                skipped_weeks += 1
                continue
            # Фаза цикла зависит только от смещения: пропущенные недели её не сдвигают.
            for item in plan[cycle[offset % len(cycle)].id]:
                starts_at = self._local_time(monday, item.weekday, item.start_minute, zone)
                ends_at = self._local_time(monday, item.weekday, item.end_minute, zone)
                transfers.append((item, starts_at, ends_at))

        await self._ensure_participants(item for item, _, _ in transfers)
        now = datetime.now(UTC)
        created = [
            CalendarEvent(
                workspace_id=payload.workspace_id,
                student_id=item.student_id,
                group_id=item.group_id,
                starts_at=starts_at,
                ends_at=ends_at,
                created_at=now,
                updated_at=now,
            )
            for item, starts_at, ends_at in transfers
        ]
        await events.bulk_create(created)
        return CalendarTemplateApplyResponse(created_events=len(created), skipped_weeks=skipped_weeks)

    @staticmethod
    def _parse_zone(payload: CalendarTemplateApplyRequest) -> ZoneInfo:
        if not 1 <= payload.weeks_count <= APPLY_MAX_WEEKS:
            raise ClientError(f"Число недель применения должно быть от 1 до {APPLY_MAX_WEEKS}")
        if payload.start_week.isoweekday() != 1:
            raise ClientError("Первая неделя должна начинаться с понедельника")
        # OSError — слишком длинное имя: ZoneInfo ищет пояс как файл базы tzdata.
        try:
            return ZoneInfo(payload.timezone)
        except (ZoneInfoNotFoundError, ValueError, OSError) as error:
            raise ClientError("Неизвестный часовой пояс") from error

    @staticmethod
    def _target_weeks(
        payload: CalendarTemplateApplyRequest, zone: ZoneInfo
    ) -> tuple[list[date], list[tuple[datetime, datetime]]]:
        """Понедельники целевых недель и их границы в UTC: местные полуночи двух понедельников.

        Даты считаются календарно, поэтому неделя с переводом часов длится 167 или 169 часов.
        """
        try:
            mondays = [payload.start_week + WEEK * offset for offset in range(payload.weeks_count + 1)]
            midnights = [datetime.combine(monday, time(), tzinfo=zone).astimezone(UTC) for monday in mondays]
        except OverflowError as error:
            raise ClientError("Проверьте параметры запроса") from error
        return mondays[:-1], list(zip(midnights[:-1], midnights[1:], strict=True))

    @staticmethod
    def _local_time(monday: date, weekday: int, minute: int, zone: ZoneInfo) -> datetime:
        # Сложение с осведомлённым datetime идёт по местным часам: 10:00 остаётся 10:00 и после смены смещения.
        local = datetime.combine(monday + timedelta(days=weekday - 1), time(), tzinfo=zone) + timedelta(minutes=minute)
        if local.replace(fold=0).utcoffset() != local.replace(fold=1).utcoffset():
            raise ClientError("Время занятия шаблона не существует или неоднозначно из-за перевода часов")
        return local

    async def _ensure_participants(self, items: Iterable[CalendarTemplateEvent]) -> None:
        student_ids: set[UUID] = set()
        group_ids: set[UUID] = set()
        for item in items:
            if item.student_id is not None:
                student_ids.add(item.student_id)
            if item.group_id is not None:
                group_ids.add(item.group_id)
        if student_ids and len(await self._students.get_active_by_ids(sorted(student_ids, key=str))) != len(
            student_ids
        ):
            raise ClientError("В шаблоне есть занятие удалённого ученика")
        if group_ids and len(await self._groups.get_active_by_ids(sorted(group_ids, key=str))) != len(group_ids):
            raise ClientError("В шаблоне есть занятие удалённой группы")
