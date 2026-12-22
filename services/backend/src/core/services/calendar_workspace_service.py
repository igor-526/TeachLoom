from datetime import UTC, datetime
from uuid import UUID

from core.entities import CalendarWorkspace
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import CalendarEventRepositoryProtocol, CalendarWorkspaceRepositoryProtocol
from core.schemas.api import CalendarWorkspaceCard, CalendarWorkspaceDeleteResponse, CalendarWorkspaceWriteRequest

from .student_service import fold_text

# Совпадение с seeds/calendar_workspaces.json закрепляет unit-тест: сервис и сиды друг друга не импортируют.
MAIN_WORKSPACE_ID = UUID("0c0a1e4d-2026-4c13-8013-000000000001")
MAIN_WORKSPACE_NAME = "Основной"
WORKSPACE_NOT_FOUND_DETAIL = "Воркспейс не найден"


class CalendarWorkspaceService:
    """Сервис-владелец воркспейсов расписания: список, создание, переименование и мягкое удаление с занятиями."""

    def __init__(
        self,
        workspace_repository: CalendarWorkspaceRepositoryProtocol,
        *,
        event_repository: CalendarEventRepositoryProtocol | None = None,
    ) -> None:
        self._workspaces = workspace_repository
        # Нужен только удалению (каскад по занятиям): остальные маршруты собираются без него.
        self._event_repository = event_repository

    @property
    def _events(self) -> CalendarEventRepositoryProtocol:
        if self._event_repository is None:
            raise RuntimeError("CalendarWorkspaceService собран без репозитория занятий")
        return self._event_repository

    @staticmethod
    def _to_card(workspace: CalendarWorkspace) -> CalendarWorkspaceCard:
        return CalendarWorkspaceCard(id=workspace.id, name=workspace.name, is_main=workspace.id == MAIN_WORKSPACE_ID)

    @staticmethod
    def _order_key(workspace: CalendarWorkspace) -> tuple[bool, str, str]:
        return (workspace.id != MAIN_WORKSPACE_ID, fold_text(workspace.name), str(workspace.id))

    async def _ensure_name_free(self, name: str, *, exclude: UUID | None = None) -> None:
        key = fold_text(name)
        for workspace in await self._workspaces.list_active():
            if workspace.id != exclude and fold_text(workspace.name) == key:
                raise ClientError("Воркспейс с таким наименованием уже есть")

    async def _require_workspace(self, workspace_id: UUID) -> CalendarWorkspace:
        workspace = await self._workspaces.get_active(workspace_id)
        if workspace is None:
            raise NotFoundError(WORKSPACE_NOT_FOUND_DETAIL)
        return workspace

    async def list_workspaces(self) -> list[CalendarWorkspaceCard]:
        workspaces = sorted(await self._workspaces.list_active(), key=self._order_key)
        return [self._to_card(workspace) for workspace in workspaces]

    async def create_workspace(self, payload: CalendarWorkspaceWriteRequest) -> CalendarWorkspaceCard:
        now = datetime.now(UTC)
        workspace = CalendarWorkspace(name=payload.name, created_at=now, updated_at=now)
        await self._workspaces.lock()
        await self._ensure_name_free(workspace.name)
        await self._workspaces.create(workspace)
        return self._to_card(workspace)

    async def rename_workspace(
        self, workspace_id: UUID, payload: CalendarWorkspaceWriteRequest
    ) -> CalendarWorkspaceCard:
        # Основной определяется по UUID из пути до чтения БД и независимо от тела, даже при том же наименовании.
        if workspace_id == MAIN_WORKSPACE_ID:
            raise ClientError("Основной воркспейс нельзя переименовать")
        changes = CalendarWorkspace(name=payload.name)
        await self._workspaces.lock()
        workspace = await self._require_workspace(workspace_id)
        await self._ensure_name_free(changes.name, exclude=workspace_id)
        updated = await self._workspaces.update(workspace.model_copy(update={"name": changes.name}))
        return self._to_card(updated)

    async def delete_workspace(self, workspace_id: UUID) -> CalendarWorkspaceDeleteResponse:
        if workspace_id == MAIN_WORKSPACE_ID:
            raise ClientError("Основной воркспейс нельзя удалить")
        events = self._events
        await self._workspaces.lock()
        await self._require_workspace(workspace_id)
        await events.soft_delete_for_workspace(workspace_id)
        await self._workspaces.soft_delete(workspace_id)
        return CalendarWorkspaceDeleteResponse()
