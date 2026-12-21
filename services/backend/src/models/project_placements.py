from sqlalchemy import Column, ForeignKey, String, Table, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, timestamp_columns, uuid_pk

# Размещения в корне не хранятся: корень по определению содержит все проекты PROJECTS_PATH.
project_placements_table = Table(
    "project_placements",
    metadata,
    uuid_pk(),
    Column("project_name", String(255), nullable=False),
    # RESTRICT: папку с размещениями нельзя удалить, пока сервис не перенесёт или не снимет их явно.
    Column(
        "folder_id",
        PG_UUID(as_uuid=True),
        ForeignKey("folders.id", ondelete="RESTRICT", name="fk_project_placements_folder_id_folders"),
        nullable=False,
        index=True,
    ),
    *timestamp_columns(),
    # Ограничение служит и индексом поиска размещений по project_name.
    UniqueConstraint("project_name", "folder_id", name="uq_project_placements_project_name_folder_id"),
)
