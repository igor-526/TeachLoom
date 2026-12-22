"""In-memory репозитории шаблонов, недель и занятий шаблона для unit- и API-тестов.

Фейки повторяют схему БД: уникальный индекс lower(name), уникальность позиции недели после каждого
оператора (отложенная проверка DEFERRABLE INITIALLY IMMEDIATE), каскад шаблон → недели → занятия и
внешние ключи к ученикам и группам. Вызовы пишутся в общий журнал CalendarStore.calls, чтобы порядок
блокировок проверялся вместе с чтениями и записями расписания 013.
"""

from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from core.entities import CalendarTemplate, CalendarTemplateEvent, CalendarTemplateWeek
from core.protocols.repositories import (
    CalendarTemplateEventRepositoryProtocol,
    CalendarTemplateRepositoryProtocol,
    CalendarTemplateWeekRepositoryProtocol,
)
from tests.calendar_fakes import CalendarStore
from tests.student_fakes import ConstraintViolation, StudentsStore


def _event_order(event: CalendarTemplateEvent) -> tuple[int, int, str]:
    return (event.weekday, event.start_minute, str(event.id))


class TemplatesStore:
    def __init__(self, calendar: CalendarStore | None = None) -> None:
        self.calendar = calendar or CalendarStore()
        self.templates: dict[UUID, CalendarTemplate] = {}
        self.weeks: dict[UUID, CalendarTemplateWeek] = {}
        self.events: dict[UUID, CalendarTemplateEvent] = {}
        # Срабатывает после «ожидания» блокировки строки: имитирует параллельную транзакцию.
        self.on_lock: Callable[[], object] | None = None

    @property
    def calls(self) -> list[str]:
        return self.calendar.calls

    @property
    def students(self) -> StudentsStore:
        return self.calendar.students

    def add_template(self, name: str, weeks: int = 1) -> tuple[CalendarTemplate, list[CalendarTemplateWeek]]:
        template = CalendarTemplate(name=name)
        self.templates[template.id] = template
        created = [
            CalendarTemplateWeek(template_id=template.id, position=position) for position in range(1, weeks + 1)
        ]
        for week in created:
            self.weeks[week.id] = week
        self.check()
        return template, created

    def add_event(
        self,
        week: CalendarTemplateWeek,
        weekday: int,
        start_minute: int,
        end_minute: int,
        *,
        student_id: UUID | None = None,
        group_id: UUID | None = None,
    ) -> CalendarTemplateEvent:
        event = CalendarTemplateEvent(
            week_id=week.id,
            student_id=student_id,
            group_id=group_id,
            weekday=weekday,
            start_minute=start_minute,
            end_minute=end_minute,
        )
        self.events[event.id] = event
        self.check()
        return event

    def cycle(self, template_id: UUID) -> list[CalendarTemplateWeek]:
        weeks = [week for week in self.weeks.values() if week.template_id == template_id]
        return sorted(weeks, key=lambda week: week.position)

    def week_events(self, week_id: UUID) -> list[CalendarTemplateEvent]:
        return sorted((event for event in self.events.values() if event.week_id == week_id), key=_event_order)

    def check(self) -> None:
        names: set[str] = set()
        for template in self.templates.values():
            if template.name.lower() in names:
                raise ConstraintViolation(f"uq_calendar_templates_lower_name: {template.name}")
            names.add(template.name.lower())
        positions: set[tuple[UUID, int]] = set()
        for week in self.weeks.values():
            if week.template_id not in self.templates:
                raise ConstraintViolation("fk_calendar_template_weeks_template_id_calendar_templates")
            if (week.template_id, week.position) in positions:
                raise ConstraintViolation(f"uq_calendar_template_weeks_template_id_position: {week.position}")
            positions.add((week.template_id, week.position))
        for event in self.events.values():
            if event.week_id not in self.weeks:
                raise ConstraintViolation("fk_calendar_template_events_week_id_calendar_template_weeks")
            if event.student_id is not None and event.student_id not in self.students.students:
                raise ConstraintViolation("fk_calendar_template_events_student_id_students")
            if event.group_id is not None and event.group_id not in self.students.groups:
                raise ConstraintViolation("fk_calendar_template_events_group_id_student_groups")

    def delete_week(self, week_id: UUID) -> None:
        self.weeks.pop(week_id, None)
        for event_id in [key for key, event in self.events.items() if event.week_id == week_id]:
            del self.events[event_id]

    def delete_template(self, template_id: UUID) -> None:
        self.templates.pop(template_id, None)
        for week_id in [key for key, week in self.weeks.items() if week.template_id == template_id]:
            self.delete_week(week_id)


class FakeCalendarTemplateRepository:
    def __init__(self, store: TemplatesStore) -> None:
        self.store = store

    async def lock_names(self) -> None:
        self.store.calls.append("templates.lock_names")

    async def get_for_update(self, template_id: UUID) -> CalendarTemplate | None:
        self.store.calls.append("templates.get_for_update")
        if self.store.on_lock is not None:
            hook, self.store.on_lock = self.store.on_lock, None
            hook()
        return self.store.templates.get(template_id)

    async def get_all(self, *, limit: int | None = None, offset: int | None = None) -> list[CalendarTemplate]:
        self.store.calls.append("templates.get_all")
        return list(self.store.templates.values())

    async def get_by_id(self, id: UUID) -> CalendarTemplate | None:
        self.store.calls.append("templates.get_by_id")
        return self.store.templates.get(id)

    async def create(self, entity: CalendarTemplate) -> CalendarTemplate:
        self.store.calls.append("templates.create")
        self.store.templates[entity.id] = entity
        self.store.check()
        return entity

    async def update(self, entity: CalendarTemplate) -> CalendarTemplate:
        self.store.calls.append("templates.update")
        updated = entity.model_copy(update={"updated_at": datetime.now(UTC)})
        self.store.templates[entity.id] = updated
        self.store.check()
        return updated

    async def delete(self, id: UUID) -> None:
        self.store.calls.append("templates.delete")
        self.store.delete_template(id)


