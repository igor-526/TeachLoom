from sqlalchemy import Column, ForeignKey, Index, Table, false
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

# RESTRICT: строки только мягко удаляются, а случайный физический DELETE не должен стирать историю каскадом.
student_group_members_table = Table(
    "student_group_members",
    metadata,
    uuid_pk(),
    Column(
        "student_id",
        PG_UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT", name="fk_student_group_members_student_id_students"),
        nullable=False,
        index=True,
    ),
    Column(
        "group_id",
        PG_UUID(as_uuid=True),
        ForeignKey("student_groups.id", ondelete="RESTRICT", name="fk_student_group_members_group_id_student_groups"),
        nullable=False,
    ),
    *soft_delete_columns(),
    *timestamp_columns(),
)

# Служит и индексом выборки состава группы; повторное добавление после исключения — новая строка.
Index(
    "uq_student_group_members_group_id_student_id",
    student_group_members_table.c.group_id,
    student_group_members_table.c.student_id,
    unique=True,
    postgresql_where=student_group_members_table.c.is_deleted == false(),
)
