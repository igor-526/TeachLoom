from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID, uuid4

from core.entities import Folder, ProjectPlacement, TextFilter
from core.exceptions import ClientError, NotFoundError
from core.protocols.repositories import FolderRepositoryProtocol, ProjectPlacementRepositoryProtocol
from core.protocols.utils import ProjectsReaderProtocol
from core.schemas.api import (
    FolderAction,
    FolderActionsFoldersBlock,
    FolderActionsProjectsBlock,
    FolderActionsRequest,
    FolderActionsResponse,
    FolderCard,
    FolderCreateRequest,
    FolderDetail,
    FolderSortBy,
    FolderUpdateRequest,
    SortDir,
)

MAX_BATCH_SOURCES = 100
FOLDER_NOT_FOUND_DETAIL = "Папка не найдена"
PROJECT_NOT_FOUND_DETAIL = "Проект не найден"


class FolderService:
    """Сервис-владелец дерева папок: чтение, создание, изменение и пакетные действия над папками и размещениями."""

    def __init__(
        self,
        folder_repository: FolderRepositoryProtocol,
        *,
        placement_repository: ProjectPlacementRepositoryProtocol | None = None,
        projects_reader: ProjectsReaderProtocol | None = None,
    ) -> None:
        self._folders = folder_repository
        # Нужны только пакетным действиям: маршруты чтения и изменения папок собираются без них.
        self._placement_repository = placement_repository
        self._reader = projects_reader

    @property
    def _placements(self) -> ProjectPlacementRepositoryProtocol:
        if self._placement_repository is None:
            raise RuntimeError("FolderService собран без репозитория размещений")
        return self._placement_repository

    @property
    def _projects_reader(self) -> ProjectsReaderProtocol:
        if self._reader is None:
            raise RuntimeError("FolderService собран без чтения каталога проектов")
        return self._reader

    @staticmethod
    def _to_card(folder: Folder) -> FolderCard:
        return FolderCard(
            id=folder.id,
            name=folder.name,
            description=folder.description,
            parent_id=folder.parent_id,
            created_at=folder.created_at.astimezone(UTC),
            updated_at=(folder.updated_at or folder.created_at).astimezone(UTC),
        )

    @staticmethod
    def _sort_key(folder: Folder, sort_by: FolderSortBy) -> str:
        if sort_by is FolderSortBy.NAME:
            return folder.name.casefold()
        return folder.description.casefold()

    @staticmethod
    def _ensure_unique_names(names: Sequence[str]) -> None:
        seen: set[str] = set()
        for name in names:
            key = name.casefold()
            if key in seen:
                raise ClientError(f"Папка с наименованием «{name}» уже есть в целевом расположении")
            seen.add(key)

    async def _require_folder(self, folder_id: UUID) -> Folder:
        folder = await self._folders.get_by_id(folder_id)
        if folder is None:
            raise NotFoundError(FOLDER_NOT_FOUND_DETAIL)
        return folder

    async def _sibling_names(self, parent_id: UUID | None, *, exclude: set[UUID]) -> list[str]:
        return [folder.name for folder in await self._folders.list_children(parent_id) if folder.id not in exclude]

    async def list_folders(
        self,
        *,
        parent_id: UUID | None = None,
        name: str | None = None,
        description: str | None = None,
        sort_by: FolderSortBy | None = None,
        sort_dir: SortDir | None = None,
    ) -> list[FolderCard]:
        if sort_dir is not None and sort_by is None:
            raise ClientError("Нельзя указать направление сортировки без поля сортировки")
        name_filter = TextFilter.parse(name, "Наименование")
        description_filter = TextFilter.parse(description, "Описание")
        if parent_id is not None:
            await self._require_folder(parent_id)
        folders = [
            folder
            for folder in await self._folders.list_children(parent_id)
            if name_filter.matches(folder.name) and description_filter.matches(folder.description)
        ]
        folders.sort(key=lambda folder: (folder.name.casefold(), str(folder.id)))
        if sort_by is not None:
            # Сортировка стабильна и при reverse=True: порядок по наименованию остаётся tie-breaker.
            folders.sort(key=lambda folder: self._sort_key(folder, sort_by), reverse=sort_dir is SortDir.DESC)
        return [self._to_card(folder) for folder in folders]

    async def get_folder(self, folder_id: UUID) -> FolderDetail:
        folder = await self._require_folder(folder_id)
        path = await self._folders.get_path(folder_id)
        return FolderDetail(**self._to_card(folder).model_dump(), path=[self._to_card(item) for item in path])

    async def create_folder(self, payload: FolderCreateRequest) -> FolderCard:
        now = datetime.now(UTC)
        folder = Folder(
            name=payload.name,
            description=payload.description,
            parent_id=payload.parent_id,
            created_at=now,
            updated_at=now,
        )
        await self._folders.lock_tree()
        if folder.parent_id is not None:
            await self._require_folder(folder.parent_id)
        self._ensure_unique_names([*await self._sibling_names(folder.parent_id, exclude=set()), folder.name])
        return self._to_card(await self._folders.create(folder))

    async def update_folder(self, folder_id: UUID, payload: FolderUpdateRequest) -> FolderCard:
        changes = Folder(name=payload.name, description=payload.description)
        await self._folders.lock_tree()
        folder = await self._require_folder(folder_id)
        siblings = await self._sibling_names(folder.parent_id, exclude={folder.id})
        self._ensure_unique_names([*siblings, changes.name])
        updated = await self._folders.update(
            folder.model_copy(update={"name": changes.name, "description": changes.description})
        )
        return self._to_card(updated)

    @staticmethod
    def _check_block_format(action: FolderAction, source_ids: Sequence[object], target_id: UUID | None) -> None:
        if not 1 <= len(source_ids) <= MAX_BATCH_SOURCES:
            raise ClientError(f"Список source_ids должен содержать от 1 до {MAX_BATCH_SOURCES} элементов")
        if len(set(source_ids)) != len(source_ids):
            raise ClientError("Список source_ids не должен содержать повторов")
        if action is FolderAction.DELETE and target_id is not None:
            raise ClientError("Для удаления target_id должен быть null")

    @classmethod
    def _check_format(cls, request: FolderActionsRequest) -> None:
        if request.folders is None and request.projects is None:
            raise ClientError("Укажите хотя бы один блок действий: folders или projects")
        source_id = request.source_folder_id
        projects = request.projects
        if projects is not None:
            cls._check_block_format(projects.action, projects.source_ids, projects.target_id)
            if projects.action is not FolderAction.DELETE and projects.target_id is None:
                raise ClientError("Проект можно переместить или скопировать только в папку")
            if source_id is None and projects.action is FolderAction.MOVE:
                raise ClientError("Из корня проект можно только скопировать: в корне видны все проекты")
            if source_id is None and projects.action is FolderAction.DELETE:
                raise ClientError("Проект нельзя удалить из корня: в корне видны все проекты")
            if projects.action is not FolderAction.DELETE and projects.target_id == source_id:
                raise ClientError("Целевая папка проектов совпадает с исходной")
        folders = request.folders
        if folders is not None:
            cls._check_block_format(folders.action, folders.source_ids, folders.target_id)
            if folders.action is not FolderAction.DELETE and folders.target_id == source_id:
                raise ClientError("Целевая папка совпадает с исходной")

    async def apply_actions(self, request: FolderActionsRequest) -> FolderActionsResponse:
        self._check_format(request)
        await self._folders.lock_tree()
        now = datetime.now(UTC)
        source_id = request.source_folder_id
        folders_block, projects_block = request.folders, request.projects

        referenced: set[UUID] = set()
        if source_id is not None:
            referenced.add(source_id)
        if folders_block is not None:
            referenced.update(folders_block.source_ids)
            if folders_block.target_id is not None:
                referenced.add(folders_block.target_id)
        if projects_block is not None and projects_block.target_id is not None:
            referenced.add(projects_block.target_id)
        known = await self._folders.get_by_ids(list(referenced))
        if referenced - set(known):
            raise NotFoundError(FOLDER_NOT_FOUND_DETAIL)

        if projects_block is not None:
            await self._check_projects(projects_block, source_id, folders_block)
        subtree: list[Folder] = []
        if folders_block is not None:
            subtree = await self._check_folders(folders_block, source_id, known)

        if projects_block is not None:
            await self._apply_projects(projects_block, source_id, now)
        if folders_block is not None:
            await self._apply_folders(folders_block, source_id, subtree, known, now)
        return FolderActionsResponse()

    async def _check_projects(
        self,
        block: FolderActionsProjectsBlock,
        source_id: UUID | None,
        folders_block: FolderActionsFoldersBlock | None,
    ) -> None:
        existing = set(self._projects_reader.names())
        if any(name not in existing for name in block.source_ids):
            raise NotFoundError(PROJECT_NOT_FOUND_DETAIL)
        target_id = block.target_id
        if (
            target_id is not None
            and folders_block is not None
            and folders_block.action is FolderAction.DELETE
            and target_id in folders_block.source_ids
        ):
            raise ClientError("Целевая папка проектов удаляется в этом же запросе")
        scope = [folder_id for folder_id in (source_id, target_id) if folder_id is not None]
        placements = await self._placements.list_by_folders(scope)
        if source_id is not None:
            in_source = {item.project_name for item in placements if item.folder_id == source_id}
            for name in block.source_ids:
                if name not in in_source:
                    raise ClientError(f"Проект «{name}» не размещён в исходной папке")
        if block.action is FolderAction.COPY:
            in_target = {item.project_name for item in placements if item.folder_id == target_id}
            for name in block.source_ids:
                if name in in_target:
                    raise ClientError(f"Проект «{name}» уже размещён в целевой папке")

    async def _check_folders(
        self,
        block: FolderActionsFoldersBlock,
        source_id: UUID | None,
        known: dict[UUID, Folder],
    ) -> list[Folder]:
        sources = [known[folder_id] for folder_id in block.source_ids]
        for folder in sources:
            if folder.parent_id != source_id:
                raise ClientError(f"Папка «{folder.name}» не находится в исходной папке")
        subtree = await self._folders.list_subtrees(block.source_ids)
        source_set = set(block.source_ids)
        if block.action is FolderAction.DELETE:
            lifted = [folder.name for folder in subtree if folder.parent_id in source_set]
            self._ensure_unique_names([*await self._sibling_names(source_id, exclude=source_set), *lifted])
            return subtree
        if block.target_id is not None and block.target_id in {folder.id for folder in subtree}:
            raise ClientError("Нельзя переместить или скопировать папку в саму себя или во вложенную папку")
        target_names = await self._sibling_names(block.target_id, exclude=set())
        self._ensure_unique_names([*target_names, *(folder.name for folder in sources)])
        return subtree

    async def _apply_projects(self, block: FolderActionsProjectsBlock, source_id: UUID | None, now: datetime) -> None:
        target_id = block.target_id
        names = block.source_ids
        if target_id is not None:
            in_target = set(await self._placements.list_project_names(target_id))
            await self._placements.bulk_create(
                [
                    ProjectPlacement(project_name=name, folder_id=target_id, created_at=now, updated_at=now)
                    for name in names
                    if name not in in_target
                ]
            )
        if block.action is not FolderAction.COPY and source_id is not None:
            await self._placements.delete_in_folder(source_id, names)

    async def _apply_folders(
        self,
        block: FolderActionsFoldersBlock,
        source_id: UUID | None,
        subtree: list[Folder],
        known: dict[UUID, Folder],
        now: datetime,
    ) -> None:
        if block.action is FolderAction.MOVE:
            await self._folders.set_parent(block.source_ids, block.target_id)
        elif block.action is FolderAction.COPY:
            await self._copy_subtrees(subtree, set(block.source_ids), block.target_id, now)
        else:
            await self._delete_folders([known[folder_id] for folder_id in block.source_ids], source_id)

    async def _copy_subtrees(
        self, subtree: list[Folder], root_ids: set[UUID], target_id: UUID | None, now: datetime
    ) -> None:
        copied_ids: dict[UUID, UUID] = {}
        copies: list[Folder] = []
        # subtree упорядочен от корней вглубь, поэтому новый ID родителя известен до его детей.
        for folder in subtree:
            copied_ids[folder.id] = uuid4()
            parent_id = (
                target_id if folder.id in root_ids or folder.parent_id is None else copied_ids[folder.parent_id]
            )
            copies.append(
                Folder(
                    id=copied_ids[folder.id],
                    name=folder.name,
                    description=folder.description,
                    parent_id=parent_id,
                    created_at=now,
                    updated_at=now,
                )
            )
        await self._folders.bulk_create(copies)
        # Размещения читаются после блока projects, чтобы копия включала только что добавленные проекты.
        placements = await self._placements.list_by_folders(list(copied_ids))
        await self._placements.bulk_create(
            [
                ProjectPlacement(
                    project_name=item.project_name,
                    folder_id=copied_ids[item.folder_id],
                    created_at=now,
                    updated_at=now,
                )
                for item in placements
            ]
        )

    async def _delete_folders(self, deleted: list[Folder], parent_id: UUID | None) -> None:
        deleted_ids = [folder.id for folder in deleted]
        placements = await self._placements.list_by_folders(
            [*deleted_ids, parent_id] if parent_id is not None else deleted_ids
        )
        present = {item.project_name for item in placements if item.folder_id == parent_id}
        for folder in deleted:
            names = [item.project_name for item in placements if item.folder_id == folder.id]
            if parent_id is None:
                # Проекты папки из корня и так видны в корне: размещения снимаются.
                await self._placements.delete_in_folder(folder.id, names)
                continue
            await self._placements.delete_in_folder(folder.id, [name for name in names if name in present])
            await self._placements.move_to_folder(folder.id, parent_id)
            present.update(names)
        # Уникальный индекс имён проверяется сразу и не откладывается: удаляемые папки освобождают имена
        # до подъёма детей, иначе поднятая папка с тем же именем конфликтовала бы с ещё не удалённой.
        for folder in deleted:
            await self._folders.update(folder.model_copy(update={"name": str(folder.id)}))
        for folder in deleted:
            await self._folders.move_children(folder.id, parent_id)
        await self._folders.bulk_delete(deleted_ids)
