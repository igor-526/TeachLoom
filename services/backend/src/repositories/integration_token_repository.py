from datetime import datetime

from sqlalchemy import delete, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from models import integration_tokens_table


class IntegrationTokenRepository:
    """Читает и атомарно заменяет единственную запись токена интеграции."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_issued_at(self) -> datetime | None:
        return await self._session.scalar(select(integration_tokens_table.c.issued_at))

    async def get_token_hash(self) -> str | None:
        return await self._session.scalar(select(integration_tokens_table.c.token_hash))

    async def replace(self, token_hash: str, issued_at: datetime) -> None:
        stmt = insert(integration_tokens_table).values(token_hash=token_hash, issued_at=issued_at)
        await self._session.execute(
            stmt.on_conflict_do_update(
                index_elements=[text("(1)")],
                set_={"token_hash": stmt.excluded.token_hash, "issued_at": stmt.excluded.issued_at},
            )
        )

    async def revoke(self) -> None:
        await self._session.execute(delete(integration_tokens_table))
