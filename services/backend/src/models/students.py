from sqlalchemy import Column, String, Table, text

from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

# Уникальности ФИО нет: однофамильцы с одинаковым ФИО реальны.
students_table = Table(
    "students",
    metadata,
    uuid_pk(),
    Column("last_name", String(100), nullable=False),
    Column("first_name", String(100), nullable=False),
    Column("middle_name", String(100), nullable=False, server_default=text("''")),
    Column("comment", String(1000), nullable=False, server_default=text("''")),
    *soft_delete_columns(),
    *timestamp_columns(),
)
