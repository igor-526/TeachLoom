from sqlalchemy import Column, Index, String, Table, func

from utils.basemodel import metadata, timestamp_columns, uuid_pk

# Шаблоны — плановые данные без истории: удаляются физически, мягкого удаления нет.
calendar_templates_table = Table(
    "calendar_templates",
    metadata,
    uuid_pk(),
    Column("name", String(100), nullable=False),
    *timestamp_columns(),
)

# Без WHERE: удалённый шаблон физически исчезает, и его наименование сразу свободно.
Index("uq_calendar_templates_lower_name", func.lower(calendar_templates_table.c.name), unique=True)
