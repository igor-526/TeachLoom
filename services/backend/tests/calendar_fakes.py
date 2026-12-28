"""In-memory репозитории воркспейсов и занятий расписания для unit- и API-тестов.

Фейки повторяют ограничения схемы БД (частичный уникальный индекс lower(name) среди не удалённых
воркспейсов, внешние ключи занятий) и условные изменения только не удалённых строк. Ученики и группы
берутся из StudentsStore, чтобы удаление через API учеников было видно занятиям.
"""

from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from core.entities import CalendarEvent, CalendarWorkspace, SoftDeleteMixin
from core.protocols.repositories import CalendarEventRepositoryProtocol, CalendarWorkspaceRepositoryProtocol
from core.services.calendar_workspace_service import MAIN_WORKSPACE_ID, MAIN_WORKSPACE_NAME
from tests.student_fakes import ConstraintViolation, StudentsStore


class CalendarStore:
    def __init__(self, students: StudentsStore | None = None) -> None:
        self.students = students or StudentsStore()
        self.workspaces: dict[UUID, CalendarWorkspace] = {}
        self.events: dict[UUID, CalendarEvent] = {}
        self.calls: list[str] = []

    def add_workspace(self, name: str, *, workspace_id: UUID | None = None) -> CalendarWorkspace:
        workspace = (
            CalendarWorkspace(name=name) if workspace_id is None else CalendarWorkspace(id=workspace_id, name=name)
        )
        self.workspaces[workspace.id] = workspace
        self.check()
        return workspace

    def add_main(self) -> CalendarWorkspace:
        return self.add_workspace(MAIN_WORKSPACE_NAME, workspace_id=MAIN_WORKSPACE_ID)

    def add_event(
        self,
        workspace: CalendarWorkspace,
        starts_at: datetime,
        ends_at: datetime,
        *,
        student_id: UUID | None = None,
        group_id: UUID | None = None,
    ) -> CalendarEvent:
        event = CalendarEvent(
            workspace_id=workspace.id, student_id=student_id, group_id=group_id, starts_at=starts_at, ends_at=ends_at
        )
        self.events[event.id] = event
        self.check()
        return event

    def check(self) -> None:
        names: set[str] = set()
        for workspace in self.workspaces.values():
            if workspace.is_deleted:
                continue
            if workspace.name.lower() in names:
                raise ConstraintViolation(f"uq_calendar_workspaces_lower_name: {workspace.name}")
            names.add(workspace.name.lower())
        for event in self.events.values():
            if event.workspace_id not in self.workspaces:
                raise ConstraintViolation("fk_calendar_events_workspace_id_calendar_workspaces")
            if event.student_id is not None and event.student_id not in self.students.students:
                raise ConstraintViolation("fk_calendar_events_student_id_students")
            if event.group_id is not None and event.group_id not in self.students.groups:
                raise ConstraintViolation("fk_calendar_events_group_id_student_groups")


def _soft_deleted[E: SoftDeleteMixin](entity: E) -> E:
    return entity.model_copy(update={"is_deleted": True, "deleted_at": datetime.now(UTC)})


class FakeCalendarWorkspaceRepository:
    def __init__(self, store: CalendarStore) -> None:
        self.store = store

    async def list_active(self) -> list[CalendarWorkspace]:
        self.store.calls.append("workspaces.list_active")
        return [workspace for workspace in self.store.workspaces.values() if not workspace.is_deleted]

    async def get_active(self, workspace_id: UUID) -> CalendarWorkspace | None:
        self.store.calls.append("workspaces.get_active")
        workspace = self.store.workspaces.get(workspace_id)
        return None if workspace is None or workspace.is_deleted else workspace

    async def lock(self) -> None:
        self.store.calls.append("workspaces.lock")

    async def create(self, entity: CalendarWorkspace) -> CalendarWorkspace:
        self.store.calls.append("workspaces.create")
        self.store.workspaces[entity.id] = entity
        self.store.check()
        return entity

    async def update(self, entity: CalendarWorkspace) -> CalendarWorkspace:
        self.store.calls.append("workspaces.update")
        updated = entity.model_copy(update={"updated_at": datetime.now(UTC)})
        self.store.workspaces[entity.id] = updated
        self.store.check()
        return updated

    async def soft_delete(self, id: UUID) -> None:
        self.store.calls.append("workspaces.soft_delete")
        if not self.store.workspaces[id].is_deleted:
            self.store.workspaces[id] = _soft_deleted(self.store.workspaces[id])


