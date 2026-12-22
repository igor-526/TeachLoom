from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

# Ключ отличается от ключа воркспейсов: сидирование идёт до приёма запросов и не ждёт пользовательских изменений.
SEEDING_LOCK_KEY = 7_310_014_216_513_020_014


async def acquire_seeding_lock(session: AsyncSession) -> None:
    """Берёт транзакционную advisory-блокировку: параллельные запуски сидирования идут по очереди."""
    await session.execute(select(func.pg_advisory_xact_lock(SEEDING_LOCK_KEY)))
