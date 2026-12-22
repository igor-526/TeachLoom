from abc import ABC
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Table, delete, false, insert, null, or_, select, true, update
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.ext.asyncio import AsyncSession

from core.entities import Entity, TimeStampMixin

UPSERT_SERVICE_COLUMNS = frozenset({"id", "created_at", "updated_at", "is_deleted", "deleted_at"})


class AbstractRepository[E: Entity](ABC):
    table: Table
    entity: type[E]

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_all(self, *, limit: int | None = None, offset: int | None = None) -> list[E]:
        stmt = select(self.table)
        if limit is not None:
            stmt = stmt.limit(limit)
        if offset is not None:
            stmt = stmt.offset(offset)
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def get_by_id(self, id: UUID) -> E | None:
        stmt = select(self.table).where(self.table.c.id == id)
        row = await self.session.execute(stmt)
        mapping = row.mappings().first()
        if mapping is None:
            return None
        return self.entity.model_validate(dict(mapping))

    async def get_by_ids(self, ids: Sequence[UUID]) -> dict[UUID, E]:
        if not ids:
            return {}
        stmt = select(self.table).where(self.table.c.id.in_(ids))
        rows = await self.session.execute(stmt)
        return {row["id"]: self.entity.model_validate(dict(row)) for row in rows.mappings().all()}

    async def update(self, entity: E) -> E:
        data = entity.model_dump()
        if "updated_at" in self.table.c:
            now = datetime.now(UTC)
            data["updated_at"] = now
            if isinstance(entity, TimeStampMixin):
                entity.updated_at = now
        stmt = update(self.table).where(self.table.c.id == entity.id).values(**data)
        await self.session.execute(stmt)
        await self.session.flush()
        return entity

    async def create(self, entity: E) -> E:
        stmt = insert(self.table).values(**entity.model_dump())
        await self.session.execute(stmt)
        await self.session.flush()
        return entity

    async def bulk_create(self, entities: list[E]) -> list[E]:
        if not entities:
            return []
        values = [e.model_dump() for e in entities]
        stmt = insert(self.table).returning(self.table)
        rows = await self.session.execute(stmt, values)
        await self.session.flush()
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def delete(self, id: UUID) -> None:
        stmt = delete(self.table).where(self.table.c.id == id)
        await self.session.execute(stmt)

    async def bulk_delete(self, ids: Sequence[UUID]) -> None:
        stmt = delete(self.table).where(self.table.c.id.in_(ids))
        await self.session.execute(stmt)

    async def soft_delete(self, id: UUID) -> None:
        await self._set_deleted(id, deleted=True)

    async def restore(self, id: UUID) -> None:
        await self._set_deleted(id, deleted=False)

    async def upsert_many(self, items: Sequence[E]) -> None:
        """Пакетно вставляет строки и обновляет изменившиеся по `id`; строки вне набора не трогает.

        Мягко удалённая строка восстанавливается; неизменённая не перезаписывается, её `updated_at` остаётся прежним.
        """
        if not items:
            return
        columns = self.table.c
        now = datetime.now(UTC)
        soft_delete = "is_deleted" in columns and "deleted_at" in columns
        rows: list[dict[str, Any]] = []
        for item in items:
            row = {name: value for name, value in item.model_dump().items() if name in columns}
            if "updated_at" in columns:
                row["updated_at"] = now
            if soft_delete:
                row.update(is_deleted=False, deleted_at=None)
            rows.append(row)
        data_names = [name for name in rows[0] if name not in UPSERT_SERVICE_COLUMNS]
        stmt = postgresql_insert(self.table).values(rows)
        changed = [columns[name].is_distinct_from(stmt.excluded[name]) for name in data_names]
        values: dict[str, Any] = {name: stmt.excluded[name] for name in data_names}
        if "updated_at" in columns:
            values["updated_at"] = stmt.excluded.updated_at
        if soft_delete:
            changed.append(columns.is_deleted == true())
            values.update(is_deleted=false(), deleted_at=null())
        if changed:
            stmt = stmt.on_conflict_do_update(index_elements=[columns.id], set_=values, where=or_(*changed))
        else:
            stmt = stmt.on_conflict_do_nothing(index_elements=[columns.id])
        await self.session.execute(stmt)

    async def _set_deleted(self, id: UUID, *, deleted: bool) -> None:
        columns = self.table.c
        if "is_deleted" not in columns or "deleted_at" not in columns:
            raise NotImplementedError("Table does not support soft deletion")
        stmt = (
            update(self.table)
            .where(columns.id == id, columns.is_deleted.is_(not deleted))
            .values(is_deleted=deleted, deleted_at=datetime.now(UTC) if deleted else None)
        )
        await self.session.execute(stmt)
