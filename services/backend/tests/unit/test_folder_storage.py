import re
import runpy
from pathlib import Path
from unittest.mock import Mock

import pytest
from pydantic import ValidationError
from sqlalchemy import String, UniqueConstraint
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex

from core.entities import Folder, ProjectPlacement, TextFilter
from core.exceptions import ClientError
from models import folders_table, project_placements_table

SOURCE = Path(__file__).resolve().parents[2] / "src"


def test_folders_table_metadata() -> None:
    columns = folders_table.c
    assert set(columns.keys()) == {"id", "parent_id", "name", "description", "created_at", "updated_at"}
    assert isinstance(columns.name.type, String) and columns.name.type.length == 100 and not columns.name.nullable
    assert isinstance(columns.description.type, String) and columns.description.type.length == 500
    assert not columns.description.nullable
    assert columns.parent_id.nullable
    foreign_key = next(iter(columns.parent_id.foreign_keys))
    assert foreign_key.target_fullname == "folders.id" and foreign_key.ondelete == "RESTRICT"
    indexes = {str(index.name): index for index in folders_table.indexes}
    assert set(indexes) == {"ix_folders_parent_id", "uq_folders_parent_id_lower_name"}
    unique = indexes["uq_folders_parent_id_lower_name"]
    assert unique.unique and unique.dialect_options["postgresql"]["nulls_not_distinct"] is True
    ddl = str(CreateIndex(unique).compile(dialect=postgresql.dialect()))
    assert ddl == (
        "CREATE UNIQUE INDEX uq_folders_parent_id_lower_name ON folders (parent_id, lower(name)) NULLS NOT DISTINCT"
    )


def test_project_placements_table_metadata() -> None:
    columns = project_placements_table.c
    assert set(columns.keys()) == {"id", "project_name", "folder_id", "created_at", "updated_at"}
    assert isinstance(columns.project_name.type, String) and columns.project_name.type.length == 255
    assert not columns.project_name.nullable
    assert not columns.folder_id.nullable
    foreign_key = next(iter(columns.folder_id.foreign_keys))
    assert foreign_key.target_fullname == "folders.id" and foreign_key.ondelete == "RESTRICT"
    assert [index.name for index in project_placements_table.indexes] == ["ix_project_placements_folder_id"]
    unique = [c for c in project_placements_table.constraints if isinstance(c, UniqueConstraint)]
    assert [(c.name, [col.name for col in c.columns]) for c in unique] == [
        ("uq_project_placements_project_name_folder_id", ["project_name", "folder_id"])
    ]


def test_folders_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(SOURCE / "migration" / "versions" / "20261221_0004_folders.py"))
    assert migration["revision"] == "20261221_0004"
    assert migration["down_revision"] == "20261221_0003"

    migration["upgrade"]()
    tables = {call.args[0]: call.args[1:] for call in op.create_table.call_args_list}
    assert list(tables) == ["folders", "project_placements"]
    folders = {item.name: item for item in tables["folders"] if hasattr(item, "type")}
    assert set(folders) == {"id", "parent_id", "name", "description", "created_at", "updated_at"}
    assert folders["name"].type.length == 100 and folders["description"].type.length == 500
    assert next(iter(folders["parent_id"].foreign_keys)).ondelete == "RESTRICT"
    placements = {item.name: item for item in tables["project_placements"] if hasattr(item, "type")}
    assert set(placements) == {"id", "project_name", "folder_id", "created_at", "updated_at"}
    assert not placements["folder_id"].nullable
    assert next(iter(placements["folder_id"].foreign_keys)).ondelete == "RESTRICT"
    constraints = [item for item in tables["project_placements"] if isinstance(item, UniqueConstraint)]
    assert [constraint.name for constraint in constraints] == ["uq_project_placements_project_name_folder_id"]

    index_calls = op.create_index.call_args_list
    assert [call.args[0] for call in index_calls] == [
        "ix_folders_parent_id",
        "uq_folders_parent_id_lower_name",
        "ix_project_placements_folder_id",
    ]
    unique_call = index_calls[1]
    assert unique_call.args[2][0] == "parent_id" and str(unique_call.args[2][1]) == "lower(name)"
    assert unique_call.kwargs == {"unique": True, "postgresql_nulls_not_distinct": True}

    migration["downgrade"]()
    assert [call.args[0] for call in op.drop_index.call_args_list] == [
        "ix_project_placements_folder_id",
        "uq_folders_parent_id_lower_name",
        "ix_folders_parent_id",
    ]
    assert [call.args[0] for call in op.drop_table.call_args_list] == ["project_placements", "folders"]


def test_single_alembic_head() -> None:
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config()
    config.set_main_option("script_location", str(SOURCE / "migration"))
    assert ScriptDirectory.from_config(config).get_heads() == ["20261221_0004"]


def test_folder_entity_validation() -> None:
    folder = Folder(name="  Грамматика  ", description="  A1  ")
    assert (folder.name, folder.description, folder.parent_id) == ("Грамматика", "A1", None)
    assert Folder(name="x" * 100, description="d" * 500).description == "d" * 500
    for kwargs, detail in (
        ({"name": "  "}, "от 1 до 100"),
        ({"name": "x" * 101}, "от 1 до 100"),
        ({"name": "Ок", "description": "d" * 501}, "не должно превышать 500"),
    ):
        with pytest.raises(ClientError, match=detail):
            Folder.model_validate(kwargs)
    for invalid in ({"name": 5}, {"name": "Ок", "description": None}):
        with pytest.raises(ValidationError):
            Folder.model_validate(invalid)


def test_project_placement_requires_folder() -> None:
    with pytest.raises(ValueError):
        ProjectPlacement.model_validate({"project_name": "P", "folder_id": None})
    assert ProjectPlacement(project_name="P", folder_id=Folder(name="A").id).project_name == "P"


def test_text_filter() -> None:
    assert TextFilter.parse(None, "Наименование").matches("всё")
    assert TextFilter.parse("   ", "Наименование").pattern is None
    kitchen = TextFilter.parse("kitchen$", "Наименование")
    assert kitchen.pattern is not None and kitchen.pattern.flags & re.IGNORECASE
    assert kitchen.matches("Big KITCHEN") and not kitchen.matches("kitchen room")
    with pytest.raises(ClientError, match="«Описание» не должен превышать 200"):
        TextFilter.parse("a" * 201, "Описание")
    assert TextFilter.parse("a" * 200, "Описание").matches("a" * 200)
    with pytest.raises(ClientError, match="Некорректное регулярное выражение в фильтре по полю «Наименование»"):
        TextFilter.parse("[abc", "Наименование")
