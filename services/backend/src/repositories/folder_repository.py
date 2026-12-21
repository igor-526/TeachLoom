from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import ColumnElement, func, literal, select, update

from core.entities import Folder
from models import folders_table

from .abstract_repository import AbstractRepository

# Фиксированный ключ pg_advisory_xact_lock для всего дерева: изменения папок и размещений идут последовательно.
TREE_LOCK_KEY = 7_310_014_216_513_020_001


class FolderRepository(AbstractRepository[Folder]):
    """Репозиторий папок дерева проектов в PostgreSQL."""

    table = folders_table
    entity = Folder

    def _parent_condition(self, parent_id: UUID | None) -> ColumnElement[bool]:
        if parent_id is None:
            return self.table.c.parent_id.is_(None)
        return self.table.c.parent_id == parent_id

    async def lock_tree(self) -> None:
        await self.session.execute(select(func.pg_advisory_xact_lock(TREE_LOCK_KEY)))

    async def list_children(self, parent_id: UUID | None) -> list[Folder]:
        stmt = select(self.table).where(self._parent_condition(parent_id))
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_path(self, folder_id: UUID) -> list[Folder]:
        names = list(self.table.c.keys())
        chain = (
            select(self.table, literal(0).label("depth"))
            .where(self.table.c.id == folder_id)
            .cte("chain", recursive=True)
        )
        parent = self.table.alias("parent")
        chain = chain.union_all(
            select(parent, (chain.c.depth + 1).label("depth")).where(parent.c.id == chain.c.parent_id)
        )
        stmt = select(*(chain.c[name] for name in names)).where(chain.c.depth > 0).order_by(chain.c.depth.desc())
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def list_subtrees(self, root_ids: Sequence[UUID]) -> list[Folder]:
        if not root_ids:
            return []
        names = list(self.table.c.keys())
        subtree = (
            select(self.table, literal(0).label("depth"))
            .where(self.table.c.id.in_(root_ids))
            .cte("subtree", recursive=True)
        )
        child = self.table.alias("child")
        subtree = subtree.union_all(
            select(child, (subtree.c.depth + 1).label("depth")).where(child.c.parent_id == subtree.c.id)
        )
        stmt = select(*(subtree.c[name] for name in names)).order_by(subtree.c.depth, subtree.c.id)
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def set_parent(self, folder_ids: Sequence[UUID], parent_id: UUID | None) -> None:
        if not folder_ids:
            return
        stmt = (
            update(self.table)
            .where(self.table.c.id.in_(folder_ids))
            .values(parent_id=parent_id, updated_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)
        await self.session.flush()

    async def move_children(self, from_parent_id: UUID, to_parent_id: UUID | None) -> None:
        stmt = (
            update(self.table)
            .where(self.table.c.parent_id == from_parent_id)
            .values(parent_id=to_parent_id, updated_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)
        await self.session.flush()
