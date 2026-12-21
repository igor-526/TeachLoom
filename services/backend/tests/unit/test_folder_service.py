from typing import Any
from uuid import UUID, uuid4

import pytest

from core.exceptions import ClientError, NotFoundError
from core.schemas.api import (
    FolderActionsRequest,
    FolderCreateRequest,
    FolderSortBy,
    FolderUpdateRequest,
    SortDir,
)
from core.services import FolderService
from tests.folder_fakes import FakeProjectsReader, TreeStore, folder_repository, placement_repository

PROJECTS = ["P", "P1", "P2", "P3"]


def make_service(store: TreeStore, *, full: bool = True) -> FolderService:
    if not full:
        return FolderService(folder_repository(store))
    return FolderService(
        folder_repository(store),
        placement_repository=placement_repository(store),
        projects_reader=FakeProjectsReader(PROJECTS),
    )


def batch(source: UUID | None, **blocks: dict[str, Any]) -> FolderActionsRequest:
    return FolderActionsRequest.model_validate({"source_folder_id": source, **blocks})


def ids(*folders: Any) -> list[str]:
    return [str(folder.id) for folder in folders]


# --- Хранение, создание и изменение ---


async def test_create_trims_and_defaults() -> None:
    store = TreeStore()
    card = await make_service(store, full=False).create_folder(
        FolderCreateRequest(name="  Грамматика  ", description="  A1  ")
    )
    assert (card.name, card.description, card.parent_id) == ("Грамматика", "A1", None)
    assert card.created_at.tzinfo is not None and card.updated_at == card.created_at
    assert store.folders[card.id].name == "Грамматика"
    assert store.locks == 1

    parent = store.add_folder("A")
    nested = await make_service(store, full=False).create_folder(
        FolderCreateRequest(name="Лексика", parent_id=parent.id)
    )
    assert nested.parent_id == parent.id and nested.description == ""


@pytest.mark.parametrize(
    ("name", "description", "detail"),
    [
        ("   ", "", "Наименование папки должно содержать от 1 до 100"),
        ("x" * 101, "", "Наименование папки должно содержать от 1 до 100"),
        ("Ок", "d" * 501, "Описание папки не должно превышать 500"),
    ],
)
async def test_create_and_update_reject_invalid_lengths(name: str, description: str, detail: str) -> None:
    store = TreeStore()
    existing = store.add_folder("Есть")
    service = make_service(store, full=False)
    with pytest.raises(ClientError, match=detail):
        await service.create_folder(FolderCreateRequest(name=name, description=description))
    with pytest.raises(ClientError, match=detail):
        await service.update_folder(existing.id, FolderUpdateRequest(name=name, description=description))
    assert store.writes == [] and store.locks == 0


async def test_name_unique_in_parent_case_insensitive() -> None:
    store = TreeStore()
    store.add_folder("Грамматика")
    first, second = store.add_folder("A"), store.add_folder("B")
    service = make_service(store, full=False)
    with pytest.raises(ClientError, match="«грамматика»"):
        await service.create_folder(FolderCreateRequest(name="грамматика"))
    assert store.writes == []
    await service.create_folder(FolderCreateRequest(name="Уроки", parent_id=first.id))
    await service.create_folder(FolderCreateRequest(name="Уроки", parent_id=second.id))
    assert set(store.children(first)) == {"Уроки"} and set(store.children(second)) == {"Уроки"}


async def test_create_in_unknown_parent() -> None:
    store = TreeStore()
    with pytest.raises(NotFoundError, match="Папка не найдена"):
        await make_service(store, full=False).create_folder(FolderCreateRequest(name="X", parent_id=uuid4()))
    assert store.writes == []


