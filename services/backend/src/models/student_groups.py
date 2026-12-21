from sqlalchemy import Column, Index, String, Table, false, func, text

from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

student_groups_table = Table(
    "student_groups",
    metadata,
    uuid_pk(),
    Column("name", String(100), nullable=False),
    Column("comment", String(1000), nullable=False, server_default=text("''")),
    *soft_delete_columns(),
    *timestamp_columns(),
)

# Только среди активных групп: наименование мягко удалённой группы можно занять снова.
Index(
    "uq_student_groups_lower_name",
    func.lower(student_groups_table.c.name),
    unique=True,
    postgresql_where=student_groups_table.c.is_deleted == false(),
)