class FakeCalendarTemplateWeekRepository:
    def __init__(self, store: TemplatesStore) -> None:
        self.store = store

    async def list_for_template(self, template_id: UUID) -> list[CalendarTemplateWeek]:
        self.store.calls.append("weeks.list_for_template")
        return self.store.cycle(template_id)

    async def get_by_id(self, id: UUID) -> CalendarTemplateWeek | None:
        self.store.calls.append("weeks.get_by_id")
        return self.store.weeks.get(id)

    async def create(self, entity: CalendarTemplateWeek) -> CalendarTemplateWeek:
        self.store.calls.append("weeks.create")
        self.store.weeks[entity.id] = entity
        self.store.check()
        return entity

    async def bulk_create(self, entities: list[CalendarTemplateWeek]) -> list[CalendarTemplateWeek]:
        self.store.calls.append("weeks.bulk_create")
        for entity in entities:
            self.store.weeks[entity.id] = entity
        self.store.check()
        return list(entities)

    async def delete(self, id: UUID) -> None:
        self.store.calls.append("weeks.delete")
        self.store.delete_week(id)

    async def shift_positions(self, template_id: UUID, *, after_position: int, delta: int) -> None:
        self.store.calls.append("weeks.shift_positions")
        for key, week in list(self.store.weeks.items()):
            if week.template_id == template_id and week.position > after_position:
                self.store.weeks[key] = week.model_copy(update={"position": week.position + delta})
        self.store.check()

    async def swap_positions(self, first_id: UUID, second_id: UUID) -> None:
        self.store.calls.append("weeks.swap_positions")
        first, second = self.store.weeks[first_id], self.store.weeks[second_id]
        self.store.weeks[first_id] = first.model_copy(update={"position": second.position})
        self.store.weeks[second_id] = second.model_copy(update={"position": first.position})
        self.store.check()


class FakeCalendarTemplateEventRepository:
    def __init__(self, store: TemplatesStore) -> None:
        self.store = store

    async def list_for_week(self, week_id: UUID) -> list[CalendarTemplateEvent]:
        self.store.calls.append("template_events.list_for_week")
        return self.store.week_events(week_id)

    async def list_for_weeks(self, week_ids: Sequence[UUID]) -> list[CalendarTemplateEvent]:
        self.store.calls.append("template_events.list_for_weeks")
        events = (event for event in self.store.events.values() if event.week_id in set(week_ids))
        return sorted(events, key=_event_order)

    async def get_by_id(self, id: UUID) -> CalendarTemplateEvent | None:
        self.store.calls.append("template_events.get_by_id")
        return self.store.events.get(id)

    async def create(self, entity: CalendarTemplateEvent) -> CalendarTemplateEvent:
        self.store.calls.append("template_events.create")
        self.store.events[entity.id] = entity
        self.store.check()
        return entity

    async def bulk_create(self, entities: list[CalendarTemplateEvent]) -> list[CalendarTemplateEvent]:
        self.store.calls.append("template_events.bulk_create")
        for entity in entities:
            self.store.events[entity.id] = entity
        self.store.check()
        return list(entities)

    async def delete(self, id: UUID) -> None:
        self.store.calls.append("template_events.delete")
        self.store.events.pop(id, None)

    async def delete_for_week(self, week_id: UUID) -> None:
        self.store.calls.append("template_events.delete_for_week")
        for event_id in [key for key, event in self.store.events.items() if event.week_id == week_id]:
            del self.store.events[event_id]

    async def update_time(
        self, event_id: UUID, weekday: int, start_minute: int, end_minute: int
    ) -> CalendarTemplateEvent | None:
        self.store.calls.append("template_events.update_time")
        event = self.store.events.get(event_id)
        if event is None:
            return None
        updated = event.model_copy(
            update={
                "weekday": weekday,
                "start_minute": start_minute,
                "end_minute": end_minute,
                "updated_at": datetime.now(UTC),
            }
        )
        self.store.events[event_id] = updated
        return updated


def calendar_template_repository(store: TemplatesStore) -> CalendarTemplateRepositoryProtocol:
    return cast(CalendarTemplateRepositoryProtocol, FakeCalendarTemplateRepository(store))


def calendar_template_week_repository(store: TemplatesStore) -> CalendarTemplateWeekRepositoryProtocol:
    return cast(CalendarTemplateWeekRepositoryProtocol, FakeCalendarTemplateWeekRepository(store))


def calendar_template_event_repository(store: TemplatesStore) -> CalendarTemplateEventRepositoryProtocol:
    return cast(CalendarTemplateEventRepositoryProtocol, FakeCalendarTemplateEventRepository(store))