async def test_update_replaces_name_and_description() -> None:
    store = TreeStore()
    parent = store.add_folder("A")
    folder = store.add_folder("грамматика", parent, "старое")
    store.add_folder("Лексика", parent)
    service = make_service(store, full=False)

    renamed = await service.update_folder(folder.id, FolderUpdateRequest(name=" Грамматика ", description="новое"))
    assert (renamed.name, renamed.description, renamed.parent_id) == ("Грамматика", "новое", parent.id)
    assert renamed.updated_at > folder.created_at

    with pytest.raises(ClientError, match="«лексика»"):
        await service.update_folder(folder.id, FolderUpdateRequest(name="лексика", description=""))
    with pytest.raises(NotFoundError, match="Папка не найдена"):
        await service.update_folder(uuid4(), FolderUpdateRequest(name="Новая", description=""))
    assert store.writes == ["folders.update"]


# --- Чтение ---


async def test_list_default_order_filters_and_sort() -> None:
    store = TreeStore()
    parent = store.add_folder("A")
    store.add_folder("урок б", parent, "same")
    store.add_folder("Урок а", parent, "SAME")
    store.add_folder("Урок в", parent, "zzz")
    store.add_folder("Другое", parent, "aaa")
    store.add_folder("Корневая")
    service = make_service(store, full=False)

    assert [card.name for card in await service.list_folders()] == ["A", "Корневая"]
    assert [card.name for card in await service.list_folders(parent_id=parent.id)] == [
        "Другое",
        "Урок а",
        "урок б",
        "Урок в",
    ]
    filtered = await service.list_folders(
        parent_id=parent.id, name="урок", sort_by=FolderSortBy.DESCRIPTION, sort_dir=SortDir.DESC
    )
    assert [card.name for card in filtered] == ["Урок в", "Урок а", "урок б"]
    by_name_desc = await service.list_folders(parent_id=parent.id, sort_by=FolderSortBy.NAME, sort_dir=SortDir.DESC)
    assert [card.name for card in by_name_desc] == ["Урок в", "урок б", "Урок а", "Другое"]
    by_description = await service.list_folders(parent_id=parent.id, description="^same$", sort_by=FolderSortBy.NAME)
    assert [card.name for card in by_description] == ["Урок а", "урок б"]


@pytest.mark.parametrize(
    "params",
    [
        {"name": "[abc"},
        {"description": "x" * 201},
        {"sort_dir": SortDir.DESC},
    ],
)
async def test_list_invalid_params_without_repository(params: dict[str, Any]) -> None:
    service = FolderService(folder_repository(TreeStore()))
    service._folders = None  # type: ignore[assignment]
    with pytest.raises(ClientError):
        await service.list_folders(parent_id=uuid4(), **params)


async def test_list_unknown_parent() -> None:
    with pytest.raises(NotFoundError, match="Папка не найдена"):
        await make_service(TreeStore(), full=False).list_folders(parent_id=uuid4())


async def test_detail_with_path() -> None:
    store = TreeStore()
    first = store.add_folder("A")
    second = store.add_folder("B", first)
    third = store.add_folder("C", second)
    service = make_service(store, full=False)

    detail = await service.get_folder(third.id)
    assert detail.id == third.id and [item.name for item in detail.path] == ["A", "B"]
    assert (await service.get_folder(first.id)).path == []
    with pytest.raises(NotFoundError, match="Папка не найдена"):
        await service.get_folder(uuid4())


# --- Пакетные действия: формат и проверки без записей ---


