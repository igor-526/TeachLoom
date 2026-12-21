from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from sqlalchemy.dialects import postgresql

from core.entities import Folder, ProjectPlacement
from depends.repositories import get_folder_repository, get_project_placement_repository
from repositories import FolderRepository, ProjectPlacementRepository
from repositories.folder_repository import TREE_LOCK_KEY


def _compile_sql(stmt: object) -> str:
    return str(stmt.compile(dialect=postgresql.dialect()))  # type: ignore[attr-defined]


def _make_session(rows: list[dict[str, object]] | None = None, scalars: list[object] | None = None) -> AsyncMock:
    session = AsyncMock()
    session.flush = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows or []
    result.scalars.return_value.all.return_value = scalars or []
    session.execute.return_value = result
    return session


def _folder_row(**values: object) -> dict[str, object]:
    return {
        "id": uuid4(),
        "parent_id": None,
        "name": "A",
        "description": "",
        "created_at": datetime.now(UTC),
        "updated_at": None,
        **values,
    }


async def test_folder_repository_reads() -> None:
    parent_id = uuid4()
    session = _make_session([_folder_row(parent_id=parent_id)])
    repo = FolderRepository(session)
    assert isinstance(get_folder_repository(session), FolderRepository) and repo.entity is Folder

    await repo.lock_tree()
    sql = str(
        session.execute.call_args[0][0].compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    )
    assert sql == f"SELECT pg_advisory_xact_lock({TREE_LOCK_KEY}) AS pg_advisory_xact_lock_1"

    children = await repo.list_children(parent_id)
    assert [item.parent_id for item in children] == [parent_id]
    assert "WHERE folders.parent_id = %(parent_id_1)s::UUID" in _compile_sql(session.execute.call_args[0][0])
    await repo.list_children(None)
    assert "WHERE folders.parent_id IS NULL" in _compile_sql(session.execute.call_args[0][0])

    path = await repo.get_path(uuid4())
    assert len(path) == 1 and isinstance(path[0], Folder)
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("WITH RECURSIVE chain(")
    assert "WHERE parent.id = chain.parent_id" in sql
    assert "WHERE chain.depth > %(depth_2)s::INTEGER ORDER BY chain.depth DESC" in sql


async def test_folder_repository_subtrees() -> None:
    session = _make_session([_folder_row()])
    repo = FolderRepository(session)
    assert await repo.list_subtrees([]) == []
    session.execute.assert_not_awaited()

    assert len(await repo.list_subtrees([uuid4()])) == 1
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("WITH RECURSIVE subtree(")
    assert "WHERE folders.id IN (__[POSTCOMPILE_id_1])" in sql
    assert "WHERE child.parent_id = subtree.id" in sql
    assert sql.endswith("ORDER BY subtree.depth, subtree.id")


async def test_folder_repository_writes() -> None:
    session = _make_session()
    repo = FolderRepository(session)
    await repo.set_parent([], None)
    session.execute.assert_not_awaited()

    target = uuid4()
    await repo.set_parent([uuid4()], target)
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("UPDATE folders SET parent_id=%(parent_id)s::UUID, updated_at=%(updated_at)s")
    assert "WHERE folders.id IN (__[POSTCOMPILE_id_1])" in sql

    await repo.move_children(uuid4(), None)
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("UPDATE folders SET parent_id=%(parent_id)s::UUID, updated_at=%(updated_at)s")
    assert "WHERE folders.parent_id = %(parent_id_1)s::UUID" in sql
    assert session.flush.await_count == 2


async def test_placement_repository() -> None:
    folder_id = uuid4()
    row = {
        "id": uuid4(),
        "project_name": "P",
        "folder_id": folder_id,
        "created_at": datetime.now(UTC),
        "updated_at": None,
    }
    session = _make_session([row], scalars=["P", "Q"])
    repo = ProjectPlacementRepository(session)
    assert isinstance(get_project_placement_repository(session), ProjectPlacementRepository)
    assert repo.entity is ProjectPlacement

    assert await repo.list_project_names(folder_id) == ["P", "Q"]
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql == (
        "SELECT project_placements.project_name \nFROM project_placements \n"
        "WHERE project_placements.folder_id = %(folder_id_1)s::UUID"
    )

    assert await repo.list_by_folders([]) == []
    placements = await repo.list_by_folders([folder_id])
    assert placements[0].folder_id == folder_id
    assert "WHERE project_placements.folder_id IN (__[POSTCOMPILE_folder_id_1])" in _compile_sql(
        session.execute.call_args[0][0]
    )

    calls = session.execute.await_count
    await repo.delete_in_folder(folder_id, [])
    assert session.execute.await_count == calls
    await repo.delete_in_folder(folder_id, ["P"])
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("DELETE FROM project_placements WHERE project_placements.folder_id = %(folder_id_1)s::UUID")
    assert "project_placements.project_name IN (__[POSTCOMPILE_project_name_1])" in sql

    await repo.move_to_folder(folder_id, uuid4())
    sql = _compile_sql(session.execute.call_args[0][0])
    assert sql.startswith("UPDATE project_placements SET folder_id=%(folder_id)s::UUID, updated_at=%(updated_at)s")
    assert "WHERE project_placements.folder_id = %(folder_id_1)s::UUID" in sql
    assert session.flush.await_count == 2
