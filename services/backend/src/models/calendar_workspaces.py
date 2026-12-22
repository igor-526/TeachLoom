from sqlalchemy import Column, Index, String, Table, false, func

from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

# Строку основного воркспейса создаёт сидирование (seeds/calendar_workspaces.json), а не миграция.
calendar_workspaces_table = Table(
    "calendar_workspaces",
    metadata,
    uuid_pk(),
    Column("name", String(100), nullable=False),
    *soft_delete_columns(),
    *timestamp_columns(),
)

# Только среди активных воркспейсов: наименование мягко удалённого можно занять снова.
Index(
    "uq_calendar_workspaces_lower_name",
    func.lower(calendar_workspaces_table.c.name),
    unique=True,
    postgresql_where=calendar_workspaces_table.c.is_deleted == false(),
)