class FakeCalendarEventRepository:
    def __init__(self, store: CalendarStore) -> None:
        self.store = store

    async def get_active(self, event_id: UUID) -> CalendarEvent | None:
        self.store.calls.append("events.get_active")
        event = self.store.events.get(event_id)
        return None if event is None or event.is_deleted else event

    async def update_fields_active(self, event: CalendarEvent, fields: set[str]) -> CalendarEvent | None:
        self.store.calls.append("events.update_fields_active")
        current = self.store.events.get(event.id)
        if current is None or current.is_deleted:
            return None
        updated = current.model_copy(update={**event.model_dump(include=fields), "updated_at": datetime.now(UTC)})
        self.store.events[event.id] = updated
        self.store.check()
        return updated

    async def list_active_in_range(
        self, workspace_id: UUID, range_start: datetime, range_end: datetime
    ) -> list[CalendarEvent]:
        self.store.calls.append("events.list_active_in_range")
        events = [
            event
            for event in self.store.events.values()
            if event.workspace_id == workspace_id
            and not event.is_deleted
            and event.starts_at < range_end
            and event.ends_at > range_start
        ]
        return sorted(events, key=lambda event: (event.starts_at, str(event.id)))

    async def create(self, entity: CalendarEvent) -> CalendarEvent:
        self.store.calls.append("events.create")
        self.store.events[entity.id] = entity
        self.store.check()
        return entity

    async def bulk_create(self, entities: list[CalendarEvent]) -> list[CalendarEvent]:
        self.store.calls.append("events.bulk_create")
        for entity in entities:
            self.store.events[entity.id] = entity
        self.store.check()
        return list(entities)

    async def update_status_active(self, event_id: UUID, status_id: UUID | None) -> CalendarEvent | None:
        self.store.calls.append("events.update_status_active")
        event = self.store.events.get(event_id)
        if event is None or event.is_deleted:
            return None
        event.status_id = status_id
        return event

    async def update_details_active(
        self, event_id: UUID, status_id: UUID | None, comment: str | None
    ) -> CalendarEvent | None:
        self.store.calls.append("events.update_details_active")
        event = self.store.events.get(event_id)
        if event is None or event.is_deleted:
            return None
        updated = event.model_copy(
            update={"status_id": status_id, "comment": comment, "updated_at": datetime.now(UTC)}
        )
        self.store.events[event_id] = updated
        return updated

    async def clear_status(self, status_id: UUID) -> None:
        for event in self.store.events.values():
            if event.status_id == status_id:
                event.status_id = None

    async def update_time_active(self, event_id: UUID, starts_at: datetime, ends_at: datetime) -> CalendarEvent | None:
        self.store.calls.append("events.update_time_active")
        event = self.store.events.get(event_id)
        if event is None or event.is_deleted:
            return None
        updated = event.model_copy(
            update={"starts_at": starts_at, "ends_at": ends_at, "updated_at": datetime.now(UTC)}
        )
        self.store.events[event_id] = updated
        return updated

    async def soft_delete_active(self, event_id: UUID) -> bool:
        self.store.calls.append("events.soft_delete_active")
        event = self.store.events.get(event_id)
        if event is None or event.is_deleted:
            return False
        self.store.events[event_id] = _soft_deleted(event)
        return True

    async def soft_delete_for_workspace(self, workspace_id: UUID) -> None:
        self.store.calls.append("events.soft_delete_for_workspace")
        for key, event in list(self.store.events.items()):
            if event.workspace_id == workspace_id and not event.is_deleted:
                self.store.events[key] = _soft_deleted(event)


def calendar_workspace_repository(store: CalendarStore) -> CalendarWorkspaceRepositoryProtocol:
    return cast(CalendarWorkspaceRepositoryProtocol, FakeCalendarWorkspaceRepository(store))


def calendar_event_repository(store: CalendarStore) -> CalendarEventRepositoryProtocol:
    return cast(CalendarEventRepositoryProtocol, FakeCalendarEventRepository(store))
