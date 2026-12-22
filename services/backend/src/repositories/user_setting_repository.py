from sqlalchemy import select

from core.entities import UserSetting
from models import user_settings_table

from .abstract_repository import AbstractRepository


class UserSettingRepository(AbstractRepository[UserSetting]):
    """Пользовательские настройки по уникальному системному ключу."""

    table = user_settings_table
    entity = UserSetting

    async def get_by_key(self, key: str, *, for_update: bool = False) -> UserSetting | None:
        stmt = select(self.table).where(self.table.c.key == key)
        if for_update:
            stmt = stmt.with_for_update()
        row = (await self.session.execute(stmt)).mappings().first()
        return None if row is None else self.entity.model_validate(dict(row))