@pytest.mark.parametrize(
    ("source", "blocks", "detail"),
    [
        (None, {}, "хотя бы один блок"),
        (None, {"folders": {"action": "move", "source_ids": []}}, "от 1 до 100"),
        (None, {"folders": {"action": "move", "source_ids": [str(uuid4()) for _ in range(101)]}}, "от 1 до 100"),
        (None, {"projects": {"action": "copy", "source_ids": ["P", "P"], "target_id": str(uuid4())}}, "повторов"),
        (None, {"folders": {"action": "delete", "source_ids": [str(uuid4())], "target_id": str(uuid4())}}, "null"),
        (uuid4(), {"projects": {"action": "delete", "source_ids": ["P"], "target_id": str(uuid4())}}, "null"),
        (uuid4(), {"projects": {"action": "move", "source_ids": ["P"]}}, "только в папку"),
        (None, {"projects": {"action": "copy", "source_ids": ["P"]}}, "только в папку"),
        (None, {"projects": {"action": "move", "source_ids": ["P"], "target_id": str(uuid4())}}, "только скопировать"),
        (None, {"projects": {"action": "delete", "source_ids": ["P"]}}, "нельзя удалить из корня"),
        (None, {"folders": {"action": "move", "source_ids": [str(uuid4())]}}, "совпадает с исходной"),
    ],
)
async def test_batch_format_errors(source: UUID | None, blocks: dict[str, Any], detail: str) -> None:
    store = TreeStore()
    with pytest.raises(ClientError, match=detail):
        await make_service(store).apply_actions(batch(source, **blocks))
    assert store.writes == [] and store.locks == 0


async def test_batch_same_target_for_projects_and_folders() -> None:
    store = TreeStore()
    folder = store.add_folder("A")
    service = make_service(store)
    for blocks in (
        {"projects": {"action": "copy", "source_ids": ["P"], "target_id": str(folder.id)}},
        {"folders": {"action": "copy", "source_ids": [str(uuid4())], "target_id": str(folder.id)}},
    ):
        with pytest.raises(ClientError, match="совпадает с исходной"):
            await service.apply_actions(batch(folder.id, **blocks))
    assert store.writes == []


async def test_batch_not_found() -> None:
    store = TreeStore()
    folder = store.add_folder("A")
    service = make_service(store)
    cases: list[tuple[UUID | None, dict[str, Any], str]] = [
        (uuid4(), {"folders": {"action": "delete", "source_ids": ids(folder)}}, "Папка не найдена"),
        (None, {"folders": {"action": "move", "source_ids": ids(folder), "target_id": str(uuid4())}}, "Папка"),
        (None, {"folders": {"action": "delete", "source_ids": [str(uuid4())]}}, "Папка не найдена"),
        (
            None,
            {"projects": {"action": "copy", "source_ids": ["P", "missing"], "target_id": str(folder.id)}},
            "Проект",
        ),
    ]
    for source, blocks, detail in cases:
        with pytest.raises(NotFoundError, match=detail):
            await service.apply_actions(batch(source, **blocks))
    assert store.writes == []


async def test_batch_membership_and_conflicts_without_writes() -> None:
    store = TreeStore()
    first, second, other = store.add_folder("A"), store.add_folder("B"), store.add_folder("Уроки")
    nested = store.add_folder("A1", first)
    deep = store.add_folder("A2", nested)
    lessons = store.add_folder("Уроки", second)
    store.place("P1", first)
    store.place("P2", second)
    service = make_service(store)
    cases: list[tuple[UUID | None, dict[str, Any], str]] = [
        (first.id, {"folders": {"action": "move", "source_ids": ids(lessons), "target_id": None}}, "не находится"),
        (
            first.id,
            {"projects": {"action": "move", "source_ids": ["P2"], "target_id": str(second.id)}},
            "«P2» не размещён",
        ),
        (
            nested.id,
            {"projects": {"action": "copy", "source_ids": ["P1"], "target_id": str(second.id)}},
            "«P1» не размещён",
        ),
        (None, {"projects": {"action": "copy", "source_ids": ["P2"], "target_id": str(second.id)}}, "уже размещён"),
        (
            None,
            {
                "projects": {"action": "copy", "source_ids": ["P"], "target_id": str(second.id)},
                "folders": {"action": "delete", "source_ids": ids(second)},
            },
            "удаляется в этом же запросе",
        ),
        (None, {"folders": {"action": "move", "source_ids": ids(first), "target_id": str(deep.id)}}, "саму себя"),
        (None, {"folders": {"action": "copy", "source_ids": ids(first), "target_id": str(first.id)}}, "саму себя"),
        (
            None,
            {"folders": {"action": "move", "source_ids": ids(lessons), "target_id": str(first.id)}},
            "не находится",
        ),
        (second.id, {"folders": {"action": "move", "source_ids": ids(lessons), "target_id": None}}, "«Уроки»"),
        (None, {"folders": {"action": "delete", "source_ids": ids(second)}}, "«Уроки»"),
        (
            None,
            {
                "projects": {"action": "copy", "source_ids": ["P3"], "target_id": str(first.id)},
                "folders": {"action": "copy", "source_ids": ids(second), "target_id": str(other.id)},
            },
            "«B»",
        ),
    ]
    store.add_folder("B", other)
    for source, blocks, detail in cases:
        with pytest.raises(ClientError, match=detail):
            await service.apply_actions(batch(source, **blocks))
    assert store.writes == []


