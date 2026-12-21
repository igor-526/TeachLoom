from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select, update

from core.entities import ProjectPlacement
from models import project_placements_table

from .abstract_repository import AbstractRepository


class ProjectPlacementRepository(AbstractRepository[ProjectPlacement]):
    """Репозиторий размещений проектов в папках в PostgreSQL."""

    table = project_placements_table
    entity = ProjectPlacement

    async def list_project_names(self, folder_id: UUID) -> list[str]:
        stmt = select(self.table.c.project_name).where(self.table.c.folder_id == folder_id)
        rows = await self.session.execute(stmt)
        return list(rows.scalars().all())

    async def list_by_folders(self, folder_ids: Sequence[UUID]) -> list[ProjectPlacement]:
        if not folder_ids:
            return []
        stmt = select(self.table).where(self.table.c.folder_id.in_(folder_ids))
        rows = await self.session.execute(stmt)
        return [self.entity.model_validate(dict(row)) for row in rows.mappings().all()]

    async def delete_in_folder(self, folder_id: UUID, project_names: Sequence[str]) -> None:
        if not project_names:
            return
        stmt = delete(self.table).where(
            self.table.c.folder_id == folder_id,
            self.table.c.project_name.in_(project_names),
        )
        await self.session.execute(stmt)
        await self.session.flush()

    async def move_to_folder(self, from_folder_id: UUID, to_folder_id: UUID) -> None:
        stmt = (
            update(self.table)
            .where(self.table.c.folder_id == from_folder_id)
            .values(folder_id=to_folder_id, updated_at=datetime.now(UTC))
        )
        await self.session.execute(stmt)
        await self.session.flush()
