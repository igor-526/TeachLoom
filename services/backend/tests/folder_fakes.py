"""In-memory репозитории дерева папок для unit- и API-тестов.

Фейки повторяют ограничения схемы БД (уникальный индекс имён в родителе, RESTRICT внешних ключей,
уникальность размещения), чтобы порядок записей сервиса проверялся так же строго, как в PostgreSQL.
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from core.entities import Folder, ProjectPlacement
from core.protocols.repositories import FolderRepositoryProtocol, ProjectPlacementRepositoryProtocol


class ConstraintViolation(AssertionError):
    pass


class TreeStore:
    def __init__(self) -> None:
        self.folders: dict[UUID, Folder] = {}
        self.placements: dict[UUID, ProjectPlacement] = {}
        self.writes: list[str] = []
        self.locks = 0

    def add_folder(self, name: str, parent: Folder | None = None, description: str = "") -> Folder:
        folder = Folder(name=name, description=description, parent_id=parent.id if parent else None)
        self.folders[folder.id] = folder
        self.check()
        return folder

    def place(self, project_name: str, folder: Folder) -> ProjectPlacement:
        placement = ProjectPlacement(project_name=project_name, folder_id=folder.id)
        self.placements[placement.id] = placement
        self.check()
        return placement

    def children(self, parent: Folder | None) -> dict[str, Folder]:
        parent_id = parent.id if parent else None
        return {folder.name: folder for folder in self.folders.values() if folder.parent_id == parent_id}

    def names_in(self, folder: Folder) -> set[str]:
        return {item.project_name for item in self.placements.values() if item.folder_id == folder.id}

    def check(self) -> None:
        names: set[tuple[UUID | None, str]] = set()
        for folder in self.folders.values():
            key = (folder.parent_id, folder.name.lower())
            if key in names:
                raise ConstraintViolation(f"uq_folders_parent_id_lower_name: {folder.name}")
            names.add(key)
            if folder.parent_id is not None and folder.parent_id not in self.folders:
                raise ConstraintViolation("fk_folders_parent_id_folders")
        pairs: set[tuple[str, UUID]] = set()
        for placement in self.placements.values():
            pair = (placement.project_name, placement.folder_id)
            if pair in pairs:
                raise ConstraintViolation(f"uq_project_placements_project_name_folder_id: {pair}")
            pairs.add(pair)
            if placement.folder_id not in self.folders:
                raise ConstraintViolation("fk_project_placements_folder_id_folders")


class FakeFolderRepository:
    def __init__(self, store: TreeStore) -> None:
        self.store = store

    async def lock_tree(self) -> None:
        self.store.locks += 1

    async def get_by_id(self, id: UUID) -> Folder | None:
        return self.store.folders.get(id)

    async def get_by_ids(self, ids: Sequence[UUID]) -> dict[UUID, Folder]:
        return {folder_id: self.store.folders[folder_id] for folder_id in ids if folder_id in self.store.folders}

    async def list_children(self, parent_id: UUID | None) -> list[Folder]:
        return [folder for folder in self.store.folders.values() if folder.parent_id == parent_id]

    async def get_path(self, folder_id: UUID) -> list[Folder]:
        path: list[Folder] = []
        current = self.store.folders[folder_id].parent_id
        while current is not None:
            folder = self.store.folders[current]
            path.insert(0, folder)
            current = folder.parent_id
        return path

    async def list_subtrees(self, root_ids: Sequence[UUID]) -> list[Folder]:
        level = [self.store.folders[folder_id] for folder_id in root_ids]
        result: list[Folder] = []
        while level:
            result.extend(level)
            ids = {folder.id for folder in level}
            level = [folder for folder in self.store.folders.values() if folder.parent_id in ids]
        return result

    async def create(self, entity: Folder) -> Folder:
        self.store.writes.append("folders.create")
        self.store.folders[entity.id] = entity
        self.store.check()
        return entity

    async def bulk_create(self, entities: list[Folder]) -> list[Folder]:
        self.store.writes.append("folders.bulk_create")
        for entity in entities:
            self.store.folders[entity.id] = entity
        self.store.check()
        return entities

    async def update(self, entity: Folder) -> Folder:
        self.store.writes.append("folders.update")
        updated = entity.model_copy(update={"updated_at": datetime.now(UTC)})
        self.store.folders[entity.id] = updated
        self.store.check()
        return updated

    async def set_parent(self, folder_ids: Sequence[UUID], parent_id: UUID | None) -> None:
        self.store.writes.append("folders.set_parent")
        for folder_id in folder_ids:
            self.store.folders[folder_id] = self.store.folders[folder_id].model_copy(update={"parent_id": parent_id})
        self.store.check()

    async def move_children(self, from_parent_id: UUID, to_parent_id: UUID | None) -> None:
        self.store.writes.append("folders.move_children")
        for folder in list(self.store.folders.values()):
            if folder.parent_id == from_parent_id:
                self.store.folders[folder.id] = folder.model_copy(update={"parent_id": to_parent_id})
                # Уникальный индекс в PostgreSQL проверяется на каждой строке, а не в конце оператора.
                self.store.check()

    async def bulk_delete(self, ids: Sequence[UUID]) -> None:
        self.store.writes.append("folders.bulk_delete")
        for folder_id in ids:
            del self.store.folders[folder_id]
        if any(folder.parent_id in ids for folder in self.store.folders.values()):
            raise ConstraintViolation("RESTRICT: вложенные папки")
        if any(item.folder_id in ids for item in self.store.placements.values()):
            raise ConstraintViolation("RESTRICT: размещения")


class FakePlacementRepository:
    def __init__(self, store: TreeStore) -> None:
        self.store = store

    async def list_project_names(self, folder_id: UUID) -> list[str]:
        return [item.project_name for item in self.store.placements.values() if item.folder_id == folder_id]

    async def list_by_folders(self, folder_ids: Sequence[UUID]) -> list[ProjectPlacement]:
        return [item for item in self.store.placements.values() if item.folder_id in folder_ids]

    async def bulk_create(self, entities: list[ProjectPlacement]) -> list[ProjectPlacement]:
        self.store.writes.append("placements.bulk_create")
        for entity in entities:
            self.store.placements[entity.id] = entity
        self.store.check()
        return entities

    async def delete_in_folder(self, folder_id: UUID, project_names: Sequence[str]) -> None:
        self.store.writes.append("placements.delete_in_folder")
        for key, item in list(self.store.placements.items()):
            if item.folder_id == folder_id and item.project_name in project_names:
                del self.store.placements[key]

    async def move_to_folder(self, from_folder_id: UUID, to_folder_id: UUID) -> None:
        self.store.writes.append("placements.move_to_folder")
        for key, item in list(self.store.placements.items()):
            if item.folder_id == from_folder_id:
                self.store.placements[key] = item.model_copy(update={"folder_id": to_folder_id})
        self.store.check()


class FakeProjectsReader:
    def __init__(self, names: Sequence[str]) -> None:
        self.project_names = list(names)

    def names(self) -> list[str]:
        return list(self.project_names)

    def read(self, project_name: str) -> object:
        if project_name not in self.project_names:
            raise KeyError(project_name)
        return {
            "name": project_name,
            "description": f"Описание {project_name}",
            "created_at": "2026-01-01T10:00:00Z",
            "updated_at": "2026-01-02T10:00:00Z",
        }


def folder_repository(store: TreeStore) -> FolderRepositoryProtocol:
    return cast(FolderRepositoryProtocol, FakeFolderRepository(store))


def placement_repository(store: TreeStore) -> ProjectPlacementRepositoryProtocol:
    return cast(ProjectPlacementRepositoryProtocol, FakePlacementRepository(store))