async def test_batch_requires_action_dependencies() -> None:
    store = TreeStore()
    folder = store.add_folder("A")
    request = batch(None, projects={"action": "copy", "source_ids": ["P"], "target_id": str(folder.id)})
    with pytest.raises(RuntimeError, match="чтения каталога"):
        await FolderService(folder_repository(store)).apply_actions(request)
    reader_only = FolderService(folder_repository(store), projects_reader=FakeProjectsReader(PROJECTS))
    with pytest.raises(RuntimeError, match="репозитория размещений"):
        await reader_only.apply_actions(request)
    assert store.writes == []


# --- Пакетные действия: применение ---


async def test_move_folder_keeps_content_and_moves_to_root() -> None:
    store = TreeStore()
    first, target = store.add_folder("A"), store.add_folder("C")
    nested = store.add_folder("B", first)
    store.place("P", first)
    service = make_service(store)

    await service.apply_actions(
        batch(None, folders={"action": "move", "source_ids": ids(first), "target_id": str(target.id)})
    )
    assert store.folders[first.id].parent_id == target.id
    assert store.folders[nested.id].parent_id == first.id and store.names_in(first) == {"P"}

    await service.apply_actions(
        batch(first.id, folders={"action": "move", "source_ids": ids(nested), "target_id": None})
    )
    assert store.folders[nested.id].parent_id is None


async def test_opposite_moves_are_sequential() -> None:
    store = TreeStore()
    first, second = store.add_folder("A"), store.add_folder("B")
    service = make_service(store)
    await service.apply_actions(
        batch(None, folders={"action": "move", "source_ids": ids(first), "target_id": str(second.id)})
    )
    with pytest.raises(ClientError, match="саму себя"):
        await service.apply_actions(
            batch(None, folders={"action": "move", "source_ids": ids(second), "target_id": str(first.id)})
        )
    assert store.locks == 2


async def test_deep_copy_folder() -> None:
    store = TreeStore()
    first, target = store.add_folder("A", description="d"), store.add_folder("C")
    nested = store.add_folder("B", first)
    store.place("P", nested)
    service = make_service(store)

    await service.apply_actions(
        batch(None, folders={"action": "copy", "source_ids": ids(first), "target_id": str(target.id)})
    )
    copy = store.children(target)["A"]
    assert copy.id != first.id and copy.description == "d"
    copied_nested = store.children(copy)["B"]
    assert copied_nested.id != nested.id
    assert store.names_in(copied_nested) == {"P"} and store.names_in(nested) == {"P"}
    assert store.children(first)["B"].id == nested.id

    with pytest.raises(ClientError, match="«A»"):
        await service.apply_actions(
            batch(target.id, folders={"action": "copy", "source_ids": ids(copy), "target_id": None})
        )


async def test_copy_to_root_with_conflict_and_success() -> None:
    store = TreeStore()
    holder = store.add_folder("Holder")
    inner = store.add_folder("Inner", holder)
    service = make_service(store)
    await service.apply_actions(
        batch(holder.id, folders={"action": "copy", "source_ids": ids(inner), "target_id": None})
    )
    root = store.children(None)
    assert set(root) == {"Holder", "Inner"} and root["Inner"].id != inner.id


