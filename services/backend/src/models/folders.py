from sqlalchemy import Column, ForeignKey, Index, String, Table, func, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, timestamp_columns, uuid_pk

folders_table = Table(
    "folders",
    metadata,
    uuid_pk(),
    # RESTRICT: удаление папки с вложенными папками отклоняет БД; сервис сначала поднимает детей.
    Column(
        "parent_id",
        PG_UUID(as_uuid=True),
        ForeignKey("folders.id", ondelete="RESTRICT", name="fk_folders_parent_id_folders"),
        nullable=True,
        index=True,
    ),
    Column("name", String(100), nullable=False),
    Column("description", String(500), nullable=False, server_default=text("''")),
    *timestamp_columns(),
)

# NULLS NOT DISTINCT (PostgreSQL >= 15): папки корня с parent_id IS NULL тоже уникальны по имени.
Index(
    "uq_folders_parent_id_lower_name",
    folders_table.c.parent_id,
    func.lower(folders_table.c.name),
    unique=True,
    postgresql_nulls_not_distinct=True,
)