async def test_projects_block_runs_before_folders_copy() -> None:
    store = TreeStore()
    folder, target = store.add_folder("F"), store.add_folder("T")
    await make_service(store).apply_actions(
        batch(
            None,
            projects={"action": "copy", "source_ids": ["P1"], "target_id": str(folder.id)},
            folders={"action": "copy", "source_ids": ids(folder), "target_id": str(target.id)},
        )
    )
    assert store.names_in(folder) == {"P1"}
    assert store.names_in(store.children(target)["F"]) == {"P1"}


async def test_delete_folder_from_root_lifts_children_and_drops_placements() -> None:
    store = TreeStore()
    folder = store.add_folder("F")
    nested = store.add_folder("G", folder)
    deeper = store.add_folder("H", nested)
    store.place("P", folder)
    store.place("P", nested)

    await make_service(store).apply_actions(batch(None, folders={"action": "delete", "source_ids": ids(folder)}))
    assert folder.id not in store.folders
    assert store.folders[nested.id].parent_id is None and store.folders[deeper.id].parent_id == nested.id
    assert [item.folder_id for item in store.placements.values()] == [nested.id]


async def test_delete_folder_lifts_placements_with_merge() -> None:
    store = TreeStore()
    parent = store.add_folder("A")
    folder = store.add_folder("F", parent)
    other = store.add_folder("F2", parent)
    store.place("P", folder)
    store.place("P1", folder)
    store.place("P1", parent)
    store.place("P", other)

    await make_service(store).apply_actions(
        batch(parent.id, folders={"action": "delete", "source_ids": ids(folder, other)})
    )
    assert store.children(parent) == {}
    assert sorted(item.project_name for item in store.placements.values()) == ["P", "P1"]
    assert store.names_in(parent) == {"P", "P1"}


async def test_delete_folders_with_children_named_like_deleted() -> None:
    store = TreeStore()
    first, second = store.add_folder("Уроки"), store.add_folder("Архив")
    store.add_folder("Уроки", first)
    store.add_folder("Архив", first)
    store.add_folder("Старое", second)

    await make_service(store).apply_actions(
        batch(None, folders={"action": "delete", "source_ids": ids(first, second)})
    )
    assert set(store.children(None)) == {"Уроки", "Архив", "Старое"}
    assert first.id not in store.folders and second.id not in store.folders


async def test_delete_lift_conflict_between_deleted_children() -> None:
    store = TreeStore()
    first, second = store.add_folder("A"), store.add_folder("B")
    store.add_folder("Уроки", first)
    store.add_folder("уроки", second)
    with pytest.raises(ClientError, match="«уроки»"):
        await make_service(store).apply_actions(
            batch(None, folders={"action": "delete", "source_ids": ids(first, second)})
        )
    assert store.writes == []


async def test_project_move_copy_delete() -> None:
    store = TreeStore()
    first, second = store.add_folder("A"), store.add_folder("B")
    store.place("P1", first)
    store.place("P2", first)
    store.place("P2", second)
    service = make_service(store)

    await service.apply_actions(
        batch(first.id, projects={"action": "move", "source_ids": ["P1", "P2"], "target_id": str(second.id)})
    )
    assert store.names_in(first) == set() and store.names_in(second) == {"P1", "P2"}
    assert len(store.placements) == 2

    await service.apply_actions(
        batch(None, projects={"action": "copy", "source_ids": ["P3"], "target_id": str(first.id)})
    )
    await service.apply_actions(
        batch(first.id, projects={"action": "copy", "source_ids": ["P3"], "target_id": str(second.id)})
    )
    assert store.names_in(first) == {"P3"} and store.names_in(second) == {"P1", "P2", "P3"}

    await service.apply_actions(batch(first.id, projects={"action": "delete", "source_ids": ["P3"]}))
    assert store.names_in(first) == set() and "P3" in store.names_in(second)
    await service.apply_actions(batch(second.id, projects={"action": "delete", "source_ids": ["P3"]}))
    assert all(item.project_name != "P3" for item in store.placements.values())
